"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  computeHomeMetrics,
  computeCostMetrics,
  computeSpeedMetrics,
  computePlatformTenureStats,
  computeCurrentSalaryInsights,
  computeOpenPositionPipelines,
  computeMonthlyFlow,
  computeMonthlySpend,
} from "@/lib/data/compute";
import { PositionPipeline } from "@/components/home/PositionPipeline";
import { MonthlyFlowChart } from "@/components/home/MonthlyFlowChart";
import { CostSummaryCard } from "@/components/home/CostSummaryCard";
import { fmtWon, fmtPct, fmtDateTimeKst } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { NoticeForm } from "@/components/home/NoticeForm";

const ALL_FILTERS = { period: "all", department: "all", positionId: "all", channelId: "all" };
const SEVERITY_DOT = { critical: "bg-red-500", warning: "bg-amber-500", info: "bg-blue-400" };
const MEMO_STORAGE_KEY = "recruiting-dashboard.home-memos";

// 가끔 점검하는 지표(비용·근속·처우·리소스)는 이 기준을 넘을 때만 "점검 신호"로 띄웁니다.
const EXIT_RATE_ALERT = 50; // 퇴사율(%) 이상
const EXIT_RATE_MIN_SAMPLE = 3; // 입사자가 이 수 미만인 플랫폼은 우연일 수 있어 제외
const CPH_ALERT_MULTIPLE = 2; // 평균 CPH의 몇 배 이상
const LEADER_SHARE_ALERT = 0.5; // 면접관 투입시간 중 리더 비중

function seedMemos(issues) {
  return issues.map((issue) => ({
    id: issue.id,
    severity: issue.severity,
    text: issue.detail ? `${issue.title} — ${issue.detail}` : issue.title,
  }));
}

function hours(h) {
  return `${Math.round(h * 10) / 10}시간`;
}

