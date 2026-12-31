"use client";

import { assertWritable, IS_DEMO } from "@/lib/demo/mode";
import { sampleFiles } from "@/lib/demo/data";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import clsx from "clsx";
import { LEVEL_YEAR_RANGE } from "@/lib/data/constants";
import { guessLevelFromText, stripLevelSuffix } from "@/lib/data/positionAliases";
import { groupPositionOptions } from "@/lib/data/positionOptions";
import { kstToday } from "@/lib/data/recurringCosts";
import { parseWorkbook } from "@/lib/import/parseWorkbook";
import { SOURCES, SURVEY_SOURCE, resultOptionsFor } from "@/lib/import/rules";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { DepartmentSelect } from "@/components/ui/DepartmentSelect";
import { createPosition } from "../positions/actions";
import { commitImport, previewImport, saveAlias, saveStageAlias, undoImport } from "./actions";

const NEW_POSITION = "__new__";
const STALE_DAYS = 14;
const LIST_LIMIT = 200;
const SOURCE_DOT = {
  원티드: "#2a78d6",
  그룹바이: "#1baf7a",
  리멤버: "#8b5cf6",
  그리팅: "#64748b",
  "연봉 설문": "#d97706",
  "인사 데이터": "#0f172a",
};

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";

function SourceTag({ source }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[11.5px] font-semibold text-gray-700">
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: SOURCE_DOT[source] ?? "#94a3b8" }} />
      {source}
    </span>
  );
}

