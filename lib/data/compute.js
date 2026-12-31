import { now as currentTime } from "@/lib/demo/mode";
import {
  STAGE_ORDER,
  STAGE_RANK,
  CLOSED_POSITION_STATUSES,
  STAGE_REJECT_LABEL,
  LEVEL_YEAR_RANGE,
  LEVEL_ORDER,
  normalizeLevelGroup,
  SALARY_CEILINGS,
  TARGET_TTF_DAYS,
  POSITION_STATUS_SORT_ORDER,
} from "./constants";
import { filterApplicants } from "@/lib/filters";
import { resolveChannelGroup } from "./channelNames";

const RECENT_HIRE_WINDOW_DAYS = 90;

// Supabase 원본 row(스네이크 케이스, 실 스키마 필드명)를 이 앱 나머지 코드가 쓰는
// 필드명(mock과 최대한 동일)으로 변환합니다. applications에는 목업의 timeline이
// 없어서, 대신 current_stage_key 하나로 "지금까지 도달한 가장 앞선 단계"를 표현합니다
// (그 이전 단계는 모두 통과했다고 간주).
export function normalize(raw) {
  const positionById = {};
  const positions = raw.positions.map((p) => {
    const norm = {
      id: p.position_id,
      title: p.position_name,
      department: p.department,
      level: p.level,
      employmentType: p.employment_type,
      recruitmentType: p.recruitment_type,
      headcount: p.headcount,
      openDate: p.open_date,
      closeDate: p.close_date,
      status: p.status,
      jdSummary: p.job_description,
      notionUrl: p.notion_url ?? null,
      isUrgent: p.is_urgent ?? false,
      recruiterName: p.recruiter_name ?? null,
      // GYM(코치)은 1차만 있고, 사무직군은 1차/2차 면접관이 다른 경우가 많아 따로 둡니다.
      interviewer1st: p.interviewer_1st ?? null,
      interviewer2nd: p.interviewer_2nd ?? null,
    };
    positionById[norm.id] = norm;
    return norm;
  });

  const channelName = {};
  raw.channels.forEach((c) => {
    channelName[c.channel_id] = resolveChannelGroup(c.channel_id, c.channel_name).label;
  });

  const applicants = raw.applications.map((a) => ({
    id: a.application_id,
    name: a.candidate_name || "***",
    positionId: a.position_id,
    channelId: a.channel_id,
    appliedAt: a.applied_at,
    stageKey: a.current_stage_key,
    stageRank: STAGE_RANK[a.current_stage_key] ?? 0,
    status: a.hire_date ? "hired" : a.rejected_at ? "rejected" : "active",
    hireDate: a.hire_date,
    rejectedAt: a.rejected_at,
    rejectReasonCategory: a.rejection_reason || null,
    currentSalaryRaw: a.previous_salary_manwon ?? null,
    desiredSalaryRaw: a.desired_salary_manwon ?? null,
    // 같은 포지션이라도 지원 시점에 요구 경력이 달랐던 경우(예: 백엔드 개발자가
    // 2/3/5/7년 이상으로 여러 번 열림) 지원자별로 다른 연차가 붙어있을 수 있어서,
    // 포지션 자체의 level보다 이 값을 우선합니다.
    candidateLevel: a.candidate_level || null,
  }));

  const costs = raw.costs.map((c) => ({
    id: c.cost_id,
    positionId: c.position_id,
    channelId: c.channel_id,
    category: c.cost_type || "미분류",
    amountKrw: c.amount_krw,
    costDate: c.cost_date,
    incurredMonth: c.cost_date ? c.cost_date.slice(0, 7) : null,
    description: c.description,
    recurringCostId: c.recurring_cost_id ?? null,
    hiredName: c.hired_name ?? null,
  }));

  const departments = [...new Set(positions.map((p) => p.department).filter(Boolean))].sort();

  return { positions, positionById, channels: raw.channels, channelName, applicants, costs, departments };
}

// "불합격 사유 분포"용 재분류 — rejection_reason 원문은 형식적으로 체크된 값이
// 많아서 신뢰하지 않고, 대신 어느 단계에서 떨어졌는지(stageKey)로 분류합니다.
// 노쇼·지원 취소는 원문에 표시가 있으면 각자 별도 카테고리로 집계합니다.
function rejectCategoryForChart(a) {
  const raw = (a.rejectReasonCategory || "").trim();
  if (/노쇼/.test(raw)) return "노쇼";
  if (/취소/.test(raw)) return "지원 취소";
  return STAGE_REJECT_LABEL[a.stageKey] || null;
}

function daysBetween(dateStr, today) {
  if (!dateStr) return null;
  const a = new Date(`${dateStr}T00:00:00Z`);
  return Math.round((today.getTime() - a.getTime()) / 86400000);
}

