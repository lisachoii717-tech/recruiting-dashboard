import { guessLevelFromText, normalizePositionText } from "@/lib/data/positionAliases";
import { STAGE_ORDER, STAGE_RANK } from "@/lib/data/constants";
import { kstToday } from "@/lib/data/recurringCosts";
import {
  FALLBACK_CHANNEL,
  GREETING_TEST_PATH,
  SOURCE_CHANNEL,
  greetingPathChannel,
  normalizeLabel,
  normalizeName,
  resolveStageLabel,
  splitResult,
  HR_SOURCE,
  SURVEY_SOURCE,
} from "./rules";

// 업로드한 행들을 지금 DB에 있는 지원자와 비교해서 "새 지원자 / 변경 / 변화 없음 /
// 확인 필요 / 건너뜀"으로 나눕니다. 검사 화면과 실제 반영이 같은 함수를 쓰기 때문에,
// 화면에서 본 결과 그대로 반영됩니다.
//
// 같은 사람 판단 순서:
//  1) 이전 업로드 때 저장해둔 고유 키(원티드·그룹바이: 이름+접수시각, 리멤버: 이름+공고+지원일,
//     그리팅: 지원자 ID)가 같으면 같은 사람
//  2) 키가 아직 없는 기존 기록(예전에 일괄 등록한 것 등)은 이름 + 채널 + 포지션이 같으면 같은 사람.
//     후보가 여러 명이면 지원일이 같은 쪽, 그래도 못 고르면 "확인 필요"로 올립니다.
//  3) 그리팅에서 지원경로가 원티드·그룹바이·리멤버인 사람은 그 플랫폼 기록에 이어 붙이고,
//     그 뒤로 단계는 그리팅 기준으로만 바꿉니다(플랫폼 파일은 그 사람의 단계를 건드리지 않음).

const FIELD_LABELS = {
  position_id: "포지션",
  current_stage_key: "단계",
  application_status: "상태",
  hire_date: "합격일",
  rejected_at: "불합격일",
  rejection_reason: "불합격 사유",
  previous_salary_manwon: "현재 연봉",
  desired_salary_manwon: "희망 연봉",
  available_date: "입사 가능일",
};
const STATUS_BY_OUTCOME = { active: "진행중", rejected: "불합격", withdrawn: "불합격", hired: "합격" };
const STAGE_LABEL = Object.fromEntries(STAGE_ORDER.map((s) => [s.key, s.label]));
const NEAR_DAYS = 3;
const STAGE_FIELDS = ["current_stage_key", "application_status", "hire_date", "rejected_at", "rejection_reason"];
const PLATFORM_CHANNELS = new Set(Object.values(SOURCE_CHANNEL));
// 그리팅을 먼저 처리해야, 플랫폼 기록에 그리팅 연결이 먼저 붙고 그 뒤 플랫폼 파일이
// 그 사람의 단계를 건드리지 않습니다.
// 연봉 설문은 지원자 기록이 다 정리된 뒤에 붙입니다.
const SOURCE_ORDER = { 그리팅: 0, 원티드: 1, 그룹바이: 2, 리멤버: 3, "연봉 설문": 4 };

export function stageText(stageKey, status) {
  const label = STAGE_LABEL[stageKey] ?? stageKey ?? "—";
  return status && status !== "진행중" ? `${label} · ${status}` : label;
}

function same(field, a, b) {
  if (field.endsWith("_manwon")) {
    const na = a == null || a === "" ? null : Number(a);
    const nb = b == null || b === "" ? null : Number(b);
    return na === nb;
  }
  if (field.endsWith("_at") || field.endsWith("_date")) return String(a ?? "").slice(0, 10) === String(b ?? "").slice(0, 10);
  return String(a ?? "") === String(b ?? "");
}

function makePositionResolver(positions, aliases) {
  const ids = new Set(positions.map((p) => p.position_id));
  const aliasMap = new Map();
  aliases.forEach((a) => {
    if (ids.has(a.position_id)) aliasMap.set(normalizePositionText(a.alias_text), a.position_id);
  });
  const byTitle = new Map();
  positions.forEach((p) => {
    const n = normalizePositionText(p.position_name);
    byTitle.set(n, [...(byTitle.get(n) ?? []), p.position_id]);
  });
  return (row) => {
    if (row.postingId && ids.has(row.postingId)) return row.postingId;
    const n = normalizePositionText(row.positionText);
    if (!n) return null;
    if (aliasMap.has(n)) return aliasMap.get(n);
    // 제목이 똑같은 포지션이 여러 개(예: 지점별 "피지컬 코치")면 자동으로 고르지 않습니다.
    const titled = byTitle.get(n);
    return titled?.length === 1 ? titled[0] : null;
  };
}