function daysBetween(fromIso, today) {
  const from = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(fromIso));
  return Math.round((new Date(`${today}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
}

function fmtDateTime(iso) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function UploadPageClient({ positions, batches }) {
  const router = useRouter();
  const [files, setFiles] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [plan, setPlan] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const nextFileId = useRef(1);
  const requestId = useRef(0);

  const rows = useMemo(() => files.flatMap((f) => f.rows ?? []), [files]);

  // 파일이나 선택이 바뀔 때마다 자동으로 다시 검사합니다(저장은 하지 않음).
  useEffect(() => {
    if (!rows.length) {
      setPlan(null);
      return;
    }
    const id = ++requestId.current;
    setChecking(true);
    setError(null);
    previewImport(rows, decisions)
      .then((res) => {
        if (id !== requestId.current) return;
        if (res.error) {
          setError(res.error);
          setPlan(null);
        } else {
          setPlan(res.plan);
        }
      })
      .catch((err) => id === requestId.current && setError(`검사 실패: ${err.message}`))
      .finally(() => id === requestId.current && setChecking(false));
  }, [rows, decisions, refreshKey]);

  async function addFiles(fileList) {
    setApplied(null);
    const added = [];
    for (const file of Array.from(fileList)) {
      const id = nextFileId.current++;
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const parsed = parseWorkbook(XLSX, wb, file.name);
        added.push({
          id,
          name: file.name,
          source: parsed.source,
          detail: parsed.detail,
          error: parsed.error ?? null,
          rows: (parsed.rows ?? []).map((r, i) => ({ ...r, rowId: `${id}-${i}` })),
        });
      } catch {
        added.push({ id, name: file.name, error: "파일을 열지 못했어요. 엑셀(.xlsx) 파일인지 확인해주세요.", rows: [] });
      }
    }
    // 같은 이름의 파일을 다시 넣으면 새 것으로 바꿉니다.
    setFiles((prev) => [...prev.filter((f) => !added.some((a) => a.name === f.name)), ...added]);
  }

  function removeFile(id) {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleApply() {
    setApplying(true);
    setError(null);
    try {
      assertWritable();
      const { counts } = await commitImport(
        rows,
        decisions,
        files.filter((f) => f.source).map((f) => f.name)
      );
      setApplied(counts);
      setFiles([]);
      setDecisions({});
      setPlan(null);
      router.refresh();
    } catch (err) {
      setError(`반영 실패: ${err.message}`);
    } finally {
      setApplying(false);
    }
  }

  const blocked = !plan || plan.counts.review > 0;
  const writable = plan ? plan.counts.insert + plan.counts.update + plan.counts.delete : 0;

  return (
    <>
      <PageHeader
        title="데이터 관리"
        subtitle="플랫폼에서 내려받은 최신 파일을 그대로 넣으세요. 새 지원자는 추가하고, 이미 있는 지원자는 바뀐 것만 업데이트해요."
      />

      <Freshness batches={batches} />

      <Card
        title="1. 파일 넣기"
        subtitle="원티드·그룹바이·리멤버·그리팅 지원자 파일, 연봉 설문 응답 시트, 인사 데이터를 알아서 구분해요. 여러 개를 한 번에 넣어도 돼요."
      >
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          className={clsx(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
            dragOver ? "border-blue-400 bg-blue-50" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
          )}
        >
          <span className="text-[13.5px] font-semibold text-gray-700">여기에 파일을 끌어다 놓거나 눌러서 선택하세요</span>
          <span className="text-[12px] text-gray-400">.xlsx · 전화번호·이메일 같은 개인정보 칸은 읽지 않고 버려요</span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>

        {IS_DEMO && files.length === 0 && (
          <button
            type="button"
            onClick={() => setFiles(sampleFiles.map((f) => ({ ...f, id: nextFileId.current++, error: null })))}
            className="mt-3 rounded-lg bg-slate-900 px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-slate-800"
          >
            샘플 파일로 검사해보기
          </button>
        )}

        {files.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {files.map((f) => (
              <li
                key={f.id}
                className={clsx(
                  "flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]",
                  f.error ? "bg-red-50" : "bg-gray-50"
                )}
              >
                {f.source ? <SourceTag source={f.source} /> : <span className="font-semibold text-red-600">알 수 없는 파일</span>}
                <span className="min-w-0 flex-1 truncate font-medium text-gray-800">{f.name}</span>
                {f.error ? (
                  <span className="w-full text-red-600 sm:w-auto">{f.error}</span>
                ) : (
                  <span className="text-gray-500">
                    {f.rows.length.toLocaleString()}명{f.detail ? ` · ${f.detail}` : ""}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeFile(f.id)}
                  className="rounded px-1.5 text-[12px] font-semibold text-gray-400 hover:bg-white hover:text-gray-700"
                >
                  빼기
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mt-3 text-[12.5px] font-medium text-red-600">{error}</p>}
        {applied && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-[12.5px] font-semibold text-emerald-700">
            ✓ 반영했어요 — 새로 {applied.insert}건 추가, {applied.update}건 업데이트
            {applied.delete > 0 && `, 중복 기록 ${applied.delete}건 삭제`}. 잘못 올렸다면 아래 업로드 기록에서 되돌릴 수 있어요.
          </p>
        )}
      </Card>

      {(plan || checking) && (
        <Card
          title="2. 검사 결과"
          subtitle={checking ? "검사 중…" : "아직 저장되지 않았어요. 내용을 확인하고 아래 반영하기를 눌러주세요."}
        >
          {plan && (
            <div className={clsx("flex flex-col gap-5", checking && "opacity-60")}>
              <Summary counts={plan.counts} />

              {(plan.counts.review > 0 || plan.items.some((i) => i.candidates)) && (
                <ReviewSection
                  plan={plan}
                  positions={positions}
                  decisions={decisions}
                  setDecisions={setDecisions}
                  onSaved={() => {
                    setRefreshKey((k) => k + 1);
                    router.refresh();
                  }}
                  onError={setError}
                />
              )}

              {plan.unknownPaths.length > 0 && (
                <p className="rounded-lg bg-gray-50 px-3 py-2 text-[12.5px] text-gray-600">
                  그리팅 지원경로 중 처음 보는 값(
                  {plan.unknownPaths.map((p) => `${p.path} ${p.count}명`).join(", ")})은 &lsquo;기타&rsquo;로 분류해요.
                </p>
              )}

              <ResultLists plan={plan} />

              <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  disabled={blocked || checking || applying || writable === 0}
                  onClick={handleApply}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {applying ? "반영 중…" : "반영하기"}
                </button>
                <span className="text-[12.5px] text-gray-500">
                  {plan.counts.review > 0
                    ? `위의 확인 필요 ${plan.counts.review}건을 먼저 정리해주세요.`
                    : writable === 0
                      ? "바뀐 내용이 없어서 반영할 게 없어요."
                      : `새로 ${plan.counts.insert}건 추가 · ${plan.counts.update}건 업데이트${
                          plan.counts.delete ? ` · 중복 ${plan.counts.delete}건 삭제` : ""
                        }`}
                </span>
              </div>
            </div>
          )}
        </Card>
      )}

      <History batches={batches} onUndone={() => router.refresh()} onError={setError} />
    </>
  );
}

// ── 플랫폼별 마지막 업로드 ─────────────────────────────────
function Freshness({ batches }) {
  const today = kstToday();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {SOURCES.map((source) => {
        const last = batches.find((b) => !b.undone_at && b.sources?.includes(source));
        const days = last ? daysBetween(last.created_at, today) : null;
        const stale = days == null || days > STALE_DAYS;
        return (
          <div key={source} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <SourceTag source={source} />
            <p className="mt-2 text-[17px] font-bold text-gray-900">
              {last ? (days === 0 ? "오늘" : `${days}일 전`) : "기록 없음"}
            </p>
            <p className={clsx("mt-0.5 text-[12px]", stale ? "font-semibold text-amber-600" : "text-gray-400")}>
              {last
                ? stale
                  ? `${STALE_DAYS}일 넘게 지났어요`
                  : `${fmtDateTime(last.created_at)} 업로드`
                : "아직 안 올렸어요"}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Summary({ counts }) {
  const tiles = [
    { label: "새로 추가", value: counts.insert, tone: "text-emerald-600" },
    { label: "바뀌는 정보", value: counts.update, tone: "text-blue-600" },
    { label: "변화 없음", value: counts.same + counts.merged, tone: "text-gray-900" },
    { label: "확인 필요", value: counts.review, tone: counts.review ? "text-red-600" : "text-gray-900" },
    { label: "건너뜀", value: counts.skip, tone: "text-gray-900" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl bg-gray-50 px-3 py-2.5">
          <p className="text-[12px] font-medium text-gray-500">{t.label}</p>
          <p className={clsx("text-[22px] font-bold leading-tight tabular-nums", t.tone)}>{t.value.toLocaleString()}</p>
        </div>
      ))}
    </div>
  );
}

// ── 확인 필요 ─────────────────────────────────────────────
function ReviewSection({ plan, positions, decisions, setDecisions, onSaved, onError }) {
  // 이미 고른 항목도 계속 보여줘서 선택을 바꿀 수 있게 합니다.
  const duplicates = plan.items.filter((i) => i.candidates);
  const open = plan.counts.review > 0;
  return (
    <div
      className={clsx(
        "flex flex-col gap-4 rounded-xl border p-4",
        open ? "border-red-100 bg-red-50/40" : "border-gray-200 bg-gray-50/60"
      )}
    >
      <div>
        <p className={clsx("text-[13.5px] font-bold", open ? "text-red-700" : "text-gray-800")}>
          {open ? `확인 필요 ${plan.counts.review}건` : "✓ 확인 필요 항목을 모두 정리했어요"}
        </p>
        <p className="mt-0.5 text-[12.5px] text-gray-600">
          포지션 표기와 단계 이름은 한 번 골라두면 기억해서 다음 업로드부터 자동으로 처리돼요.
        </p>
      </div>
      {plan.unknownPositions.length > 0 && (
        <UnknownPositions items={plan.unknownPositions} positions={positions} onSaved={onSaved} onError={onError} />
      )}
      {plan.unknownStages.length > 0 && <UnknownStages items={plan.unknownStages} onSaved={onSaved} onError={onError} />}
      {duplicates.length > 0 && (
        <DuplicateChoices items={duplicates} decisions={decisions} setDecisions={setDecisions} />
      )}
    </div>
  );
}

function UnknownPositions({ items, positions, onSaved, onError }) {
  const options = useMemo(() => groupPositionOptions(positions), [positions]);
  const [busy, setBusy] = useState(null);
  const [creating, setCreating] = useState(null);
  const [form, setForm] = useState({ title: "", department: "", level: "" });

  async function link(text, positionId) {
    setBusy(text);
    try {
      assertWritable();
      await saveAlias(positionId, text);
      onSaved();
    } catch (err) {
      onError(`포지션 연결 실패: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }

  async function create(text) {
    setBusy(text);
    try {
      assertWritable();
      const id = await createPosition(form);
      await saveAlias(id, text);
      setCreating(null);
      onSaved();
    } catch (err) {
      onError(`포지션 등록 실패: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <p className="mb-2 text-[12.5px] font-semibold text-gray-800">처음 보는 포지션 표기 — 어느 포지션인지 골라주세요</p>
      <div className="flex flex-col gap-2">
        {items.map((u) => (
          <div key={`${u.source}|${u.text}`} className="rounded-lg bg-white px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <SourceTag source={u.source} />
              <span className="min-w-0 flex-1 text-[13px] font-medium text-gray-900">{u.text}</span>
              <span className="text-[12px] text-gray-400">{u.count}명</span>
              <select
                className={selectClass}
                value={creating === u.text ? NEW_POSITION : ""}
                disabled={busy === u.text}
                onChange={(e) => {
                  if (e.target.value === NEW_POSITION) {
                    setCreating(u.text);
                    setForm({ title: stripLevelSuffix(u.text.replace(/\[[^\]]*\]/g, "").trim()), department: "", level: guessLevelFromText(u.text) || "" });
                  } else if (e.target.value) {
                    link(u.text, e.target.value);
                  }
                }}
              >
                <option value="">{busy === u.text ? "저장 중…" : "포지션 선택"}</option>
                <option value={NEW_POSITION}>+ 새 포지션으로 등록</option>
                {options.map(([dept, list]) => (
                  <optgroup key={dept} label={dept}>
                    {list.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {creating === u.text && (
              <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-gray-600">포지션명</label>
                  <input
                    className={clsx(selectClass, "w-48")}
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-gray-600">부서</label>
                  <DepartmentSelect
                    className="w-auto"
                    value={form.department}
                    onChange={(department) => setForm((f) => ({ ...f, department }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-gray-600">경력 레벨</label>
                  <select
                    className={selectClass}
                    value={form.level}
                    onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                  >
                    <option value="">선택 안 함</option>
                    {Object.keys(LEVEL_YEAR_RANGE).map((l) => (
                      <option key={l} value={l}>
                        {l} ({LEVEL_YEAR_RANGE[l]})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={busy === u.text}
                  onClick={() => create(u.text)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {busy === u.text ? "등록 중…" : "포지션 등록"}
                </button>
                <button
                  type="button"
                  onClick={() => setCreating(null)}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-gray-500 hover:bg-gray-50"
                >
                  취소
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function UnknownStages({ items, onSaved, onError }) {
  const [busy, setBusy] = useState(null);
  async function save(u, result) {
    setBusy(u.label);
    try {
      assertWritable();
      await saveStageAlias(u.source, u.label, result);
      onSaved();
    } catch (err) {
      onError(`단계 저장 실패: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-semibold text-gray-800">처음 보는 단계 이름 — 어떤 뜻인지 골라주세요</p>
      <div className="flex flex-col gap-2">
        {items.map((u) => (
          <div key={`${u.source}|${u.label}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2.5">
            <SourceTag source={u.source} />
            <span className="min-w-0 flex-1 text-[13px] font-medium text-gray-900">&lsquo;{u.label || "(비어 있음)"}&rsquo;</span>
            <span className="text-[12px] text-gray-400">{u.count}명</span>
            <select
              className={selectClass}
              value=""
              disabled={busy === u.label}
              onChange={(e) => e.target.value && save(u, e.target.value)}
            >
              <option value="">{busy === u.label ? "저장 중…" : "단계 선택"}</option>
              {resultOptionsFor(u.source).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function DuplicateChoices({ items, decisions, setDecisions }) {
  const set = (rowId, patch) =>
    setDecisions((prev) => ({ ...prev, [rowId]: { removeOthers: false, ...prev[rowId], ...patch } }));
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-semibold text-gray-800">
        같은 이름의 기록이 여러 개예요 — 이번 파일의 사람이 어느 기록인지 골라주세요
      </p>
      <div className="flex flex-col gap-2">
        {items.map((item) => {
          const d = decisions[item.rowId] ?? {};
          return (
            <div key={item.rowId} className="rounded-lg bg-white px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <SourceTag source={item.source} />
                <span className="font-semibold text-gray-900">{item.name}</span>
                <span className="text-gray-500">
                  {item.positionText} · {item.appliedAt} 지원
                </span>
              </div>
              <div className="mt-2 flex flex-col gap-1">
                {item.candidates.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 text-[12.5px] text-gray-700">
                    <input type="radio" name={item.rowId} checked={d.pick === c.id} onChange={() => set(item.rowId, { pick: c.id })} />
                    기존 기록 · {c.positionTitle} · {c.appliedAt} 지원 · {c.stage}
                    <span className="text-gray-400">({c.id})</span>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-gray-700">
                  <input type="radio" name={item.rowId} checked={d.pick === "new"} onChange={() => set(item.rowId, { pick: "new" })} />
                  {item.source === SURVEY_SOURCE ? "어느 지원자도 아니에요 — 건너뛰기" : "다른 사람이에요 — 새 지원자로 추가"}
                </label>
              </div>
              {d.pick && d.pick !== "new" && item.source !== SURVEY_SOURCE && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-md bg-amber-50 px-2 py-1.5 text-[12px] text-amber-800">
                  <input type="checkbox" checked={!!d.removeOthers} onChange={(e) => set(item.rowId, { removeOthers: e.target.checked })} />
                  고르지 않은 기록은 같은 사람이 두 번 들어간 중복이니 삭제할게요
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 결과 목록 ─────────────────────────────────────────────
function ResultLists({ plan }) {
  const applicants = plan.items.filter((i) => i.target !== "employee");
  const staff = plan.items.filter((i) => i.target === "employee");
  const inserts = applicants.filter((i) => i.action === "insert");
  const updates = applicants.filter((i) => i.action === "update");
  const staffInserts = staff.filter((i) => i.action === "insert");
  const staffUpdates = staff.filter((i) => i.action === "update");
  const kept = plan.items.filter((i) => i.note?.startsWith("입사로"));
  const skips = plan.items.filter((i) => i.action === "skip");
  return (
    <div className="flex flex-col gap-2">
      {staff.length > 0 && (
        <>
          <ListBlock title="새 입사자" count={staffInserts.length} open={staffInserts.length > 0 && staffInserts.length <= 30}>
            <SimpleTable
              head={["이름", "소속 · 직무", "입사일", "재직상태"]}
              rows={staffInserts.map((i) => [i.name, i.positionTitle, i.appliedAt, i.stage])}
            />
          </ListBlock>
          <ListBlock title="입사자 정보 변경" count={staffUpdates.length} open={staffUpdates.length > 0 && staffUpdates.length <= 30}>
            <SimpleTable
              head={["이름", "소속 · 직무", "바뀌는 내용"]}
              rows={staffUpdates.map((i) => [i.name, i.positionTitle, <Changes key="c" item={i} />])}
            />
          </ListBlock>
        </>
      )}
      <ListBlock title="새 지원자" count={inserts.length} open={inserts.length > 0 && inserts.length <= 30}>
        <SimpleTable
          head={["이름", "출처", "포지션", "지원일", "단계"]}
          rows={inserts.map((i) => [i.name, <SourceTag key="s" source={i.source} />, i.positionTitle, i.appliedAt, i.stage])}
        />
      </ListBlock>
      <ListBlock title="바뀌는 정보" count={updates.length} open={updates.length > 0 && updates.length <= 30}>
        <SimpleTable
          head={["이름", "출처", "포지션", "바뀌는 내용"]}
          rows={updates.map((i) => [
            i.name,
            <SourceTag key="s" source={i.source} />,
            i.positionTitle,
            <Changes key="c" item={i} />,
          ])}
        />
      </ListBlock>
      {plan.deletes.length > 0 && (
        <ListBlock title="중복으로 삭제할 기록" count={plan.deletes.length} open>
          <SimpleTable
            head={["이름", "포지션", "지원일", "기록 ID"]}
            rows={plan.deletes.map((d) => [d.name, d.positionTitle, d.appliedAt, d.id])}
          />
        </ListBlock>
      )}
      {kept.length > 0 && (
        <ListBlock title="입사로 기록돼 있어 그대로 둔 지원자" count={kept.length}>
          <SimpleTable head={["이름", "포지션", "메모"]} rows={kept.map((i) => [i.name, i.positionTitle, i.note])} />
        </ListBlock>
      )}
      {skips.length > 0 && (
        <ListBlock title="건너뛴 행" count={skips.length}>
          <SimpleTable
            head={["이름", "파일 위치", "이유"]}
            rows={skips.map((i) => [
              i.name ?? "—",
              `${i.fileName} · ${i.where}`,
              i.note ? (
                <span key="r">
                  {i.reason}
                  <span className="block text-[11.5px] text-gray-400">{i.note}</span>
                </span>
              ) : (
                i.reason
              ),
            ])}
          />
        </ListBlock>
      )}
    </div>
  );
}

function Changes({ item }) {
  return (
    <div className="flex flex-col gap-0.5">
      {item.changes.map((c) => (
        <span key={c.field}>
          <span className="text-gray-500">{c.label}</span> {c.before} → <b className="text-gray-900">{c.after}</b>
        </span>
      ))}
      {item.note && <span className="text-[11.5px] text-gray-400">{item.note}</span>}
    </div>
  );
}

function ListBlock({ title, count, open, children }) {
  return (
    <details open={open} className="group rounded-xl border border-gray-200">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[13px] font-semibold text-gray-800">
        <span>
          {title} <span className="text-gray-400">{count.toLocaleString()}</span>
        </span>
        <span className="text-[12px] font-medium text-gray-400 group-open:hidden">펼치기</span>
        <span className="hidden text-[12px] font-medium text-gray-400 group-open:inline">접기</span>
      </summary>
      {count > 0 && <div className="border-t border-gray-100 px-4 py-3">{children}</div>}
    </details>
  );
}

function SimpleTable({ head, rows }) {
  return (
    <div className="max-h-[420px] overflow-auto">
      <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
        <thead className="sticky top-0 bg-white">
          <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
            {head.map((h) => (
              <th key={h} className="pb-2 pr-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, LIST_LIMIT).map((r, i) => (
            <tr key={i} className="border-b border-gray-100 align-top last:border-none">
              {r.map((cell, j) => (
                <td key={j} className="py-1.5 pr-3 text-gray-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > LIST_LIMIT && (
        <p className="mt-2 text-[12px] text-gray-400">처음 {LIST_LIMIT}건만 보여드려요 (전체 {rows.length.toLocaleString()}건).</p>
      )}
    </div>
  );
}

// ── 업로드 기록 ───────────────────────────────────────────
function History({ batches, onUndone, onError }) {
  const [busy, setBusy] = useState(null);
  const latestActive = batches.find((b) => !b.undone_at);

  async function undo(b) {
    const c = b.counts ?? {};
    if (
      !window.confirm(
        `${fmtDateTime(b.created_at)} 업로드를 되돌릴까요?\n새로 추가된 ${c.insert ?? 0}건은 지워지고, 업데이트된 ${c.update ?? 0}건${
          c.delete ? `과 삭제된 중복 ${c.delete}건` : ""
        }은 올리기 전 상태로 돌아가요.`
      )
    )
      return;
    setBusy(b.batch_id);
    try {
      assertWritable();
      await undoImport(b.batch_id);
      onUndone();
    } catch (err) {
      onError(`되돌리기 실패: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card title="업로드 기록" subtitle="가장 최근 업로드는 통째로 되돌릴 수 있어요.">
      {batches.length === 0 ? (
        <p className="text-[12.5px] text-gray-400">아직 이 화면에서 올린 기록이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100">
          {batches.map((b) => {
            const c = b.counts ?? {};
            return (
              <li key={b.batch_id} className={clsx("flex flex-wrap items-center gap-2 py-2.5 text-[12.5px]", b.undone_at && "opacity-50")}>
                <span className="w-32 shrink-0 font-semibold text-gray-800">{fmtDateTime(b.created_at)}</span>
                <span className="flex flex-wrap gap-1">
                  {(b.sources ?? []).map((s) => (
                    <SourceTag key={s} source={s} />
                  ))}
                </span>
                <span className="min-w-0 flex-1 text-gray-600">
                  추가 {c.insert ?? 0} · 업데이트 {c.update ?? 0}
                  {c.delete ? ` · 중복 삭제 ${c.delete}` : ""}
                  {b.created_by && <span className="text-gray-400"> · {b.created_by.split("@")[0]}</span>}
                </span>
                {b.undone_at ? (
                  <span className="text-[12px] font-semibold text-gray-500">되돌림</span>
                ) : (
                  b.batch_id === latestActive?.batch_id && (
                    <button
                      type="button"
                      disabled={busy === b.batch_id}
                      onClick={() => undo(b)}
                      className="rounded-lg border border-gray-200 px-2.5 py-1 text-[12px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                    >
                      {busy === b.batch_id ? "되돌리는 중…" : "되돌리기"}
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