export function computeFunnelMetrics(raw, filters) {
  const { positionById, applicants, channels } = normalize(raw);
  const today = currentTime();
  const filtered = filterApplicants(applicants, positionById, filters, today);

  const stageCounts = STAGE_ORDER.map((s) => filtered.filter((a) => a.stageRank >= STAGE_RANK[s.key]).length);
  const funnel = STAGE_ORDER.map((s, i) => {
    const count = stageCounts[i];
    const prev = i === 0 ? null : stageCounts[i - 1];
    const conversion = i === 0 ? null : prev ? Math.round((count / prev) * 1000) / 10 : null;
    const dropout = i === 0 ? null : Math.max(prev - count, 0);
    return { stage: s.label, stageKey: s.key, count, conversion, dropout };
  });

  let bottleneckIdx = null;
  funnel.forEach((f, i) => {
    if (i === 0) return;
    if (bottleneckIdx === null || (f.conversion ?? 100) < (funnel[bottleneckIdx].conversion ?? 100)) bottleneckIdx = i;
  });

  const rejected = filtered.filter((a) => a.status === "rejected");
  const reasonCounts = {};
  let uncategorized = 0;
  rejected.forEach((a) => {
    const category = rejectCategoryForChart(a);
    if (!category) {
      uncategorized += 1;
      return;
    }
    reasonCounts[category] = (reasonCounts[category] || 0) + 1;
  });
  const rejectReasons = Object.entries(reasonCounts)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  // 그리팅 자체 지원 경로(다이렉트/자사 페이지/커뮤니티/기타)는 같은 그룹 키로
  // 묶여서 하나의 "그리팅" 행으로 합산됩니다 (resolveChannelGroup 참고).
  const channelGroups = {};
  channels.forEach((c) => {
    const { key, label } = resolveChannelGroup(c.channel_id, c.channel_name);
    (channelGroups[key] ||= { label, channelIds: [] }).channelIds.push(c.channel_id);
  });
  const channelFunnelsRaw = Object.entries(channelGroups)
    .map(([key, { label, channelIds }]) => {
      const rows = filtered.filter((a) => channelIds.includes(a.channelId));
      if (!rows.length) return null;
      const counts = STAGE_ORDER.map((s) => rows.filter((a) => a.stageRank >= STAGE_RANK[s.key]).length);
      const stagePcts = counts.map((count) => Math.round((count / rows.length) * 1000) / 10);
      const stepConversions = counts.map((count, i) => (i === 0 ? null : counts[i - 1] ? Math.round((count / counts[i - 1]) * 1000) / 10 : null));
      return { channelId: key, channel: label, total: rows.length, stageCounts: counts, stagePcts, stepConversions };
    })
    .filter(Boolean)
    .sort((a, b) => b.total - a.total);

  // 채널 ROI 판정 — 채용 비용 탭의 "채널별 지출 내역"(설명 텍스트 기준)과 여기 채널
  // 라벨을 이름으로 매칭해서 CPH를 구합니다(비용 데이터에 channel_id가 안 걸려있어서
  // 이름 매칭 방식을 씁니다). 표본이 3명 미만이거나 비용이 안 잡히는 채널은 판단보류.
  // computeCostMetrics는 이제 항상 "이번 연도"만 보므로, 여기서도 같은 기준으로
  // 비교됩니다(이 페이지의 기간 필터와는 무관).
  const costByLabel = {};
  computeCostMetrics(raw).byChannel.forEach((c) => {
    costByLabel[c.channel] = c.spend;
  });
  const withCph = channelFunnelsRaw.map((cf) => {
    const finalConversion = cf.stagePcts[cf.stagePcts.length - 1];
    const hired = cf.stageCounts[cf.stageCounts.length - 1];
    const spend = costByLabel[cf.channel] ?? null;
    const cph = spend != null && hired > 0 ? Math.round(spend / hired) : null;
    return { ...cf, finalConversion, spend, cph };
  });
  const validConversions = withCph.filter((cf) => cf.total >= 3).map((cf) => cf.finalConversion);
  const validCphs = withCph.filter((cf) => cf.cph != null).map((cf) => cf.cph);
  const avgConversion = validConversions.length ? validConversions.reduce((a, b) => a + b, 0) / validConversions.length : null;
  const avgCph = validCphs.length ? validCphs.reduce((a, b) => a + b, 0) / validCphs.length : null;
  const channelFunnels = withCph.map((cf) => {
    let verdict = "판단보류";
    let verdictReason = cf.total < 3 ? "표본 3명 미만" : "채용 인원이 없어 CPH 계산 불가";
    if (cf.total >= 3 && cf.cph != null && avgConversion != null && avgCph != null) {
      const aboveConversion = cf.finalConversion >= avgConversion;
      const belowCph = cf.cph <= avgCph;
      if (aboveConversion && belowCph) {
        verdict = "유지";
        verdictReason = "전환율·비용 모두 평균보다 좋음";
      } else if (!aboveConversion && !belowCph) {
        verdict = "재검토";
        verdictReason = "전환율·비용 모두 평균보다 나쁨";
      } else {
        verdict = "주시";
        verdictReason = aboveConversion ? "전환율은 좋지만 비용이 비쌈" : "비용은 저렴하지만 전환율이 낮음";
      }
    }
    return { ...cf, verdict, verdictReason };
  });

  return {
    totalApplicants: filtered.length,
    funnel,
    bottleneckIdx,
    rejectReasons,
    rejectedCount: rejected.length - uncategorized,
    channelFunnels,
    lowSample: filtered.length > 0 && filtered.length < 15,
  };
}

// 채용 속도 — 원래 별도 탭이었지만 채용 퍼널과 내용이 겹쳐서 이쪽으로 합쳤습니다.
// 단계별 리드타임(stage_events 기반)은 실데이터에 일부 지원자만 기록돼 있어 신뢰도가
// 낮고, 퍼널 탭의 전환율 기반 병목 분석과 같은 질문("어디서 막히나")에 답하는
// 내용이라 중복을 피해 빼고, Time-to-Fill/Time-to-Hire 두 지표만 남겼습니다.
export function computeSpeedMetrics(raw, filters) {
  const { positionById, positions, applicants } = normalize(raw);
  const today = currentTime();
  const { department, positionId } = filters;

  const filteredPositions = positions.filter(
    (p) => (positionId === "all" || p.id === positionId) && (department === "all" || p.department === department)
  );
  const filledPositions = filteredPositions.filter((p) => CLOSED_POSITION_STATUSES.includes(p.status) && p.closeDate);
  const ttfRows = filledPositions
    .map((p) => daysBetween(p.openDate, new Date(`${p.closeDate}T00:00:00Z`)))
    .filter((v) => v != null);
  const avgTtf = ttfRows.length ? Math.round((ttfRows.reduce((a, b) => a + b, 0) / ttfRows.length) * 10) / 10 : null;

  const filteredApplicants = filterApplicants(applicants, positionById, filters, today);
  const hired = filteredApplicants.filter((a) => a.status === "hired" && a.hireDate);
  const tthRows = hired
    .map((a) => daysBetween(a.appliedAt, new Date(`${a.hireDate}T00:00:00Z`)))
    .filter((v) => v != null);
  const avgTth = tthRows.length ? Math.round((tthRows.reduce((a, b) => a + b, 0) / tthRows.length) * 10) / 10 : null;

  return {
    avgTtf,
    sampleSizeTtf: ttfRows.length,
    avgTth,
    sampleSizeTth: tthRows.length,
    targetTtf: TARGET_TTF_DAYS,
  };
}