export function buildImportPlan(rows, ctx, decisions = {}) {
  const today = kstToday();
  const positionById = Object.fromEntries(ctx.positions.map((p) => [p.position_id, p]));
  const titleKey = (positionId) => normalizePositionText(positionById[positionId]?.position_name);
  // 이름이 같은 포지션(지점별 "피지컬 코치" 등)은 부서를 붙여서 구분해 보여줍니다.
  const nameCount = new Map();
  ctx.positions.forEach((p) => nameCount.set(p.position_name, (nameCount.get(p.position_name) ?? 0) + 1));
  const positionLabel = (id) => {
    const p = positionById[id];
    if (!p) return id;
    return nameCount.get(p.position_name) > 1 && p.department ? `${p.position_name} (${p.department})` : p.position_name;
  };
  const channelIds = new Set(ctx.channels.map((c) => c.channel_id));
  const resolvePosition = makePositionResolver(ctx.positions, ctx.positionAliases);

  // 작업용 사본 — 같은 업로드 안에서 앞 행이 바꾼 내용을 뒤 행이 보게 합니다.
  const apps = ctx.applications.map((a) => ({ ...a, __original: a }));
  const bySourceKey = new Map();
  const byGreetingId = new Map();
  const byNameChannel = new Map();
  const byName = new Map();
  const index = (a) => {
    if (a.source_key) bySourceKey.set(a.source_key, a);
    if (a.greeting_id) byGreetingId.set(String(a.greeting_id), a);
    const k = `${normalizeName(a.candidate_name)}|${a.channel_id}`;
    byNameChannel.set(k, [...(byNameChannel.get(k) ?? []), a]);
    const n = normalizeName(a.candidate_name);
    byName.set(n, [...(byName.get(n) ?? []), a]);
  };
  apps.forEach(index);

  const items = [];
  const unknownPositions = new Map();
  const unknownStages = new Map();
  const unknownPaths = new Map();
  const seenKeys = new Set();
  const inserts = [];
  const deletes = [];

  const sorted = rows
    .filter((r) => r.source !== HR_SOURCE)
    .sort((a, b) => (SOURCE_ORDER[a.source] ?? 9) - (SOURCE_ORDER[b.source] ?? 9));

  // 연봉 설문: 새 지원자를 만들지 않고, 같은 이름의 지원자를 찾아 연봉·입사 가능일만 채웁니다.
  // 설문은 서류 합격 후 면접 대상자에게 보내므로 서류합격 이상인 기록을, 그래도 여러 명이면
  // 설문 제출일 직전에 지원한 기록을, 그다음엔 직무가 맞는 기록을 고릅니다.
  function planSurveyRow(row, item) {
    if (row.currentSalary == null && row.desiredSalary == null && row.availableDate == null) {
      Object.assign(item, { action: "skip", reason: "연봉·입사 가능일을 숫자로 읽지 못했어요", note: row.salaryText });
      return;
    }
    let candidates = (byName.get(normalizeName(row.name)) ?? []).filter((a) => !a.__delete);
    const narrow = (filter) => {
      if (candidates.length < 2) return;
      const next = candidates.filter(filter);
      if (next.length) candidates = next;
    };
    narrow((a) => (STAGE_RANK[a.current_stage_key] ?? 0) >= STAGE_RANK.DOC_REVIEW);
    if (item.appliedAt) {
      narrow((a) => String(a.applied_at).slice(0, 10) <= item.appliedAt);
      const latest = candidates.map((a) => String(a.applied_at).slice(0, 10)).sort().at(-1);
      narrow((a) => String(a.applied_at).slice(0, 10) === latest);
    }
    const role = baseRole(row.positionText);
    narrow((a) => {
      const r = baseRole(positionById[a.position_id]?.position_name);
      return role && r && (r.includes(role) || role.includes(r));
    });
    if (!candidates.length) {
      Object.assign(item, { action: "skip", reason: "같은 이름의 지원자를 찾지 못했어요" });
      return;
    }
    if (candidates.length > 1) {
      const decision = decisions[row.rowId];
      item.candidates = candidates.map((a) => ({
        id: a.application_id ?? a.__tempId,
        positionTitle: positionLabel(a.position_id),
        appliedAt: String(a.applied_at).slice(0, 10),
        stage: stageText(a.current_stage_key, a.application_status),
        channelId: a.channel_id,
      }));
      if (decision?.pick === "new") {
        Object.assign(item, { action: "skip", reason: "어느 지원자도 아니라고 골랐어요", decision });
        return;
      }
      const picked = candidates.find((a) => (a.application_id ?? a.__tempId) === decision?.pick);
      if (!picked) {
        Object.assign(item, { action: "review", reason: "같은 이름의 지원자가 여러 명이라 누구의 설문인지 골라주세요" });
        return;
      }
      item.decision = decision;
      candidates = [picked];
    }
    const match = candidates[0];
    const patch = {};
    if (row.currentSalary != null) patch.previous_salary_manwon = String(row.currentSalary);
    if (row.desiredSalary != null) patch.desired_salary_manwon = String(row.desiredSalary);
    if (row.availableDate != null) patch.available_date = row.availableDate;
    const changes = Object.entries(patch)
      .filter(([f, v]) => !same(f, match[f], v))
      .map(([f, v]) => ({ field: f, label: FIELD_LABELS[f], before: displayValue(f, match[f], positionById), after: displayValue(f, v, positionById) }));
    changes.forEach(({ field }) => (match[field] = patch[field]));
    match.__touched = true;
    const outOfRange = [row.currentSalary, row.desiredSalary].some((v) => v != null && (v < 1000 || v > 30000));
    Object.assign(item, {
      action: changes.length ? "update" : "same",
      changes,
      applicationId: match.application_id,
      positionTitle: positionLabel(match.position_id),
      stage: stageText(match.current_stage_key, match.application_status),
      note: `${outOfRange ? "⚠ 1,000만~3억 밖 금액이라 연봉 분석에서는 빠져요 · " : ""}설문 원문(현재 / 희망): ${row.salaryText}`,
    });
  }

  for (const row of sorted) {
    const item = {
      rowId: row.rowId,
      source: row.source,
      fileName: row.fileName,
      where: row.where,
      name: row.name,
      positionText: row.positionText,
      appliedAt: row.appliedAt?.slice(0, 10) ?? null,
    };
    items.push(item);
    const skip = (reason) => Object.assign(item, { action: "skip", reason });

    if (!row.name) {
      skip("이름이 비어 있어요");
      continue;
    }
    if (row.source === SURVEY_SOURCE) {
      planSurveyRow(row, item);
      continue;
    }
    if (!row.appliedAt) {
      skip("지원일을 읽지 못했어요");
      continue;
    }
    if (row.source === "그리팅" && (row.originPath ?? "").trim() === GREETING_TEST_PATH) {
      skip("지원경로가 '테스트'인 시험용 지원자예요");
      continue;
    }
    const ownKey = row.source === "그리팅" ? `그리팅:${row.greetingId}` : row.sourceKey;
    if (ownKey && seenKeys.has(ownKey)) {
      skip("올린 파일 안에 같은 지원 기록이 한 번 더 있어요");
      continue;
    }
    if (ownKey) seenKeys.add(ownKey);

    // ── 포지션·단계 확인 ──
    const positionId = resolvePosition(row);
    const issues = [];
    if (!positionId) {
      const k = `${row.source}|${normalizePositionText(row.positionText)}`;
      const g = unknownPositions.get(k) ?? { source: row.source, text: row.positionText ?? "(비어 있음)", count: 0 };
      g.count += 1;
      unknownPositions.set(k, g);
      issues.push("처음 보는 포지션 표기");
    }
    const result = resolveStageLabel(row.source, row.stageLabel, ctx.stageAliases);
    if (!result) {
      const k = `${row.source}|${normalizeLabel(row.stageLabel)}`;
      const g = unknownStages.get(k) ?? { source: row.source, label: row.stageLabel, count: 0 };
      g.count += 1;
      unknownStages.set(k, g);
      issues.push("처음 보는 단계 이름");
    }
    if (issues.length) {
      Object.assign(item, { action: "review", reason: issues.join(" · ") });
      continue;
    }
    item.positionTitle = positionLabel(positionId);

    let { stageKey, outcome } = splitResult(result);
    if (row.outcome && row.outcome !== "active") outcome = row.outcome;
    if (outcome === "hired") stageKey = "HIRED";
    // 원티드에서 "서류통과" 상태로 불합격한 사람은 면접 단계에서 떨어진 것으로 봅니다.
    if (row.source === "원티드" && stageKey === "DOC_REVIEW" && outcome === "rejected") stageKey = "INTERVIEW_1";

    // ── 채널 ──
    let channelId;
    if (row.source === "그리팅") {
      const p = greetingPathChannel(row.originPath);
      channelId = channelIds.has(p.channelId) ? p.channelId : FALLBACK_CHANNEL;
      if (!p.known) unknownPaths.set(row.originPath, (unknownPaths.get(row.originPath) ?? 0) + 1);
    } else {
      channelId = SOURCE_CHANNEL[row.source];
    }

    // ── 같은 사람 찾기 ──
    let match = null;
    let matchedBy = null;
    if (row.source === "그리팅") {
      match = byGreetingId.get(String(row.greetingId)) ?? null;
      if (match) matchedBy = "key";
    } else if (row.sourceKey) {
      match = bySourceKey.get(row.sourceKey) ?? null;
      if (match) matchedBy = "key";
    }
    if (!match) {
      const pool = (byNameChannel.get(`${normalizeName(row.name)}|${channelId}`) ?? []).filter((a) => {
        if (row.source === "그리팅") return !a.__greetingClaimed && !a.greeting_id;
        return !a.__platformClaimed && !a.source_key;
      });
      // 가까운 기준부터: 같은 포지션 → 제목이 같은 포지션 → 직무가 같은 포지션(연차 표기만
      // 다른 백엔드 2년/7년 공고 등) → 포지션은 달라도 지원일이 같은 기록
      const roles = new Set([baseRole(row.positionText), baseRole(positionById[positionId]?.position_name)].filter(Boolean));
      const tiers = [
        (a) => a.position_id === positionId,
        (a) => titleKey(a.position_id) && titleKey(a.position_id) === titleKey(positionId),
        (a) => roles.has(baseRole(positionById[a.position_id]?.position_name)),
        (a) => String(a.applied_at).slice(0, 10) === item.appliedAt,
      ];
      // 그리팅 등록일은 원래 플랫폼 지원일과 같거나 하루 이틀 뒤인 경우가 많아서, 직무가 맞는
      // 기록 중 지원일이 가장 가까운(3일 이내) 게 딱 하나면 그걸 먼저 잡습니다.
      const gap = (a) => Math.abs(new Date(String(a.applied_at).slice(0, 10)) - new Date(item.appliedAt)) / 86400000;
      const compatible = pool.filter((a) => tiers[0](a) || tiers[1](a) || tiers[2](a));
      const closest = Math.min(...compatible.map(gap));
      const nearest = closest <= NEAR_DAYS ? compatible.filter((a) => gap(a) === closest) : [];
      let candidates = [];
      if (nearest.length === 1) {
        candidates = nearest;
      } else {
        for (const tier of tiers) {
          candidates = pool.filter(tier);
          if (candidates.length) break;
        }
      }
      if (candidates.length > 1) {
        const sameDay = candidates.filter((a) => String(a.applied_at).slice(0, 10) === item.appliedAt);
        if (sameDay.length) candidates = sameDay;
      }
      // 같은 파일에서 만들어진 똑같은 기록 여러 개(같은 날 두 번 지원 등)는 순서대로 하나씩 짝지어요.
      if (candidates.length > 1 && interchangeable(candidates)) candidates = [candidates[0]];
      if (candidates.length > 1) {
        const decision = decisions[row.rowId];
        item.candidates = candidates.map((a) => ({
          id: a.application_id ?? a.__tempId,
          positionTitle: positionLabel(a.position_id),
          appliedAt: String(a.applied_at).slice(0, 10),
          stage: stageText(a.current_stage_key, a.application_status),
          channelId: a.channel_id,
        }));
        if (!decision?.pick || (decision.pick !== "new" && !candidates.some((a) => (a.application_id ?? a.__tempId) === decision.pick))) {
          Object.assign(item, {
            action: "review",
            reason: "같은 사람으로 보이는 기존 기록이 여러 개예요 — 맞는 쪽을 골라주세요",
          });
          continue;
        }
        item.decision = decision;
        const others = candidates.filter((a) => (a.application_id ?? a.__tempId) !== decision.pick);
        candidates = decision.pick === "new" ? [] : candidates.filter((a) => (a.application_id ?? a.__tempId) === decision.pick);
        if (decision.removeOthers && decision.pick !== "new") {
          others
            .filter((a) => !a.__tempId && !a.__delete)
            .forEach((a) => {
              Object.assign(a, { __delete: true, __platformClaimed: true, __greetingClaimed: true });
              deletes.push(a);
            });
        }
      }
      if (candidates.length === 1) {
        match = candidates[0];
        matchedBy = "name";
      }
    }

    // ── 원하는 값 계산 ──
    const terminal = outcome === "rejected" || outcome === "withdrawn";
    const desired = {
      current_stage_key: stageKey,
      application_status: STATUS_BY_OUTCOME[outcome],
      hire_date: outcome === "hired" ? row.hireDate ?? match?.hire_date ?? item.appliedAt : null,
      rejected_at: terminal ? row.rejectedAt ?? match?.rejected_at ?? (match ? today : item.appliedAt) : null,
      rejection_reason:
        outcome === "withdrawn" ? "지원 취소" : outcome === "rejected" ? row.rejectionReason ?? match?.rejection_reason ?? null : null,
    };
    // 연봉·입사 가능일은 비어 있을 때만 채웁니다 — 연봉 설문으로 넣은 더 자세한 값을
    // 플랫폼 파일이 다시 덮어쓰지 않게요.
    const fillIfEmpty = (field, value) => {
      if (value != null && (!match || match[field] == null || match[field] === "")) desired[field] = value;
    };
    fillIfEmpty("previous_salary_manwon", row.currentSalary);
    fillIfEmpty("desired_salary_manwon", row.desiredSalary);
    fillIfEmpty("available_date", row.availableDate);

    if (!match) {
      // 같은 업로드 안의 그리팅 행이 이어 붙을 수 있게 색인에도 넣어둡니다.
      const level = guessLevelFromText(row.positionText);
      const record = {
        __tempId: `new:${row.rowId}`,
        __source: row.source,
        candidate_name: row.name,
        position_id: positionId,
        channel_id: channelId,
        applied_at: item.appliedAt,
        candidate_level:
          /\d+\s*년\s*이상/.test(row.positionText ?? "") && level && level !== positionById[positionId]?.level ? level : null,
        source_key: row.source === "그리팅" ? null : row.sourceKey,
        greeting_id: row.source === "그리팅" ? String(row.greetingId) : null,
        previous_salary_manwon: null,
        desired_salary_manwon: null,
        available_date: null,
        ...desired,
        [row.source === "그리팅" ? "__greetingClaimed" : "__platformClaimed"]: true,
        __item: item,
      };
      inserts.push(record);
      index(record);
      Object.assign(item, { action: "insert", stage: stageText(desired.current_stage_key, desired.application_status), record });
      continue;
    }

    match[row.source === "그리팅" ? "__greetingClaimed" : "__platformClaimed"] = true;
    match.__touched = true;
    const keyPatch = {};
    if (row.source === "그리팅") {
      if (!match.greeting_id) keyPatch.greeting_id = String(row.greetingId);
    } else if (!match.source_key && row.sourceKey) {
      keyPatch.source_key = row.sourceKey;
    }

    // 그리팅으로 넘어간 사람은 플랫폼 파일로 단계를 바꾸지 않습니다.
    const governedByGreeting = row.source !== "그리팅" && match.greeting_id;
    // 이미 입사로 기록된 사람은 파일 단계가 뒤처져 있어도(그리팅에 처우 협의로 남아 있는 등) 낮추지 않습니다.
    const keepHired = !governedByGreeting && match.current_stage_key === "HIRED" && stageKey !== "HIRED";
    const ownsPosition = matchedBy === "key" && (row.source !== "그리팅" || !match.source_key);
    const patch = governedByGreeting ? {} : { ...desired, ...(ownsPosition ? { position_id: positionId } : {}) };
    if (keepHired) STAGE_FIELDS.forEach((f) => delete patch[f]);
    const changes = Object.entries(patch)
      .filter(([f, v]) => !same(f, match[f], v))
      .map(([f, v]) => ({ field: f, label: FIELD_LABELS[f], before: displayValue(f, match[f], positionById), after: displayValue(f, v, positionById) }));
    const realPatch = Object.fromEntries(Object.entries(patch).filter(([f, v]) => !same(f, match[f], v)));
    Object.assign(match, realPatch, keyPatch);
    if (keyPatch.source_key) bySourceKey.set(keyPatch.source_key, match);
    if (keyPatch.greeting_id) byGreetingId.set(keyPatch.greeting_id, match);

    const stage = stageText(match.current_stage_key, match.application_status);
    if (match.__tempId) {
      // 같이 올린 다른 파일의 새 지원자와 같은 사람 — 그 기록에 합쳐서 한 명으로 넣습니다.
      match.__item.stage = stage;
      Object.assign(item, { action: "merged", stage, note: `${match.__source} 파일의 새 지원자와 같은 사람이라 합쳤어요` });
      continue;
    }
    item.applicationId = match.application_id;
    item.stage = stage;
    if (governedByGreeting) item.note = "그리팅으로 넘어간 지원자라 단계는 그리팅 기준으로 둬요";
    else if (keepHired)
      item.note = `입사로 기록된 지원자라 단계는 그대로 뒀어요 (파일에는 '${stageText(stageKey, STATUS_BY_OUTCOME[outcome])}')`;
    else if (
      matchedBy === "name" &&
      row.source === "그리팅" &&
      PLATFORM_CHANNELS.has(match.channel_id) &&
      !String(match.application_id).startsWith("GREETING")
    )
      item.note = "원래 지원한 플랫폼 기록에 이어 붙였어요";
    if (changes.length) {
      Object.assign(item, { action: "update", changes });
    } else {
      item.action = "same";
    }
  }

  const employees = planEmployees(
    rows.filter((r) => r.source === HR_SOURCE),
    ctx.employees ?? []
  );
  items.push(...employees.items);

  const counts = { insert: 0, update: 0, same: 0, review: 0, skip: 0, merged: 0, delete: deletes.length };
  items.forEach((i) => (counts[i.action] += 1));

  // 실제 반영에 쓸 값(서버 전용)
  const writes = {
    inserts: inserts.map((rec) => ({ source: rec.__source, record: stripInternal(rec) })),
    updates: apps
      .filter((a) => a.__touched && !a.__delete && hasDiff(a))
      .map((a) => ({ before: a.__original, after: stripInternal(a) })),
    deletes: deletes.map((a) => a.__original),
    employeeInserts: employees.inserts,
    employeeUpdates: employees.updates,
  };

  return {
    counts,
    items: items.map(({ record, ...rest }) => rest),
    unknownPositions: [...unknownPositions.values()],
    unknownStages: [...unknownStages.values()],
    unknownPaths: [...unknownPaths.entries()].map(([path, count]) => ({ path, count })),
    deletes: deletes.map((a) => ({
      id: a.application_id,
      name: a.candidate_name,
      positionTitle: positionLabel(a.position_id),
      appliedAt: String(a.applied_at).slice(0, 10),
    })),
    writes,
  };
}

