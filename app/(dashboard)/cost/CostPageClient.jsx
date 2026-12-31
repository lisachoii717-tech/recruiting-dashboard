"use client";

import { assertWritable } from "@/lib/demo/mode";
import { now } from "@/lib/demo/mode";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  computeCostMetrics,
  computeSalaryComparison,
  computeCurrentSalaryInsights,
  normalize,
  COST_CATEGORY_NOTE,
  COST_CATEGORY_LABELS,
} from "@/lib/data/compute";
import { LEVEL_YEAR_RANGE, LEVEL_ORDER } from "@/lib/data/constants";
import { groupPositionOptions } from "@/lib/data/positionOptions";
import { fmtWon, fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Note } from "@/components/ui/Note";
import { Modal } from "@/components/ui/Modal";
import { HBarList } from "@/components/charts/HBarList";
import { DonutChart, DONUT_COLORS } from "@/components/charts/DonutChart";
import { SalaryHistogram } from "@/components/charts/SalaryHistogram";
import { SalaryCeilingChart } from "@/components/charts/SalaryCeilingChart";
import { SalaryHighlights } from "@/components/charts/SalaryHighlights";
import { createCost, deleteCost, createRecurringCost, stopRecurringCost, deleteRecurringCost } from "./actions";

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";

function positionLabel(p) {
  if (!p) return null;
  return p.level ? `${p.title} · ${p.level}` : p.title;
}

function fmtManwon(n, raw) {
  if (n != null) return `${n.toLocaleString("ko-KR")}만원`;
  return raw || "—";
}

const emptyCostForm = {
  category: COST_CATEGORY_LABELS[0],
  description: "",
  positionId: "",
  amountKrw: "",
  costDate: "",
  recurring: false,
  isRefund: false,
  hiredName: "",
  dayOfMonth: "",
  startMonth: "",
};