export function computePositionsList(raw, { department = "all", status = "all", includeClosed = false } = {}) {
  const { positions, applicants } = normalize(raw);
  return positions
    .filter((p) => (department === "all" || p.department === department) && (status === "all" || p.status === status))
    .filter((p) => status !== "all" || includeClosed || !CLOSED_POSITION_STATUSES.includes(p.status))
    .map((p) => {
      const rows = applicants.filter((a) => a.positionId === p.id);
      const hired = rows.filter((a) => a.status === "hired").length;
      const active = rows.filter((a) => a.status === "active").length;
      const today = currentTime();
      const daysOpen = daysBetween(p.openDate, today);
      return {
        positionId: p.id,
        title: p.title,
        department: p.department,
        level: p.level,
        employmentType: p.employmentType,
        status: p.status,
        isUrgent: p.isUrgent,
        headcount: p.headcount,
        hired,
        activeApplicants: active,
        applicants: rows.length,
        daysOpen,
      };
    })
    .sort((a, b) => {
      const statusDiff = (POSITION_STATUS_SORT_ORDER[a.status] ?? 9) - (POSITION_STATUS_SORT_ORDER[b.status] ?? 9);
      if (statusDiff !== 0) return statusDiff;
      // 같은 상태 안에서는 최근에 오픈된 포지션(경과일이 짧은 것)이 위로 오게 합니다.
      return (a.daysOpen ?? 0) - (b.daysOpen ?? 0);
    });
}

const ALWAYS_OPEN_RECRUITMENT = "상시채용";

// 홈의 "진행 중 포지션 파이프라인" — 진행중 포지션마다 각 단계까지 온 인원(누적).
// 긴급 표시 → 오래 열린 순으로 정렬해서 먼저 챙길 포지션이 위로 오게 합니다.
const PIPELINE_STAGES = [
  { key: "applied", label: "지원", minRank: STAGE_RANK.APPLIED },
  { key: "doc", label: "서류합격", minRank: STAGE_RANK.DOC_REVIEW },
  { key: "interview", label: "면접", minRank: STAGE_RANK.INTERVIEW_1 },
  { key: "offer", label: "오퍼", minRank: STAGE_RANK.OFFER },
  { key: "hired", label: "입사", minRank: STAGE_RANK.HIRED },
];

export function computeOpenPositionPipelines(raw) {
  const { positions, applicants } = normalize(raw);
  const today = currentTime();
  const rows = positions
    .filter((p) => p.status === "진행중")
    .map((p) => {
      const apps = applicants.filter((a) => a.positionId === p.id);
      return {
        positionId: p.id,
        title: p.title,
        level: p.level,
        department: p.department,
        isUrgent: p.isUrgent,
        isAlwaysOpen: p.recruitmentType === ALWAYS_OPEN_RECRUITMENT,
        daysOpen: daysBetween(p.openDate, today),
        inProgress: apps.filter((a) => a.status === "active").length,
        stages: PIPELINE_STAGES.map((s) => ({
          key: s.key,
          label: s.label,
          count: apps.filter((a) => a.stageRank >= s.minRank).length,
        })),
      };
    })
    // 긴급 → 일반(오래 열린 순) → 상시채용 순. 상시채용은 오픈 일수가 의미 없어서 맨 뒤로 보냅니다.
    .sort(
      (a, b) =>
        Number(b.isUrgent) - Number(a.isUrgent) ||
        Number(a.isAlwaysOpen) - Number(b.isAlwaysOpen) ||
        (b.daysOpen ?? 0) - (a.daysOpen ?? 0)
    );
  return { stageLabels: PIPELINE_STAGES.map((s) => s.label), rows };
}

// 홈의 "월별 지원·입사 추이" — 최근 N개월(데이터가 있는 달부터) 지원자 수와 입사자 수.
// 입사자는 홈의 "최근 90일 입사"와 같은 기준(지원 기록의 입사일, 인턴 제외)으로 셉니다.
export function computeMonthlyFlow(raw, months = 12) {
  const { applicants } = normalize(raw);
  const now = currentTime();
  const keys = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const applied = Object.fromEntries(keys.map((k) => [k, 0]));
  const hired = Object.fromEntries(keys.map((k) => [k, 0]));
  applicants.forEach((a) => {
    const am = a.appliedAt?.slice(0, 7);
    if (am in applied) applied[am] += 1;
    const hm = a.hireDate?.slice(0, 7);
    if (a.status === "hired" && hm in hired) hired[hm] += 1;
  });
  const firstWithData = keys.findIndex((k) => applied[k] > 0 || hired[k] > 0);
  return keys.slice(firstWithData < 0 ? keys.length : firstWithData).map((k) => ({
    month: k,
    label: `${Number(k.slice(5))}월`,
    applied: applied[k],
    hired: hired[k],
  }));
}

// 홈의 올해 채용비용 카드 아래 "월별 지출" — 올해 1월부터 이번 달까지 달마다 쓴 금액(환불 차감).
export function computeMonthlySpend(raw) {
  const { costs } = normalize(raw);
  const now = currentTime();
  const year = now.getFullYear();
  return Array.from({ length: now.getMonth() + 1 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const amount = costs.filter((c) => c.incurredMonth === month).reduce((s, c) => s + c.amountKrw, 0);
    return { month, label: `${i + 1}월`, amount };
  });
}

