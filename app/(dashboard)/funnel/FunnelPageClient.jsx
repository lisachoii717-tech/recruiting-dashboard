"use client";

import { useMemo, useState } from "react";
import { computeFunnelMetrics, computeSpeedMetrics, normalize } from "@/lib/data/compute";
import { DEFAULT_FILTERS } from "@/lib/filters";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { Note } from "@/components/ui/Note";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/filters/FilterBar";
import { FunnelShapeChart } from "@/components/charts/FunnelShapeChart";
import { HBarList } from "@/components/charts/HBarList";
import { ChannelFunnelTable } from "@/components/charts/ChannelFunnelTable";
import { InterviewTimeCard } from "@/components/interviews/InterviewTimeCard";

export function FunnelPageClient({ raw, interviews }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const m = useMemo(() => computeFunnelMetrics(raw, filters), [raw, filters]);
  const speed = useMemo(() => computeSpeedMetrics(raw, filters), [raw, filters]);
  const { positions, departments, channels } = useMemo(() => normalize(raw), [raw]);
  const filterChannels = useMemo(() => channels.map((c) => ({ id: c.channel_id, name: c.channel_name })), [channels]);

  return (
    <>
      <PageHeader title="채용 퍼널" subtitle="어디서 얼마나 뽑았는지, 어느 단계에서 가장 많이 이탈하는지, 얼마나 걸리는지" />

      <Card>
        <FilterBar filters={filters} onChange={setFilters} departments={departments} positions={positions} channels={filterChannels} />
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard
          primary
          label="평균 Time-to-Fill"
          value={speed.avgTtf ?? "—"}
          unit={speed.avgTtf != null ? "일" : undefined}
          caption={`포지션 오픈 ~ 충원 완료 · 목표 ${speed.targetTtf}일 · 표본 ${speed.sampleSizeTtf}건`}
        />
        <KpiCard
          label="평균 Time-to-Hire"
          value={speed.avgTth ?? "—"}
          unit={speed.avgTth != null ? "일" : undefined}
          caption={`지원일 ~ 입사일 · 표본 ${speed.sampleSizeTth}건`}
        />
      </div>

      <Card title="전형 단계별 전환 퍼널" subtitle={`선택한 조건의 지원자 ${m.totalApplicants}명 기준, 단계별 도달 인원·전환율·이탈 인원`}>
        {m.totalApplicants === 0 ? (
          <EmptyState title="조건에 맞는 지원자가 없습니다" detail="필터를 조정해보세요." />
        ) : (
          <>
            {m.channelFunnels.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-semibold text-gray-400">지원접수 채널 구성</span>
                {m.channelFunnels.map((c) => (
                  <span
                    key={c.channelId}
                    className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11.5px] font-medium text-gray-600"
                  >
                    {c.channel} {Math.round((c.total / m.totalApplicants) * 1000) / 10}% · {c.total}명
                  </span>
                ))}
              </div>
            )}
            <FunnelShapeChart funnel={m.funnel} />
            {m.bottleneckIdx != null && (
              <Note>
                <b>{m.funnel[m.bottleneckIdx].stage}</b> 단계에서 이탈이 가장 많습니다 — 직전 단계 대비{" "}
                <b>{m.funnel[m.bottleneckIdx].dropout}명</b>이 통과하지 못했습니다 (전환율 {m.funnel[m.bottleneckIdx].conversion}%).
                {m.lowSample && " 표본이 작아 참고용으로 봐주세요."}
              </Note>
            )}

            <div className="mt-6 border-t border-gray-100 pt-5">
              <p className="text-[13px] font-semibold text-gray-900">채널별 유입 및 전환 퍼널</p>
              <p className="mt-1 mb-3 text-[12.5px] text-gray-500">지원 채널별 단계 도달 인원·비율과 직전 단계 대비 전환율</p>
              {m.channelFunnels.length === 0 ? (
                <EmptyState title="조건에 맞는 채널 데이터가 없습니다" />
              ) : (
                <>
                  <ChannelFunnelTable channelFunnels={m.channelFunnels} stageLabels={m.funnel.map((f) => f.stage)} />
                  <Note>
                    채널 ROI 판정: 전환율·비용이 둘 다 평균보다 좋으면 <b>유지</b>, 둘 다 나쁘면 <b>재검토</b>, 하나만
                    좋으면 <b>주시</b>(트레이드오프 있음), 채용 인원이 없어 CPH를 못 구하거나 표본이 3명 미만이면{" "}
                    <b>판단보류</b>예요.
                  </Note>
                </>
              )}
            </div>
          </>
        )}
      </Card>

      <Card title="불합격 사유 분포" subtitle={`불합격 처리된 ${m.rejectedCount}명 기준 · 단계별 재분류 + 지원 취소`}>
        {m.rejectReasons.length === 0 ? (
          <EmptyState title="불합격 사유 데이터가 없습니다" />
        ) : (
          <HBarList
            barClassName="bg-blue-700"
            labelClassName="font-semibold text-gray-800"
            items={m.rejectReasons.map((r) => ({ label: r.reason, value: r.count, valueLabel: `${r.count}명` }))}
          />
        )}
      </Card>

      <InterviewTimeCard interviews={interviews} />
    </>
  );
}