// ── 인사 데이터 → employees ────────────────────────────────
// 사번으로 같은 사람을 찾고, 사번이 아직 없는 예전 기록은 이름 + 입사일(7일 이내)로 잇습니다.
// 처음 등록할 때처럼 EMPLOYEE_SINCE 이후 입사자만 새로 넣고, 이미 있는 사람은 입사일과
// 상관없이 퇴사일·재직상태 등을 갱신합니다. 소속·직무·입사경로 칸이 비어 있으면 기존 값을 둡니다.
const EMPLOYEE_SINCE = "2023-01-01";
const EMPLOYEE_FIELD_LABELS = {
  name: "이름",
  hire_date: "입사일",
  exit_date: "퇴사일",
  employment_status: "재직상태",
  department: "소속",
  role_title: "직무",
  hire_platform: "입사경로",
  notes: "퇴사 사유",
};

function planEmployees(rows, employees) {
  const emps = employees.map((e) => ({ ...e, __original: e }));
  const byNo = new Map();
  emps.forEach((e) => byNo.set(e.employee_no ?? e.employee_id, e));
  const items = [];
  const inserts = [];
  const seen = new Set();

  rows.forEach((row) => {
    const item = {
      rowId: row.rowId,
      source: row.source,
      fileName: row.fileName,
      where: row.where,
      name: row.name,
      target: "employee",
      positionTitle: [row.department, row.roleTitle].filter(Boolean).join(" · ") || "—",
      appliedAt: row.hireDate,
      stage: row.status ?? "—",
    };
    items.push(item);
    const skip = (reason) => Object.assign(item, { action: "skip", reason });
    if (!row.employeeNo) return skip("사번이 비어 있어요");
    if (seen.has(row.employeeNo)) return skip("파일 안에 같은 사번이 한 번 더 있어요");
    seen.add(row.employeeNo);
    if (/임원|자문/.test(row.workType ?? "")) return skip("임원·자문은 채용 통계에 넣지 않아요");
    if (!row.hireDate) return skip("입사일을 읽지 못했어요");

    let match = byNo.get(row.employeeNo);
    if (!match) {
      // 사번이 없는 예전 기록 중 이름이 같은 사람 — 입사일이 가까운(7일 이내) 쪽, 없으면 한 명뿐일 때만
      const sameName = emps.filter((e) => !e.employee_no && !e.__claimed && normalizeName(e.name) === normalizeName(row.name));
      const near = sameName.filter((e) => Math.abs(new Date(e.hire_date) - new Date(row.hireDate)) <= 7 * 86400000);
      if (near.length === 1) match = near[0];
      else if (!near.length && sameName.length === 1) match = sameName[0];
    }

    const desired = {
      exit_date: row.exitDate,
      employment_status: row.status ?? (row.exitDate ? "퇴사" : "재직중"),
      notes: row.exitReason,
    };
    ["name", "hire_date", "department", "role_title", "hire_platform"].forEach((f, i) => {
      const v = [row.name, row.hireDate, row.department, row.roleTitle, row.hirePlatform][i];
      if (v != null) desired[f] = v;
    });

    if (!match) {
      if (row.hireDate < EMPLOYEE_SINCE) return skip(`${EMPLOYEE_SINCE} 이전 입사자는 대시보드에 넣지 않아요`);
      inserts.push({ employee_id: row.employeeNo, employee_no: row.employeeNo, application_id: null, ...desired });
      return Object.assign(item, { action: "insert" });
    }
    match.__claimed = true;
    const changes = Object.entries(desired)
      .filter(([f, v]) => !same(f, match[f], v))
      .map(([f, v]) => ({ field: f, label: EMPLOYEE_FIELD_LABELS[f], before: displayValue(f, match[f]), after: displayValue(f, v) }));
    changes.forEach(({ field }) => (match[field] = desired[field]));
    if (!match.employee_no) match.employee_no = row.employeeNo;
    Object.assign(item, { action: changes.length ? "update" : "same", changes });
  });

  return {
    items,
    inserts,
    updates: emps.filter((e) => e.__claimed && hasDiff(e)).map((e) => ({ before: e.__original, after: stripInternal(e) })),
  };
}