export function computePositionDetail(raw, positionId) {
  const { positionById, applicants, channelName } = normalize(raw);
  const p = positionById[positionId];
  if (!p) return null;
  const today = currentTime();

  const rows = applicants.filter((a) => a.positionId === positionId);
  const hired = rows.filter((a) => a.status === "hired");
  const active = rows.filter((a) => a.status === "active");
  const rejected = rows.filter((a) => a.status === "rejected");

  const stageBreakdown = {};
  STAGE_ORDER.slice(0, -1).forEach((s) => (stageBreakdown[s.label] = 0));
  active.forEach((a) => {
    const label = STAGE_ORDER[a.stageRank]?.label;
    if (label && label in stageBreakdown) stageBreakdown[label] += 1;
  });

  const channelBreakdown = {};
  rows.forEach((a) => {
    const cn = channelName[a.channelId] || a.channelId || "미상";
    channelBreakdown[cn] = (channelBreakdown[cn] || 0) + 1;
  });

  const daysOpen = daysBetween(p.openDate, today);
  const ttf = p.closeDate ? daysBetween(p.openDate, new Date(`${p.closeDate}T00:00:00Z`)) : null;
  const remaining = p.headcount != null ? Math.max(p.headcount - hired.length, 0) : null;

  const pastApplicants = rows
    .filter((a) => a.status === "hired" || a.status === "rejected")
    .map((a) => ({
      applicantId: a.id,
      name: a.name,
      channel: channelName[a.channelId] || a.channelId || "미상",
      status: a.status,
      appliedAt: a.appliedAt,
      resultDate: a.status === "hired" ? a.hireDate : a.rejectedAt,
      rejectReasonCategory: a.rejectReasonCategory,
    }))
    .sort((a, b) => (b.resultDate ?? "").localeCompare(a.resultDate ?? ""));

  return {
    positionId: p.id,
    title: p.title,
    department: p.department,
    level: p.level,
    employmentType: p.employmentType,
    recruitmentType: p.recruitmentType,
    status: p.status,
    isUrgent: p.isUrgent,
    headcount: p.headcount,
    hired: hired.length,
    remaining,
    activeCount: active.length,
    rejectedCount: rejected.length,
    applicants: rows.length,
    daysOpen,
    ttf,
    openDate: p.openDate,
    closeDate: p.closeDate,
    recruiterName: p.recruiterName,
    jdSummary: p.jdSummary,
    notionUrl: p.notionUrl,
    interviewer1st: p.interviewer1st,
    interviewer2nd: p.interviewer2nd,
    stageBreakdown,
    channelBreakdown,
    upcomingInterviews: [], // interviews 테이블 실데이터 입력 전까지는 비어있음
    pastApplicants,
  };
}