function AlertRow({ href, tone, title, detail }) {
  return (
    <Link href={href} className="group flex items-start gap-2.5 rounded-lg px-2 py-2.5 transition hover:bg-gray-50">
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
          tone === "critical" ? "bg-red-500" : "bg-amber-500"
        }`}
        aria-label={tone === "critical" ? "위험" : "주의"}
      >
        !
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-gray-900">{title}</span>
        <span className="block text-[12px] text-gray-500">{detail}</span>
      </span>
      <span className="shrink-0 text-[12px] text-gray-300 group-hover:text-gray-500">→</span>
    </Link>
  );
}

export function HomePageClient({ raw, upcomingInterviews, upcomingWindowDays, interviewLoad }) {
  const home = useMemo(() => computeHomeMetrics(raw), [raw]);
  const cost = useMemo(() => computeCostMetrics(raw), [raw]);
  const speed = useMemo(() => computeSpeedMetrics(raw, ALL_FILTERS), [raw]);
  const tenure = useMemo(() => computePlatformTenureStats(raw), [raw]);
  const salary = useMemo(() => computeCurrentSalaryInsights(raw), [raw]);
  const pipeline = useMemo(() => computeOpenPositionPipelines(raw), [raw]);
  const flow = useMemo(() => computeMonthlyFlow(raw), [raw]);
  const monthlySpend = useMemo(() => computeMonthlySpend(raw), [raw]);

  // ── 채용 이슈 메모 (관리자가 자유롭게 추가·수정·삭제) ────────
  const [memos, setMemos] = useState(() => seedMemos(home.issues));
  const [hydrated, setHydrated] = useState(false);
  const [editingMemo, setEditingMemo] = useState(null); // null=닫힘, {}=신규, 기존 memo=수정
  const [seq, setSeq] = useState(1);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MEMO_STORAGE_KEY) || "null");
      if (Array.isArray(saved)) setMemos(saved);
    } catch {
      // 저장된 값이 없거나 읽을 수 없으면 자동 감지된 이슈를 그대로 사용
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(MEMO_STORAGE_KEY, JSON.stringify(memos));
    } catch {
      // 프라이빗 모드 등으로 저장이 안 돼도 화면 동작에는 지장 없음
    }
  }, [hydrated, memos]);

  function saveMemo(data) {
    if (editingMemo?.id) {
      setMemos((prev) => prev.map((mm) => (mm.id === editingMemo.id ? { ...mm, ...data } : mm)));
    } else {
      setMemos((prev) => [...prev, { id: `memo-${Date.now()}-${seq}`, ...data }]);
      setSeq((s) => s + 1);
    }
    setEditingMemo(null);
  }
  function deleteMemo(id) {
    setMemos((prev) => prev.filter((mm) => mm.id !== id));
    setEditingMemo(null);
  }

  // ── 자주 보는 숫자 4개 ────────────────────────────────────
  const openPositionsInsight =
    home.urgentOpenCount > 0
      ? { text: `긴급 표시된 포지션 ${home.urgentOpenCount}건부터 점검하세요`, tone: "bad" }
      : home.staleOpenCount > 0
        ? { text: `60일 넘게 열린 포지션 ${home.staleOpenCount}건부터 점검하세요`, tone: "warning" }
        : { text: "장기 정체 포지션 없음", tone: "good" };

  const ttfDiff = speed.avgTtf != null ? Math.round((speed.avgTtf - speed.targetTtf) * 10) / 10 : null;
  const ttfInsight =
    ttfDiff == null
      ? null
      : ttfDiff > 0
        ? { text: `목표보다 ${ttfDiff}일 느려요 — 원인 점검 필요`, tone: "warning" }
        : { text: "목표 안이라 양호해요", tone: "good" };

  const bottleneck = home.bottleneckIdx != null ? home.funnel[home.bottleneckIdx] : null;
  const latestHireNames = home.recentHires.slice(0, 3).map((h) => h.name).join(" · ");

  // ── 점검 신호 (기준을 넘을 때만) ──────────────────────────
  const alerts = [];
  if (salary.ceilingOverages.length > 0) {
    const top = salary.ceilingOverages[0];
    alerts.push({
      key: "salary",
      href: "/cost",
      tone: "critical",
      title: `연봉 마지노선을 넘은 곳 ${salary.ceilingOverages.length}곳`,
      detail: `${top.position} ${top.label} +${top.overCeiling.toLocaleString("ko-KR")}만원${
        salary.ceilingOverages.length > 1 ? ` 외 ${salary.ceilingOverages.length - 1}곳` : ""
      } · 처우 기준 검토`,
    });
  }
  const highExit = tenure
    .filter((p) => p.count >= EXIT_RATE_MIN_SAMPLE && p.exitRate >= EXIT_RATE_ALERT)
    .sort((a, b) => b.exitRate - a.exitRate);
  if (highExit.length > 0) {
    const top = highExit[0];
    alerts.push({
      key: "exit",
      href: "/stats",
      tone: "warning",
      title: `${top.platform} 입사자 퇴사율 ${top.exitRate}%`,
      detail: `${top.count}명 중 ${top.exited}명 퇴사${highExit.length > 1 ? ` · 그 외 ${highExit.length - 1}개 플랫폼도 50% 이상` : ""}`,
    });
  }
  const pricey = cost.avgCph
    ? cost.byChannel.filter((c) => c.cph != null && c.cph >= cost.avgCph * CPH_ALERT_MULTIPLE).sort((a, b) => b.cph - a.cph)
    : [];
  if (pricey.length > 0) {
    const top = pricey[0];
    alerts.push({
      key: "cph",
      href: "/cost",
      tone: "warning",
      title: `${top.channel} 채용 1명당 ${fmtWon(top.cph)}`,
      detail: `올해 평균(${fmtWon(cost.avgCph)})의 ${Math.round((top.cph / cost.avgCph) * 10) / 10}배${
        pricey.length > 1 ? ` · ${pricey.slice(1).map((c) => c.channel).join(", ")}도 2배 이상` : ""
      }`,
    });
  }
  if (interviewLoad && interviewLoad.personHours > 0 && interviewLoad.leaderHours / interviewLoad.personHours >= LEADER_SHARE_ALERT) {
    alerts.push({
      key: "leader",
      href: "/funnel#interview-time",
      tone: "warning",
      title: `인터뷰 시간의 ${Math.round((interviewLoad.leaderHours / interviewLoad.personHours) * 100)}%를 리더가 쓰고 있어요`,
      detail: `최근 ${interviewLoad.windowDays}일 면접관 투입 ${hours(interviewLoad.personHours)} 중 리더 ${hours(interviewLoad.leaderHours)}`,
    });
  }

  return (
    <>
      <PageHeader title="홈" subtitle="지금 채용이 어떻게 돌아가는지, 챙겨야 할 게 뭔지 한눈에 보는 화면입니다" />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
        <span className="shrink-0 text-[12px] font-semibold text-gray-500">📌 채용 이슈 메모</span>
        {memos.map((memo) => (
          <span
            key={memo.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white py-1 pl-2.5 pr-1.5 text-[12px]"
          >
            <span className={`h-1.5 w-1.5 flex-none rounded-full ${SEVERITY_DOT[memo.severity] ?? SEVERITY_DOT.info}`} />
            <button
              type="button"
              onClick={() => setEditingMemo(memo)}
              className="max-w-[280px] truncate font-medium text-gray-900 hover:underline"
            >
              {memo.text}
            </button>
            <button type="button" onClick={() => deleteMemo(memo.id)} className="text-gray-300 hover:text-red-500" aria-label="메모 삭제">
              ✕
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => setEditingMemo({})}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 py-1 text-[12px] font-semibold text-blue-600 hover:bg-blue-50"
        >
          + 메모 추가
        </button>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-semibold text-gray-900">지금 채용 현황</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            href="/positions"
            label="진행 중인 포지션"
            value={home.openPositionsCount}
            unit="건"
            caption={`긴급 ${home.urgentOpenCount}건 · 60일 넘게 열린 ${home.staleOpenCount}건`}
            insight={openPositionsInsight}
          />
          <KpiCard
            href="/funnel"
            label="평균 Time-to-Fill"
            value={speed.avgTtf ?? "—"}
            unit={speed.avgTtf != null ? "일" : undefined}
            caption={`목표 ${speed.targetTtf}일 · 포지션 오픈 ~ 충원 완료`}
            insight={ttfInsight}
          />
          <KpiCard
            href="/funnel"
            label="가장 많이 떨어지는 단계"
            value={bottleneck ? bottleneck.stage : "—"}
            caption={
              bottleneck
                ? `직전 단계에서 ${bottleneck.conversion}%만 통과 · 오퍼 후 입사 ${fmtPct(home.finalHireRate, 1)}`
                : "전형 데이터가 아직 없어요"
            }
            insight={bottleneck ? { text: "이 단계 프로세스 점검 필요", tone: "warning" } : null}
          />
          <KpiCard
            href="/stats"
            label={`최근 ${home.recentHireWindowDays}일 입사`}
            value={home.recentHires.length}
            unit="명"
            caption={latestHireNames ? `최근: ${latestHireNames}` : "입사일 기준, 인턴 제외"}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card
          title="다가오는 면접 일정"
          subtitle={`구글 "채용" 캘린더 기준 · 앞으로 ${upcomingWindowDays}일`}
          right={
            <Link href="/funnel#interview-time" className="shrink-0 text-[12.5px] font-semibold text-gray-500 hover:text-gray-900">
              투입시간 보기 →
            </Link>
          }
        >
          {upcomingInterviews == null ? (
            <EmptyState title="캘린더를 불러오지 못했어요" detail="잠시 후 새로고침해 주세요." />
          ) : upcomingInterviews.length === 0 ? (
            <EmptyState
              title="예정된 면접이 없어요"
              detail={`채용 캘린더에 앞으로 ${upcomingWindowDays}일 안에 잡힌 인터뷰가 없어요. 일정을 추가하면 10분 안에 여기에 떠요.`}
            />
          ) : (
            <div className="flex flex-col divide-y divide-gray-100">
              {upcomingInterviews.map((iv) => (
                <div key={iv.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-[13px]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-[108px] shrink-0 tabular-nums font-semibold text-gray-900">{fmtDateTimeKst(iv.start)}</span>
                    <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11.5px] font-semibold text-slate-600">{iv.round}</span>
                    <span className="truncate text-gray-900">
                      {iv.position}
                      {iv.candidate && <span className="text-gray-500"> · {iv.candidate}님</span>}
                    </span>
                  </div>
                  <span className="truncate text-[12px] text-gray-400">
                    {iv.interviewers.map((i) => i.name).join(", ") || "면접관 미정"} · {iv.hours}시간
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="점검 신호" subtitle="비용·근속·처우·리소스는 기준을 넘을 때만 여기에 떠요">
          {alerts.length === 0 ? (
            <EmptyState title="지금은 점검할 신호가 없어요" detail="기준을 넘는 항목이 생기면 여기에 표시돼요." />
          ) : (
            <div className="-mx-2 flex flex-col divide-y divide-gray-100">
              {alerts.map((a) => (
                <AlertRow key={a.key} href={a.href} tone={a.tone} title={a.title} detail={a.detail} />
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <MonthlyFlowChart flow={flow} />
        <CostSummaryCard cost={cost} monthly={monthlySpend} />
      </div>

      <PositionPipeline pipeline={pipeline} />

      {editingMemo && (
        <Modal title={editingMemo.id ? "메모 수정" : "메모 추가"} onClose={() => setEditingMemo(null)}>
          <NoticeForm
            initial={editingMemo}
            onCancel={() => setEditingMemo(null)}
            onSubmit={saveMemo}
            onDelete={editingMemo.id ? () => deleteMemo(editingMemo.id) : undefined}
          />
        </Modal>
      )}
    </>
  );
}