// 직무만 남긴 포지션 이름 — "[회사명] 백엔드 개발자 / 7년 이상" → "백엔드개발자"
function baseRole(title) {
  return String(title ?? "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/UX\/UI/gi, "UI/UX")
    .replace(/\d+\s*~?\s*\d*\s*년\s*(이상)?/g, "")
    .replace(/미들급|주니어|리드급|시니어|신입[/·]경력|신입|경력/g, "")
    .replace(/[^가-힣a-zA-Z]/g, "")
    .toLowerCase();
}

// 후보들이 같은 파일에서 만들어진 똑같은 기록인지(같은 날 같은 공고에 두 번 지원 등)
function interchangeable(candidates) {
  const sig = (a) =>
    [String(a.application_id ?? a.__tempId).split("-")[0], a.position_id, String(a.applied_at).slice(0, 10), a.current_stage_key, a.application_status].join("|");
  return candidates.every((a) => sig(a) === sig(candidates[0]));
}

function stripInternal(rec) {
  return Object.fromEntries(Object.entries(rec).filter(([k]) => !k.startsWith("__")));
}

function hasDiff(a) {
  const o = a.__original;
  return Object.keys(a).some((k) => !k.startsWith("__") && String(a[k] ?? "") !== String(o[k] ?? ""));
}

function displayValue(field, v, positionById) {
  if (v == null || v === "") return "—";
  if (field === "position_id") return positionById[v]?.position_name ?? v;
  if (field === "current_stage_key") return STAGE_LABEL[v] ?? v;
  if (field.endsWith("_manwon")) return `${Number(v).toLocaleString("ko-KR")}만원`;
  if (field.endsWith("_at") || field.endsWith("_date")) return String(v).slice(0, 10);
  return String(v);
}