export function parseSalaryManwon(raw) {
  if (raw == null) return null;
  // "9,000만원", "6000만원~성과급 20%"처럼 숫자 뒤에 단위·부가설명이 붙어있어도
  // 맨 앞에 나오는 숫자만 뽑아 씁니다.
  const cleaned = String(raw).replace(/,/g, "").trim();
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

// "현재 연봉 vs. 기대 연봉" — 지원자 단위 비교. 실 스키마엔 오퍼연봉 컬럼이 없어서
// (기대연봉/현재연봉만 있음) 오퍼 비교 대신 이 둘을 씁니다. "실제 경력"은 지원자의
// 경력 연차를 담는 컬럼이 실 스키마에 아직 없어서 항상 "—"로 내려갑니다.
// 포지션은 position_id가 아니라 제목(title) 기준으로 필터링합니다 — 같은 이름의
// 포지션이 채용 시기별로 서로 다른 position_id를 갖는 경우가 많아서(예: "백엔드
// 개발자"가 경력 요건이 다른 채용 건으로 여러 번 열림), id로 필터링하면 같은
// 이름인데도 다른 채용 건이 목록에서 빠지는 문제가 있었습니다.
export function computeSalaryComparison(raw, { positionTitle = "all", level = "all" } = {}) {
  const { positionById, applicants } = normalize(raw);
  return applicants
    .filter((a) => positionTitle === "all" || positionById[a.positionId]?.title === positionTitle)
    .filter((a) => level === "all" || normalizeLevelGroup(a.candidateLevel || positionById[a.positionId]?.level) === level)
    .map((a) => {
      const p = positionById[a.positionId];
      const effectiveLevel = a.candidateLevel || p?.level || null;
      const currentSalary = parseSalaryManwon(a.currentSalaryRaw);
      const desiredSalary = parseSalaryManwon(a.desiredSalaryRaw);
      return {
        applicantId: a.id,
        name: a.name,
        position: p?.title ?? a.positionId,
        levelRaw: effectiveLevel,
        requiredLevel: effectiveLevel ? `${effectiveLevel} (${LEVEL_YEAR_RANGE[effectiveLevel] ?? "—"})` : "—",
        actualLevel: "—",
        department: p?.department ?? "—",
        currentSalary,
        currentSalaryRaw: a.currentSalaryRaw,
        desiredSalary,
        desiredSalaryRaw: a.desiredSalaryRaw,
        diff: currentSalary != null && desiredSalary != null ? desiredSalary - currentSalary : null,
      };
    })
    .filter((r) => r.currentSalary != null || r.desiredSalary != null || r.currentSalaryRaw || r.desiredSalaryRaw);
}

// 현재연봉만으로 직군(부서)·포지션 단위 요약을 냅니다. 기대연봉은 실 데이터에서
// 입력된 표본이 극히 적어(현재연봉 대비 10분의 1 이하) 평균 비교 자체가 의미가
// 없어서, 현재연봉 하나만 가지고 분석합니다. 표본이 1명뿐이면 평균·범위가 우연에
// 가까워 2명 이상인 그룹만 남깁니다.
// 0·1만원이나 3억 5천처럼 입력 실수로 보이는 현재연봉은 평균·범위를 크게 왜곡해서 뺍니다.
const SALARY_PLAUSIBLE_MIN_MANWON = 1000;
const SALARY_PLAUSIBLE_MAX_MANWON = 30000;

export function computeCurrentSalaryInsights(raw) {
  const { positionById, applicants } = normalize(raw);
  const parsed = applicants
    .map((a) => {
      const p = positionById[a.positionId];
      return {
        department: p?.department ?? null,
        position: p?.title ?? null,
        level: normalizeLevelGroup(a.candidateLevel || p?.level),
        current: parseSalaryManwon(a.currentSalaryRaw),
      };
    })
    .filter((r) => r.current != null);
  const rows = parsed.filter((r) => r.current >= SALARY_PLAUSIBLE_MIN_MANWON && r.current <= SALARY_PLAUSIBLE_MAX_MANWON);
  const excludedCount = parsed.length - rows.length;

  function summarize(group) {
    if (!group.length) return null;
    const values = group.map((r) => r.current);
    const avg = Math.round(values.reduce((s, v) => s + v, 0) / values.length);
    return { avg, min: Math.min(...values), max: Math.max(...values), sampleSize: values.length };
  }

  function groupBy(key) {
    const map = {};
    rows.forEach((r) => {
      if (!r[key]) return;
      (map[r[key]] ||= []).push(r);
    });
    return Object.entries(map)
      .map(([label, group]) => ({ label, ...summarize(group) }))
      .filter((g) => g.sampleSize >= 2)
      .sort((a, b) => b.avg - a.avg);
  }

  const byDepartment = groupBy("department");
  // 포지션별 전체 평균에, 그 포지션 안에서 다시 연차(주니어/미들/시니어)별 평균을
  // 하위 항목으로 붙입니다 — 같은 포지션 이름 안에 경력 레벨이 다른 채용 건이 섞여
  // 있을 때, 어느 연차가 얼마인지 바로 그 자리에서 봅니다. 연차별 항목은 표본이
  // 적어도(1명이어도) 보여주되 표본 수를 같이 표시하고, 피플팀이 준 연봉
  // 마지노선(SALARY_CEILINGS)이 있으면 실제 평균과 대조해 초과분을 같이 냅니다.
  const byPosition = Object.entries(
    rows.reduce((map, r) => {
      if (!r.position) return map;
      (map[r.position] ||= []).push(r);
      return map;
    }, {})
  )
    .map(([label, group]) => {
      const overall = summarize(group);
      if (!overall) return null;
      const byLevel = LEVEL_ORDER.map((level) => {
        const s = summarize(group.filter((r) => r.level === level));
        if (!s) return null;
        const ceiling = SALARY_CEILINGS[label]?.[level] ?? null;
        const overCeiling = ceiling != null ? s.avg - ceiling : null;
        return { label: level, ...s, ceiling, overCeiling };
      }).filter(Boolean);
      return { label, ...overall, byLevel };
    })
    .filter((g) => g && g.sampleSize >= 2)
    .sort((a, b) => b.avg - a.avg);

  // 최고-최저 편차가 큰 포지션 = 같은 이름 안에 서로 다른 경력 레벨의 채용 건이
  // 섞여 있을 가능성이 큰 곳 — 레벨별로 처우 기준을 나눠서 보라는 신호로 씁니다.
  const widestRangePosition = [...byPosition].sort((a, b) => b.max - b.min - (a.max - a.min))[0] ?? null;

  // 같은 포지션 안에 주니어·시니어가 둘 다 있으면 그 격차를 바로 뽑아 보여줍니다
  // (격차가 가장 큰 포지션을 대표로 씁니다).
  const juniorSeniorGaps = byPosition
    .map((p) => {
      const junior = p.byLevel.find((l) => l.label === "주니어");
      const senior = p.byLevel.find((l) => l.label === "시니어");
      if (!junior || !senior) return null;
      return { position: p.label, junior, senior, gap: senior.avg - junior.avg };
    })
    .filter(Boolean)
    .sort((a, b) => b.gap - a.gap);

  // 마지노선을 초과한 포지션×연차를 초과분이 큰 순서로 정리합니다.
  const ceilingOverages = byPosition
    .flatMap((p) => p.byLevel.filter((l) => l.overCeiling != null && l.overCeiling > 0).map((l) => ({ position: p.label, ...l })))
    .sort((a, b) => b.overCeiling - a.overCeiling);

  return {
    overall: summarize(rows),
    byDepartment,
    byPosition,
    widestRangePosition,
    juniorSeniorGapTop: juniorSeniorGaps[0] ?? null,
    ceilingOverages,
    excludedCount,
    plausibleRange: [SALARY_PLAUSIBLE_MIN_MANWON, SALARY_PLAUSIBLE_MAX_MANWON],
  };
}

export const COST_CATEGORY_LABELS = ["플랫폼 수수료", "헤드헌팅 수수료", "리퍼럴", "그리팅 구독료"];
// 카테고리 이름 옆에 붙는 보조 설명 (예: 정액 구독료의 월 단가).
export const COST_CATEGORY_NOTE = { "그리팅 구독료": "(월 정액)" };

// 플랫폼/거래처명을 비워두고 등록한 비용도 "기타"로 뭉치지 않도록, 비용 항목에서
// 거래처를 짐작합니다. 그리팅 구독료는 "그리팅"으로 잡혀야 그리팅 입사자와 이어져 CPH가 나옵니다.
const CATEGORY_DEFAULT_VENDOR = { "그리팅 구독료": "그리팅" };

// 비용에 적는 거래처명과 임직원 명단의 입사 경로(hire_platform) 표기가 다른 경우 —
// 이어줘야 그 경로로 들어온 입사자 수로 CPH를 계산할 수 있습니다.
const VENDOR_HIRE_PLATFORM = {
  서치펌: "헤드헌터(서치펌)",
  "리퍼럴(인재 추천)": "사내추천",
  리퍼럴: "사내추천",
};

export function costVendorLabel(c) {
  return c.description?.trim() || CATEGORY_DEFAULT_VENDOR[c.category] || c.category || "기타";
}

// 채용 비용 탭은 필터 없이 "이번 연도" 하나로 고정합니다 — 여러 필터를 두면
// 채용비용(cost)과 채용인원(employees)의 기준 기간이 서로 어긋나기 쉬워서(예:
// "전체 기간"으로 두면 비용은 전체인데 인원도 전체라 다른 화면의 "이번 연도" 수치와
// 안 맞는 문제가 있었습니다), 아예 이번 연도로 통일합니다.
export function computeCostMetrics(raw) {
  const { costs } = normalize(raw);
  const today = currentTime();
  const currentYear = today.getFullYear();
  const filteredCosts = costs.filter((c) => c.incurredMonth && c.incurredMonth.startsWith(String(currentYear)));

  const totalSpend = filteredCosts.reduce((sum, c) => sum + c.amountKrw, 0);

  // 채용 인원은 employees 임직원 마스터의 이번 연도 입사자 기준으로 셉니다(이유는
  // 아래 byChannel 계산부 주석 참고) — applications 기반 채용 인원은 이 시스템으로
  // 직접 추적된 지원자만 있어서 표본이 너무 작습니다.
  const filteredEmployees = (raw.employees ?? []).filter((e) => {
    if (!e.hire_date) return false;
    return new Date(`${e.hire_date}T00:00:00Z`).getFullYear() === currentYear;
  });

  const categoriesPresent = [...new Set(filteredCosts.map((c) => c.category))];
  const allCategories = [...new Set([...COST_CATEGORY_LABELS, ...categoriesPresent])];
  const byCategory = allCategories.map((label) => {
    const rows = filteredCosts.filter((c) => c.category === label);
    const amount = rows.reduce((s, c) => s + c.amountKrw, 0);
    // "플랫폼 수수료"는 리멤버/원티드/그룹바이 등 여러 플랫폼 비용의 합이라, 어느 플랫폼이
    // 얼마를 차지하는지 description(거래처명) 기준으로 한 번 더 쪼개서 보여줍니다.
    let breakdown;
    if (label === "플랫폼 수수료" && rows.length) {
      const byVendor = {};
      rows.forEach((c) => {
        const vendor = c.description?.trim() || "기타";
        byVendor[vendor] = (byVendor[vendor] || 0) + c.amountKrw;
      });
      breakdown = Object.entries(byVendor)
        .map(([vendor, vendorAmount]) => ({ label: vendor, amount: vendorAmount }))
        .sort((a, b) => b.amount - a.amount);
    }
    return { category: label, label, amount, breakdown };
  });

  // 실 비용 데이터엔 channel_id 연결이 아직 없어서(수기 입력분), 채널/거래처별
  // 지출 내역은 description(원티드/리멤버/그룹바이/그리팅/헤드헌팅/리퍼럴 등)으로 묶습니다.
  const spendByVendor = {};
  const vendorCategorySpend = {};
  filteredCosts.forEach((c) => {
    const label = costVendorLabel(c);
    spendByVendor[label] = (spendByVendor[label] || 0) + c.amountKrw;
    const byCat = (vendorCategorySpend[label] ||= {});
    byCat[c.category] = (byCat[c.category] || 0) + c.amountKrw;
  });
  // 한 거래처에 여러 항목이 섞여 있으면 금액이 가장 큰 항목을 그 거래처의 항목으로 봅니다.
  const vendorCategory = (label) =>
    Object.entries(vendorCategorySpend[label] ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // 채용 인원은 employees 임직원 마스터의 hire_platform(이번 연도 입사자만) 기준으로
  // 셉니다 — applications 기반 채널 집계는 이 시스템으로 직접 추적된 지원자만 있어서
  // 표본이 너무 작고, employees 쪽이 실제 입사자 전체를 담고 있어 더 정확합니다.
  // 위 지출 내역의 description 라벨과 hire_platform 이름이 같으면 그 채널의 CPH를
  // 계산합니다 — 지출액만으로는 "어디가 비효율적인 채널인지" 알 수 없어서입니다.
  const hiresByLabel = {};
  (raw.employees ?? []).forEach((e) => {
    if (!e.hire_date || !e.hire_platform) return;
    if (new Date(`${e.hire_date}T00:00:00Z`).getFullYear() !== currentYear) return;
    hiresByLabel[e.hire_platform] = (hiresByLabel[e.hire_platform] || 0) + 1;
  });
  const byChannel = Object.entries(spendByVendor)
    .map(([label, spend]) => {
      const hires = hiresByLabel[VENDOR_HIRE_PLATFORM[label] ?? label] ?? 0;
      return {
        channelId: label,
        channel: label,
        category: vendorCategory(label),
        spend,
        hires,
        cph: hires > 0 ? Math.round(spend / hires) : null,
      };
    })
    .sort((a, b) => b.spend - a.spend);

  const totalHires = filteredEmployees.length;
  const avgCph = totalHires ? Math.round(totalSpend / totalHires) : null;
  const channelsWithCph = byChannel.filter((c) => c.cph != null);
  const cheapestChannel = channelsWithCph.length ? [...channelsWithCph].sort((a, b) => a.cph - b.cph)[0] : null;
  const priciestChannel = channelsWithCph.length ? [...channelsWithCph].sort((a, b) => b.cph - a.cph)[0] : null;

  return {
    totalSpend,
    byCategory,
    byChannel,
    cheapestChannel,
    priciestChannel,
    unattributed: 0,
    avgCph,
    totalHires,
  };
}

export function computeHomeMetrics(raw) {
  const { positions, positionById, applicants } = normalize(raw);
  const today = currentTime();

  const stageCounts = STAGE_ORDER.map((s) => applicants.filter((a) => a.stageRank >= STAGE_RANK[s.key]).length);
  const funnel = STAGE_ORDER.map((s, i) => {
    const count = stageCounts[i];
    const prev = i === 0 ? null : stageCounts[i - 1];
    const conversion = i === 0 ? null : prev ? Math.round((count / prev) * 1000) / 10 : null;
    return { stage: s.label, stageKey: s.key, count, conversion };
  });
  const stepConversions = funnel.slice(1).map((f) => f.conversion).filter((v) => v != null);
  const avgStageConversion = stepConversions.length
    ? Math.round((stepConversions.reduce((a, b) => a + b, 0) / stepConversions.length) * 10) / 10
    : null;

  const offerReached = applicants.filter((a) => a.stageRank >= STAGE_RANK.OFFER).length;
  const hiredCount = applicants.filter((a) => a.status === "hired").length;
  const finalHireRate = offerReached ? Math.round((hiredCount / offerReached) * 1000) / 10 : null;

  // 정부지원사업 인턴은 채용 퍼널(positions/applications)과 분리해서 관리하고
  // (TTF·CPH 왜곡 방지), "최근 입사자"에도 정규 채용만 보여줍니다(인턴 제외).
  const recentHires = applicants
    .filter((a) => {
      if (a.status !== "hired" || !a.hireDate) return false;
      const d = daysBetween(a.hireDate, today);
      return d != null && d >= 0 && d <= RECENT_HIRE_WINDOW_DAYS;
    })
    .map((a) => ({
      applicantId: a.id,
      name: a.name,
      positionTitle: positionById[a.positionId]?.title ?? "—",
      hireDate: a.hireDate,
    }))
    .sort((a, b) => (b.hireDate ?? "").localeCompare(a.hireDate ?? ""));
  const hiredRecentCount = recentHires.length;

  // "진행 중"이라는 이름에 맞게 진짜 진행중 상태만 포함합니다 (보류는 진행중이 아님).
  const openPositions = positions
    .filter((p) => p.status === "진행중")
    .map((p) => {
      const rows = applicants.filter((a) => a.positionId === p.id);
      const active = rows.filter((a) => a.status === "active");
      const hired = rows.filter((a) => a.status === "hired");
      const daysOpen = daysBetween(p.openDate, today);
      const remaining = p.headcount != null ? Math.max(p.headcount - hired.length, 0) : null;
      return {
        positionId: p.id,
        title: p.title,
        department: p.department,
        headcount: p.headcount,
        hired: hired.length,
        remaining,
        applicants: rows.length,
        activeApplicants: active.length,
        daysOpen: daysOpen ?? 0,
        isUrgent: p.isUrgent,
        isAlwaysOpen: p.recruitmentType === ALWAYS_OPEN_RECRUITMENT,
      };
    })
    // 관리자가 직접 표시한 긴급 포지션을 최우선으로, 그 다음은 오래 열려있는 순서로.
    .sort((a, b) => (b.isUrgent === a.isUrgent ? b.daysOpen - a.daysOpen : b.isUrgent ? 1 : -1));

  const urgentOpenCount = openPositions.filter((p) => p.isUrgent).length;

  // 부서/지점별 채용 현황 요약 — "어디서 몇 건 뽑는지"를 한눈에 보기 위한 집계.
  const departmentSummaryMap = {};
  openPositions.forEach((p) => {
    const key = p.department || "부서 미지정";
    const entry = (departmentSummaryMap[key] ||= {
      department: key,
      count: 0,
      alwaysHiringCount: 0,
      urgentCount: 0,
      totalApplicants: 0,
    });
    entry.count += 1;
    if (p.headcount == null) entry.alwaysHiringCount += 1;
    if (p.isUrgent) entry.urgentCount += 1;
    entry.totalApplicants += p.applicants;
  });
  const departmentSummary = Object.values(departmentSummaryMap).sort(
    (a, b) => b.urgentCount - a.urgentCount || b.count - a.count
  );

  // 실데이터엔 포지션 우선순위 컬럼이 없어서, 긴급 표시가 없으면 "가장 오래
  // 열려있는 포지션"을 대신 우선 점검 대상으로 씁니다.
  const staleThresholdDays = 60;
  // 상시채용 공고는 처음 연 날부터 세면 몇 년이 돼서 "오래 열린 포지션"에서 뺍니다.
  const staleOpenCount = openPositions.filter((p) => !p.isAlwaysOpen && p.daysOpen >= staleThresholdDays).length;

  const issues = [];
  openPositions.forEach((p) => {
    const rows = applicants.filter((a) => a.positionId === p.positionId);
    const lastApplied = rows.reduce((max, a) => (a.appliedAt > max ? a.appliedAt : max), "0000-00-00");
    const daysSinceLastApplicant = lastApplied !== "0000-00-00" ? daysBetween(lastApplied, today) : null;
    if (daysSinceLastApplicant != null && daysSinceLastApplicant >= 21) {
      issues.push({
        id: `issue-noapp-${p.positionId}`,
        severity: daysSinceLastApplicant >= 35 ? "critical" : "warning",
        title: `${p.title} 포지션, ${daysSinceLastApplicant}일째 신규 지원자 없음`,
        detail: "소싱 채널을 재점검하거나 채용 조건을 다시 검토해볼 시점입니다. · 채용 현황 탭",
      });
    }
    if (p.activeApplicants === 0 && (p.remaining == null || p.remaining > 0)) {
      issues.push({
        id: `issue-empty-${p.positionId}`,
        severity: "critical",
        title: `${p.title} 포지션, 진행 중인 지원자가 없습니다`,
        detail: "현재 파이프라인에 남은 후보가 없어 소싱을 강화해야 합니다. · 채용 현황 탭",
      });
    }
  });
  if (!issues.length) {
    issues.push({ id: "issue-none", severity: "info", title: "현재 확인이 필요한 이슈가 없습니다", detail: "모든 포지션이 정상 흐름입니다." });
  }

  return {
    funnel,
    bottleneckIdx: (() => {
      let idx = null;
      funnel.forEach((f, i) => {
        if (i === 0) return;
        if (idx === null || (f.conversion ?? 100) < (funnel[idx].conversion ?? 100)) idx = i;
      });
      return idx;
    })(),
    avgStageConversion,
    finalHireRate,
    hiredRecentCount,
    recentHires,
    recentHireWindowDays: RECENT_HIRE_WINDOW_DAYS,
    openPositionsCount: openPositions.length,
    staleOpenCount,
    urgentOpenCount,
    departmentSummary,
    openPositions,
    issues,
  };
}

// 정부지원사업 인턴 현황 — 채용 퍼널(positions/applications)과는 분리해서 보여줍니다.
// 데이터 관리에서 올린 인사 데이터(employees)의 입사경로 "인턴지원사업"이 기준이라 파일만
// 올리면 자동으로 바뀝니다. 예전에 손으로 넣어둔 intern_hires 명단은 인사 데이터에 아직
// 없는 사람만 이어서 보여줍니다(인사 데이터를 올리기 전에도 명단이 비지 않게).
const INTERN_PLATFORM = "인턴지원사업";

export function computeInternRoster(raw) {
  const today = currentTime();
  const endedBy = (endDate) => endDate && new Date(`${endDate}T00:00:00Z`) < today;
  const fromHr = (raw.employees ?? [])
    .filter((e) => e.hire_platform === INTERN_PLATFORM && e.hire_date)
    .map((e) => ({
      internId: e.employee_id,
      name: e.name,
      department: e.department ?? "부서 미지정",
      role: e.role_title,
      startDate: e.hire_date,
      endDate: e.exit_date,
      active: e.employment_status ? e.employment_status !== "퇴사" : !endedBy(e.exit_date),
    }));
  const hrNames = new Set(fromHr.map((i) => i.name));
  const manual = (raw.internHires ?? [])
    .filter((i) => !hrNames.has(i.name))
    .map((i) => ({
      internId: i.intern_id,
      name: i.name,
      department: i.department,
      role: i.role,
      startDate: i.start_date,
      endDate: i.end_date,
      active: !endedBy(i.end_date),
    }));
  return [...fromHr, ...manual].sort(
    (a, b) => Number(b.active) - Number(a.active) || (b.startDate ?? "").localeCompare(a.startDate ?? "")
  );
}

function tenureMonthsBetween(startDate, endDate, today) {
  if (!startDate) return null;
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = endDate ? new Date(`${endDate}T00:00:00Z`) : today;
  const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  return Math.max(months, 0);
}

// "최근 입사자" 로스터는 employees 테이블(피플팀 임직원 마스터) 전체를 그대로
// 보여줍니다 — applications(채용 퍼널)에는 이 시스템으로 직접 추적된 소수만 있어서,
// 실제 회사 입사자 현황과는 표본이 많이 달랐습니다. 정부지원사업 인턴은 "인턴 현황"
// 카드에서 이미 따로 보여주므로 여기서는 제외합니다.
export function computeHireRoster(raw, filters = {}) {
  const today = currentTime();
  const periodDays = filters.period && filters.period !== "all" ? Number(filters.period) : null;
  const department = filters.department && filters.department !== "all" ? filters.department : null;

  return (raw.employees ?? [])
    .filter((e) => e.hire_date && e.hire_platform !== "인턴지원사업")
    .map((e) => ({
      id: e.employee_id,
      name: e.name,
      department: e.department ?? "부서 미지정",
      positionTitle: e.role_title ?? "—",
      channel: e.hire_platform ?? "—",
      hireDate: e.hire_date,
      exitDate: e.exit_date ?? null,
      status: e.employment_status || (e.exit_date ? "퇴사" : "재직중"),
      tenureMonths: tenureMonthsBetween(e.hire_date, e.exit_date, today),
    }))
    .filter((h) => {
      if (department && h.department !== department) return false;
      if (periodDays) {
        const d = daysBetween(h.hireDate, today);
        if (d == null || d < 0 || d > periodDays) return false;
      }
      return true;
    })
    .sort((a, b) => (b.hireDate ?? "").localeCompare(a.hireDate ?? ""));
}

// 인턴지원사업은 계약 기간이 정해진 프로그램이라 근속이 구조적으로 짧아서, 채용 플랫폼별 근속
// 비교에서 제외합니다. employees.hire_platform은 임직원 명단 원문이고, 채용 퍼널의 channels와는 별개입니다.
const PLATFORM_TENURE_EXCLUDE = new Set(["인턴지원사업"]);

export function computePlatformTenureStats(raw) {
  const today = currentTime();
  const byPlatform = {};
  (raw.employees ?? []).forEach((e) => {
    if (!e.hire_platform || !e.hire_date || PLATFORM_TENURE_EXCLUDE.has(e.hire_platform)) return;
    const g = (byPlatform[e.hire_platform] ||= { platform: e.hire_platform, count: 0, active: 0, exited: 0, tenureMonthsSum: 0 });
    g.count += 1;
    if (e.employment_status === "재직중") g.active += 1;
    else g.exited += 1;
    g.tenureMonthsSum += tenureMonthsBetween(e.hire_date, e.exit_date, today);
  });
  return Object.values(byPlatform)
    .map((g) => ({
      platform: g.platform,
      count: g.count,
      active: g.active,
      exited: g.exited,
      avgTenureMonths: Math.round((g.tenureMonthsSum / g.count) * 10) / 10,
      exitRate: Math.round((g.exited / g.count) * 1000) / 10,
    }))
    .sort((a, b) => b.avgTenureMonths - a.avgTenureMonths);
}

// 특정 채용 플랫폼으로 들어온 임직원 개개인을 근속 긴 순으로 보여줍니다(홈 화면의
// "최장 근속 채용 플랫폼" 카드에서, 플랫폼별 평균 대신 그 1위 플랫폼으로 들어와
// 실제로 장기 근속 중인 사람들을 개인 단위로 보여줄 때 씁니다 — 사내추천에 한정되지 않고
// 그때그때 평균 근속이 가장 긴 플랫폼을 그대로 따라갑니다).
export function computeEmployeesByPlatform(raw, platform, limit = 4) {
  const today = currentTime();
  return (raw.employees ?? [])
    .filter((e) => e.hire_platform === platform && e.hire_date)
    .map((e) => ({
      name: e.name,
      hireDate: e.hire_date,
      exitDate: e.exit_date ?? null,
      tenureMonths: tenureMonthsBetween(e.hire_date, e.exit_date, today),
      status: e.employment_status || (e.exit_date ? "퇴사" : "재직중"),
    }))
    .sort((a, b) => b.tenureMonths - a.tenureMonths)
    .slice(0, limit);
}

// "총 채용 ROI" — 채용 비용 탭의 CPH(채용 1명당 비용)는 근속을 고려하지 않는데,
// 빨리 뽑아도 금방 나가면 실질적으로는 더 비싼 채용입니다. CPH를 평균 근속(연)으로
// 나눠서 "1년 근속당 실효 채용비용"으로 환산합니다 — 낮을수록 좋습니다.
// totalSpend/totalHires는 채용 비용 탭의 채널별 CPH와 같은 방식으로 "이번 연도"만
// 봅니다 — applications 기반 채용 인원은 이 시스템으로 직접 추적된 사람뿐이라 표본이
// 너무 작아서, employees 임직원 마스터의 실제 이번 연도 입사자 전체로 계산합니다
// (비용도 같은 연도로 맞춰야 CPH가 왜곡되지 않아서 이번 연도 지출만 더합니다).
export function computeOverallRecruitingRoi(raw) {
  const today = currentTime();
  const currentYear = today.getFullYear();

  const totalSpend = (raw.costs ?? [])
    .filter((c) => c.cost_date && new Date(`${c.cost_date}T00:00:00Z`).getFullYear() === currentYear)
    .reduce((sum, c) => sum + c.amount_krw, 0);

  let totalHires = 0;
  let count = 0;
  let exited = 0;
  let tenureMonthsSum = 0;
  (raw.employees ?? []).forEach((e) => {
    if (!e.hire_date) return;
    if (new Date(`${e.hire_date}T00:00:00Z`).getFullYear() === currentYear) totalHires += 1;
    if (!e.hire_platform || PLATFORM_TENURE_EXCLUDE.has(e.hire_platform)) return;
    count += 1;
    if (e.employment_status !== "재직중") exited += 1;
    tenureMonthsSum += tenureMonthsBetween(e.hire_date, e.exit_date, today);
  });

  const avgCph = totalHires ? Math.round(totalSpend / totalHires) : null;
  const avgTenureMonths = count ? Math.round((tenureMonthsSum / count) * 10) / 10 : null;
  const exitRate = count ? Math.round((exited / count) * 1000) / 10 : null;
  const costPerRetainedYear = avgCph != null && avgTenureMonths ? Math.round(avgCph / (avgTenureMonths / 12)) : null;

  return {
    totalSpend,
    totalHires,
    avgCph,
    tenureSampleSize: count,
    avgTenureMonths,
    exitRate,
    costPerRetainedYear,
  };
}