export function CostPageClient({ raw }) {
  const router = useRouter();
  const [salaryPositionTitle, setSalaryPositionTitle] = useState("all");
  const [salaryLevel, setSalaryLevel] = useState("all");
  const m = useMemo(() => computeCostMetrics(raw), [raw]);
  // 채널별 지출 막대 색을 왼쪽 도넛(비용 항목별)과 같은 색으로 맞춥니다 — 도넛과 같은 순서로 색을 매겨야 일치합니다.
  const categoryColor = useMemo(
    () =>
      Object.fromEntries(
        m.byCategory.filter((c) => c.amount > 0).map((c, i) => [c.label, DONUT_COLORS[i % DONUT_COLORS.length]])
      ),
    [m]
  );
  const salaryRows = useMemo(
    () => computeSalaryComparison(raw, { positionTitle: salaryPositionTitle, level: salaryLevel }),
    [raw, salaryPositionTitle, salaryLevel]
  );
  const salaryInsights = useMemo(() => computeCurrentSalaryInsights(raw), [raw]);
  const { positions, positionById, costs } = useMemo(() => normalize(raw), [raw]);
  // 같은 이름의 포지션이 채용 시기별로 다른 position_id를 갖는 경우가 많아서,
  // 필터 드롭다운은 id가 아니라 제목 기준으로 중복 제거하고, 부서별로 묶어서 보여줍니다.
  const positionTitlesByDept = useMemo(() => {
    const map = new Map();
    positions.forEach((p) => {
      const dept = p.department || "부서 미지정";
      if (!map.has(dept)) map.set(dept, new Set());
      map.get(dept).add(p.title);
    });
    return [...map.entries()]
      .map(([dept, titles]) => [dept, [...titles].sort()])
      .sort((a, b) => a[0].localeCompare(b[0]));
  }, [positions]);
  // 비용 입력 폼은 특정 포지션과 연결해야 해서(어떤 포지션에 얼마가 들어갔는지), 위와
  // 달리 position_id를 그대로 들고 있는 부서별 드롭다운이 필요합니다.
  const positionOptionsByDept = useMemo(() => groupPositionOptions(positions), [positions]);
  // 비용 항목별로 실제 어떤 플랫폼/거래처명이 쓰였는지 자동완성 후보로 씁니다
  // (예: 플랫폼 수수료 → 원티드/리멤버/그룹바이 등).
  const vendorSuggestions = useMemo(
    () => [...new Set(costs.map((c) => c.description?.trim()).filter(Boolean))].sort(),
    [costs]
  );
  // 채용자 이름 자동완성 — 임직원 명단에서 최근 입사한 사람부터 보여줍니다.
  const hireNameSuggestions = useMemo(
    () =>
      [...(raw.employees ?? [])]
        .filter((e) => e.name)
        .sort((a, b) => (b.hire_date ?? "").localeCompare(a.hire_date ?? ""))
        .map((e) => ({ name: e.name, detail: [e.role_title, e.hire_date?.slice(0, 7).replace("-", ".") + " 입사"].filter(Boolean).join(" · ") })),
    [raw.employees]
  );
  const currentYearCosts = useMemo(() => {
    const year = String(now().getFullYear());
    return costs
      .filter((c) => c.incurredMonth?.startsWith(year))
      .sort((a, b) => (b.costDate ?? "").localeCompare(a.costDate ?? ""));
  }, [costs]);

  // 별도로 비용을 관리하는 시트가 없어서, 여기서 입력한 전체 기간 비용을 그대로
  // 엑셀로 뽑아 나중에 시트로 옮기거나 회계 쪽에 공유할 수 있게 합니다. xlsx는
  // 꽤 무거운 라이브러리라 페이지 최초 로드 때는 안 불러오고 내보내기 클릭 시에만 불러옵니다.
  async function handleExportCosts() {
    const XLSX = await import("xlsx");
    const rows = [...costs]
      .sort((a, b) => (a.costDate ?? "").localeCompare(b.costDate ?? ""))
      .map((c) => ({
        발생일: c.costDate ?? "",
        비용항목: c.category,
        "플랫폼/거래처": c.description ?? "",
        연결포지션: c.positionId ? positionLabel(positionById[c.positionId]) ?? c.positionId : "",
        채용자: c.hiredName ?? "",
        "금액(원)": c.amountKrw,
        구분: c.recurringCostId ? "매달 반복" : "일회성",
      }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "채용비용");
    XLSX.writeFile(wb, `채용비용_${now().toISOString().slice(0, 10)}.xlsx`);
  }

  const [showAddCost, setShowAddCost] = useState(false);
  const [costForm, setCostForm] = useState(emptyCostForm);
  const [costCategoryMode, setCostCategoryMode] = useState("select");
  const [costBusy, setCostBusy] = useState(false);
  const [costError, setCostError] = useState(null);
  const [deletingCostId, setDeletingCostId] = useState(null);

  function openAddCost() {
    const today = now().toISOString().slice(0, 10);
    setCostForm({ ...emptyCostForm, costDate: today, startMonth: today.slice(0, 7), dayOfMonth: String(Number(today.slice(8, 10))) });
    setCostCategoryMode("select");
    setCostError(null);
    setShowAddCost(true);
  }

  async function handleCreateCost() {
    setCostBusy(true);
    setCostError(null);
    try {
      assertWritable();
      const common = {
        category: costForm.category,
        description: costForm.description,
        positionId: costForm.positionId || null,
        amountKrw: costForm.amountKrw,
      };
      if (costForm.recurring) {
        await createRecurringCost({ ...common, dayOfMonth: costForm.dayOfMonth, startMonth: costForm.startMonth });
      } else {
        await createCost({
          ...common,
          costDate: costForm.costDate,
          isRefund: costForm.isRefund,
          hiredName: costForm.hiredName,
        });
      }
      setShowAddCost(false);
      router.refresh();
    } catch (err) {
      setCostError(err.message);
    } finally {
      setCostBusy(false);
    }
  }

  async function handleDeleteCost(costId) {
    setDeletingCostId(costId);
    try {
      assertWritable();
      await deleteCost(costId);
      router.refresh();
    } catch (err) {
      setCostError(err.message);
    } finally {
      setDeletingCostId(null);
    }
  }

  const recurringRules = raw.recurringCosts ?? [];
  const thisMonthStart = `${now().toISOString().slice(0, 7)}-01`;
  const [recurringBusyId, setRecurringBusyId] = useState(null);

  async function handleRecurringAction(rule, action) {
    const label = [rule.cost_type, rule.description].filter(Boolean).join(" · ");
    const message =
      action === "stop"
        ? `"${label}" 반복을 멈출까요? 이번 달까지는 비용으로 남고, 다음 달부터 더 이상 잡히지 않아요.`
        : `"${label}"을(를) 삭제할까요? 지난 달들까지 포함해 이 반복 비용이 전부 사라져요.`;
    if (!window.confirm(message)) return;
    setRecurringBusyId(rule.recurring_cost_id);
    setCostError(null);
    try {
      assertWritable();
      if (action === "stop") await stopRecurringCost(rule.recurring_cost_id);
      else await deleteRecurringCost(rule.recurring_cost_id);
      router.refresh();
    } catch (err) {
      setCostError(err.message);
    } finally {
      setRecurringBusyId(null);
    }
  }

  return (
    <>
      <PageHeader title="채용 비용" subtitle="이번 연도 기준, 채널·포지션별로 얼마를 썼고 채용 1인당 비용은 얼마인지" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard primary label="이번 연도 누적 채용비용" value={fmtWon(m.totalSpend)} caption="플랫폼 수수료 + 헤드헌팅 수수료 + 리퍼럴 + 그리팅 구독료 등" />
        <KpiCard
          label="평균 Cost-per-hire"
          value={m.avgCph != null ? fmtWon(m.avgCph) : "—"}
          caption={`계산식: 이번 연도 비용 합계 ÷ 이번 연도 채용 ${m.totalHires}명 (임직원 마스터 기준)`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title="비용 항목별 집행액"
          subtitle="이번 연도 누적"
          className="flex h-full flex-col"
          right={
            <button
              type="button"
              onClick={openAddCost}
              className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800"
            >
              + 비용 추가
            </button>
          }
        >
          {m.totalSpend === 0 ? (
            <EmptyState title="조건에 맞는 비용 데이터가 없습니다" />
          ) : (
            <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
              <DonutChart
                fluid
                totalLabel={fmtWon(m.totalSpend)}
                items={m.byCategory
                  .filter((c) => c.amount > 0)
                  .map((c) => ({
                    label: COST_CATEGORY_NOTE[c.label] ? `${c.label} ${COST_CATEGORY_NOTE[c.label]}` : c.label,
                    value: c.amount,
                    valueLabel: fmtWon(c.amount),
                  }))}
              />
              <div className="flex min-w-[180px] flex-1 flex-col justify-center gap-2.5">
                {m.byCategory
                  .filter((c) => c.amount > 0)
                  .map((c, i) => {
                    const label = COST_CATEGORY_NOTE[c.label] ? `${c.label} ${COST_CATEGORY_NOTE[c.label]}` : c.label;
                    const pct = Math.round((c.amount / m.totalSpend) * 100);
                    return (
                      <div key={c.label} className="flex items-center justify-between gap-3 text-[12.5px]">
                        <span className="flex items-center gap-2 text-gray-700">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                          />
                          {label}
                        </span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">
                          {fmtWon(c.amount)} <span className="font-medium text-gray-400">({pct}%)</span>
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </Card>

        <Card
          title="채널별 지출 내역·CPH"
          subtitle={`이번 연도 누적 ${fmtWon(m.totalSpend)} · 채용 인원은 임직원 마스터 기준 이번 연도 입사자`}
          className="flex h-full flex-col"
        >
          {m.byChannel.length === 0 && m.unattributed === 0 ? (
            <EmptyState title="조건에 맞는 지출 내역이 없습니다" />
          ) : (
            <div className="flex flex-1 flex-col justify-center">
              <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-gray-500">
                {[...new Set(m.byChannel.map((c) => c.category).filter(Boolean))].map((cat) => (
                  <span key={cat} className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor[cat] ?? "#94a3b8" }} />
                    {cat}
                  </span>
                ))}
              </div>
              <HBarList
                barClassName="bg-orange-500"
                items={[
                  ...m.byChannel.map((c) => ({
                    label: c.channel,
                    value: c.spend,
                    color: categoryColor[c.category],
                    valueLabel: c.cph != null ? `${fmtWon(c.spend)} · CPH ${fmtWon(c.cph)} (${c.hires}명)` : `${fmtWon(c.spend)} · CPH 계산불가`,
                  })),
                  ...(m.unattributed > 0
                    ? [{ label: "기타(채널 미지정)", value: m.unattributed, valueLabel: fmtWon(m.unattributed), className: "bg-gray-300" }]
                    : []),
                ]}
              />
              {(m.cheapestChannel || m.priciestChannel) && (
                <Note>
                  {m.cheapestChannel && (
                    <>
                      가장 CPH가 낮은(효율적인) 채널은 <b>{m.cheapestChannel.channel}</b>({fmtWon(m.cheapestChannel.cph)}
                      )예요.
                    </>
                  )}
                  {m.cheapestChannel && m.priciestChannel && m.cheapestChannel.channelId !== m.priciestChannel.channelId && (
                    <>
                      {" "}
                      가장 높은 채널은 <b>{m.priciestChannel.channel}</b>({fmtWon(m.priciestChannel.cph)})입니다.
                    </>
                  )}
                </Note>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="비용 상세"
        subtitle={`이번 연도 · 항목·플랫폼·연결 포지션별 비용 ${currentYearCosts.length}건${
          currentYearCosts.some((c) => c.recurringCostId) ? " (매달 반복 비용이 자동으로 잡힌 달 포함)" : ""
        }`}
        right={
          <button
            type="button"
            onClick={handleExportCosts}
            disabled={costs.length === 0}
            className="shrink-0 rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            엑셀로 내보내기 (전체 기간)
          </button>
        }
      >
        {recurringRules.length > 0 && (
          <div className="mb-4 rounded-xl border border-gray-100 bg-slate-50 px-4 py-3">
            <p className="mb-2 text-[12px] font-semibold text-gray-500">매달 반복 비용</p>
            <div className="flex flex-col divide-y divide-gray-200/70">
              {recurringRules.map((rule) => {
                const stopped = rule.end_month && rule.end_month < thisMonthStart;
                const endingThisMonth = rule.end_month && rule.end_month === thisMonthStart;
                const busy = recurringBusyId === rule.recurring_cost_id;
                return (
                  <div key={rule.recurring_cost_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]">
                    <span className="text-gray-700">
                      <b className="text-gray-900">{[rule.cost_type, rule.description].filter(Boolean).join(" · ")}</b>
                      {" · "}매달 {rule.day_of_month}일 {fmtWon(rule.amount_krw)}
                      <span className="text-gray-400">
                        {" · "}
                        {rule.start_month.slice(0, 7).replace("-", ".")}부터
                        {rule.end_month ? ` ${rule.end_month.slice(0, 7).replace("-", ".")}까지` : " 계속"}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {stopped || endingThisMonth ? (
                        <span className="text-[11.5px] font-medium text-gray-400">반복 중지됨</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRecurringAction(rule, "stop")}
                          className="text-[11.5px] font-medium text-gray-500 hover:text-gray-900 disabled:opacity-50"
                        >
                          반복 중지
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRecurringAction(rule, "delete")}
                        className="text-[11.5px] font-medium text-gray-400 hover:text-red-600 disabled:opacity-50"
                      >
                        삭제
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {currentYearCosts.length === 0 ? (
          <EmptyState title="등록된 비용이 없습니다" detail="위 '+ 비용 추가' 버튼으로 등록해보세요." />
        ) : (
          <details className="group">
            <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 rounded-lg px-1 py-1 text-[12.5px] font-semibold text-gray-500 hover:text-gray-900 [&::-webkit-details-marker]:hidden">
              <span className="text-[10px] transition-transform group-open:rotate-90">▸</span>
              <span className="group-open:hidden">상세 내역 펼치기</span>
              <span className="hidden group-open:inline">상세 내역 접기</span>
              <span className="font-normal text-gray-400">· {currentYearCosts.length}건</span>
            </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                  <th className="pb-2 pr-3">발생일</th>
                  <th className="pb-2 pr-3">비용 항목</th>
                  <th className="pb-2 pr-3">플랫폼/거래처</th>
                  <th className="pb-2 pr-3">연결 포지션</th>
                  <th className="pb-2 pr-3">채용자</th>
                  <th className="pb-2 pr-3 text-right">금액</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {currentYearCosts.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100 last:border-none">
                    <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-gray-600">{fmtDate(c.costDate)}</td>
                    <td className="py-2.5 pr-3 font-medium text-gray-900">
                      {c.category}
                      {c.recurringCostId && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-600">매달</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-gray-500">{c.description || "—"}</td>
                    <td className="py-2.5 pr-3 text-gray-500">{c.positionId ? positionLabel(positionById[c.positionId]) ?? c.positionId : "—"}</td>
                    <td className="py-2.5 pr-3 text-gray-700">{c.hiredName || "—"}</td>
                    <td
                      className={clsx(
                        "py-2.5 pr-3 text-right tabular-nums font-semibold",
                        c.amountKrw < 0 ? "text-red-600" : "text-gray-900"
                      )}
                    >
                      {c.amountKrw < 0 && (
                        <span className="mr-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-red-600">환불</span>
                      )}
                      {fmtWon(c.amountKrw)}
                    </td>
                    <td className="py-2.5 text-right">
                      {c.recurringCostId ? (
                        <span className="text-[11px] text-gray-300" title="매달 반복 비용은 위 '매달 반복 비용'에서 중지하거나 삭제하세요">
                          자동
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={deletingCostId === c.id}
                          onClick={() => handleDeleteCost(c.id)}
                          className="text-[11.5px] font-medium text-gray-400 hover:text-red-600 disabled:opacity-50"
                        >
                          {deletingCostId === c.id ? "삭제 중…" : "삭제"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </details>
        )}
        {costError && <p className="mt-2 text-[12.5px] text-red-500">{costError}</p>}
      </Card>

      <Card title="현재연봉 분석" subtitle="기대연봉은 입력된 표본이 너무 적어(현재연봉 대비 10분의 1 이하) 현재연봉만으로 분석합니다">
        {!salaryInsights.overall ? (
          <EmptyState title="현재연봉 데이터가 있는 지원자가 없습니다" />
        ) : (
          <>
            <SalaryHighlights insights={salaryInsights} />

            {salaryInsights.byPosition.length > 0 && (
              <div className="mt-5">
                <SalaryCeilingChart byPosition={salaryInsights.byPosition} />
              </div>
            )}

            {salaryInsights.byPosition.length > 0 && (
              <details className="group mt-4">
                <summary className="cursor-pointer select-none text-[12.5px] font-semibold text-gray-500 hover:text-gray-900">
                  숫자로 보기
                </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                      <th className="pb-2 pr-3">포지션</th>
                      <th className="pb-2 pr-3 text-right">전체 평균</th>
                      {LEVEL_ORDER.map((level) => (
                        <th key={level} className="pb-2 pr-3 text-right">
                          {level}
                        </th>
                      ))}
                      <th className="pb-2 text-right">표본</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryInsights.byPosition.map((p) => {
                      const byLevelMap = Object.fromEntries(p.byLevel.map((l) => [l.label, l]));
                      return (
                        <tr key={p.label} className="border-b border-gray-100 last:border-none">
                          <td className="py-2.5 pr-3 font-medium text-gray-900">{p.label}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums font-semibold text-gray-900">
                            {p.avg.toLocaleString("ko-KR")}만원
                          </td>
                          {LEVEL_ORDER.map((level) => {
                            const l = byLevelMap[level];
                            const overCeiling = l?.overCeiling ?? null;
                            const title =
                              l && l.ceiling != null
                                ? `마지노선 ${l.ceiling.toLocaleString("ko-KR")}만원 · ${overCeiling > 0 ? "+" : ""}${overCeiling.toLocaleString("ko-KR")}만원`
                                : undefined;
                            return (
                              <td
                                key={level}
                                title={title}
                                className={`py-2.5 pr-3 text-right tabular-nums ${overCeiling != null && overCeiling > 0 ? "font-semibold text-red-600" : "text-gray-600"}`}
                              >
                                {l ? (
                                  <>
                                    {l.avg.toLocaleString("ko-KR")}만원
                                    <span className="ml-1 text-gray-400">({l.sampleSize}명)</span>
                                  </>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2.5 text-right tabular-nums text-gray-400">{p.sampleSize}명</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </details>
            )}
            <Note>
              표본이 2명 미만인 포지션은 전체 평균이 의미가 없어 제외했습니다. 연차별 막대는 표본이 적어도(1명이어도)
              참고용으로 같이 보여드려요. "연차"는 실데이터의 "경력직(3년 이상)"을 "미들"에 합쳐서 주니어/미들/시니어
              3단계로 보고, "경력무관" 채용 건은 연차 비교에서는 빼되 포지션 전체 평균에는 계속 포함됩니다. 검은 세로선은
              피플팀이 준 연봉 마지노선이고, 막대에 마우스를 올리면 범위와 초과분이 보여요.
              {salaryInsights.excludedCount > 0 &&
                ` 현재연봉이 ${salaryInsights.plausibleRange[0].toLocaleString("ko-KR")}만원 미만이거나 ${(
                  salaryInsights.plausibleRange[1] / 10000
                ).toLocaleString("ko-KR")}억 원을 넘는 값 ${salaryInsights.excludedCount}건은 입력 오류로 보고 계산에서 뺐어요.`}
            </Note>
          </>
        )}
      </Card>

      <Card
        title="현재 연봉 vs. 기대 연봉"
        subtitle="지원자 단위 비교"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select className={selectClass} value={salaryPositionTitle} onChange={(e) => setSalaryPositionTitle(e.target.value)}>
              <option value="all">전체 포지션</option>
              {positionTitlesByDept.map(([dept, titles]) => (
                <optgroup key={dept} label={dept}>
                  {titles.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select className={selectClass} value={salaryLevel} onChange={(e) => setSalaryLevel(e.target.value)}>
              <option value="all">전체 경력</option>
              {LEVEL_ORDER.map((l) => (
                <option key={l} value={l}>
                  {l} ({LEVEL_YEAR_RANGE[l] ?? "—"})
                </option>
              ))}
            </select>
          </div>
        }
      >
        {salaryRows.length === 0 ? (
          <EmptyState title="조건에 맞는 연봉 데이터가 없습니다" detail="조건을 조정해보세요." />
        ) : (
          <>
            <SalaryHistogram rows={salaryRows} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                    <th className="pb-2 pr-3">포지션</th>
                    <th className="pb-2 pr-3">요구 경력</th>
                    <th className="pb-2 pr-3">실제 경력</th>
                    <th className="pb-2 pr-3">부서</th>
                    <th className="pb-2 pr-3 text-right">현재 연봉</th>
                    <th className="pb-2 pr-3 text-right">기대연봉</th>
                    <th className="pb-2 text-right">차이</th>
                  </tr>
                </thead>
                <tbody>
                  {salaryRows.map((r) => (
                    <tr key={r.applicantId} className="border-b border-gray-100 last:border-none">
                      <td className="py-2.5 pr-3 font-medium text-gray-900">{r.position}</td>
                      <td className="py-2.5 pr-3 text-gray-500">{r.requiredLevel}</td>
                      <td className="py-2.5 pr-3 text-gray-400">{r.actualLevel}</td>
                      <td className="py-2.5 pr-3 text-gray-500">{r.department}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{fmtManwon(r.currentSalary, r.currentSalaryRaw)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{fmtManwon(r.desiredSalary, r.desiredSalaryRaw)}</td>
                      <td className="py-2.5 text-right tabular-nums font-semibold">
                        {r.diff != null ? `${r.diff > 0 ? "+" : ""}${r.diff.toLocaleString("ko-KR")}만원` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Note>
              "실제 경력"(지원자 경력 연차)은 현재 실 데이터 스키마에 해당 컬럼이 없어 비어있습니다. 필요하시면
              지원자 등록 시 이 값을 받는 컬럼을 추가하겠습니다.
            </Note>
          </>
        )}
      </Card>

      {showAddCost && (
        <Modal title="비용 추가" onClose={() => setShowAddCost(false)}>
          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">비용 항목 *</label>
              {costCategoryMode === "select" ? (
                <select
                  className={clsx(selectClass, "w-full")}
                  value={costForm.category}
                  onChange={(e) => {
                    if (e.target.value === "__new_category__") {
                      setCostCategoryMode("text");
                      setCostForm((f) => ({ ...f, category: "" }));
                    } else {
                      setCostForm((f) => ({ ...f, category: e.target.value }));
                    }
                  }}
                >
                  {COST_CATEGORY_LABELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__new_category__">+ 새 항목 입력</option>
                </select>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    className={clsx(selectClass, "w-full")}
                    placeholder="새 비용 항목명"
                    value={costForm.category}
                    onChange={(e) => setCostForm((f) => ({ ...f, category: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCostCategoryMode("select");
                      setCostForm((f) => ({ ...f, category: COST_CATEGORY_LABELS[0] }));
                    }}
                    className="shrink-0 text-[11px] font-medium text-gray-400 hover:text-gray-600"
                  >
                    목록에서 선택
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">플랫폼/거래처명(선택)</label>
              <input
                list="cost-vendor-suggestions"
                className={clsx(selectClass, "w-full")}
                value={costForm.description}
                onChange={(e) => setCostForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="예: 원티드, 리멤버, 그룹바이, 헤드헌팅사명 등"
              />
              <datalist id="cost-vendor-suggestions">
                {vendorSuggestions.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">연결 포지션(선택)</label>
              <select
                className={clsx(selectClass, "w-full")}
                value={costForm.positionId}
                onChange={(e) => setCostForm((f) => ({ ...f, positionId: e.target.value }))}
              >
                <option value="">선택 안 함</option>
                {positionOptionsByDept.map(([dept, opts]) => (
                  <optgroup key={dept} label={dept}>
                    {opts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {!costForm.recurring && (
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">채용한 사람(선택)</label>
                <input
                  list="cost-hire-name-suggestions"
                  className={clsx(selectClass, "w-full")}
                  value={costForm.hiredName}
                  onChange={(e) => setCostForm((f) => ({ ...f, hiredName: e.target.value }))}
                  placeholder="예: 강한나 (이름을 치면 임직원 명단에서 찾아줘요)"
                />
                <datalist id="cost-hire-name-suggestions">
                  {hireNameSuggestions.map((h) => (
                    <option key={`${h.name}-${h.detail}`} value={h.name}>
                      {h.detail}
                    </option>
                  ))}
                </datalist>
              </div>
            )}
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                checked={costForm.recurring}
                onChange={(e) => setCostForm((f) => ({ ...f, recurring: e.target.checked }))}
              />
              <span className="text-[12.5px] leading-snug text-gray-700">
                <b className="text-gray-900">매달 반복되는 고정 비용</b>
                <span className="block text-[11.5px] text-gray-500">
                  예: 그리팅 구독료. 한 번만 등록하면 시작 월부터 매달 결제일에 자동으로 비용에 잡혀요.
                </span>
              </span>
            </label>
            {costForm.recurring ? (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-600">매달 금액(원) *</label>
                  <input
                    type="number"
                    min="0"
                    className={clsx(selectClass, "w-full")}
                    value={costForm.amountKrw}
                    onChange={(e) => setCostForm((f) => ({ ...f, amountKrw: e.target.value }))}
                    placeholder="예: 200000"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-600">매달 결제일 *</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      max="31"
                      className={clsx(selectClass, "w-full")}
                      value={costForm.dayOfMonth}
                      onChange={(e) => setCostForm((f) => ({ ...f, dayOfMonth: e.target.value }))}
                    />
                    <span className="shrink-0 text-[12.5px] text-gray-500">일</span>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-600">시작 월 *</label>
                  <input
                    type="month"
                    className={clsx(selectClass, "w-full")}
                    value={costForm.startMonth}
                    onChange={(e) => setCostForm((f) => ({ ...f, startMonth: e.target.value }))}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[12px] font-semibold text-gray-600">
                      {costForm.isRefund ? "환불받은 금액(원) *" : "금액(원) *"}
                    </label>
                    <label className="flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-gray-500">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-gray-300 text-red-600 focus:ring-red-500"
                        checked={costForm.isRefund}
                        onChange={(e) => setCostForm((f) => ({ ...f, isRefund: e.target.checked }))}
                      />
                      환불(차감)
                    </label>
                  </div>
                  <div className="relative">
                    {costForm.isRefund && (
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] font-bold text-red-600">−</span>
                    )}
                    <input
                      type="number"
                      min="0"
                      className={clsx(selectClass, "w-full", costForm.isRefund && "pl-6 text-red-600")}
                      value={costForm.amountKrw}
                      onChange={(e) => setCostForm((f) => ({ ...f, amountKrw: e.target.value }))}
                      placeholder="예: 500000"
                    />
                  </div>
                  {costForm.isRefund && (
                    <p className="mt-1 text-[11px] text-red-600">이 금액만큼 비용 합계에서 빠져요</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-600">발생일 *</label>
                  <input
                    type="date"
                    className={clsx(selectClass, "w-full")}
                    value={costForm.costDate}
                    onChange={(e) => setCostForm((f) => ({ ...f, costDate: e.target.value }))}
                  />
                </div>
              </div>
            )}
            {costError && <p className="text-[12.5px] text-red-500">{costError}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCost(false)}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-500 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={
                  costBusy ||
                  !costForm.category.trim() ||
                  !costForm.amountKrw ||
                  (costForm.recurring ? !costForm.dayOfMonth || !costForm.startMonth : !costForm.costDate)
                }
                onClick={handleCreateCost}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {costBusy ? "등록 중…" : "등록"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
