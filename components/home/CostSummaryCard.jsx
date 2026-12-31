"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { DONUT_COLORS } from "@/components/charts/DonutChart";
import { fmtWon } from "@/lib/format";

const MONTH_BAR = "#86b6ef";

// 홈의 올해 채용비용 요약 — 누적 금액, 1명당 비용, 가장 효율적인 채널, 항목별 비중, 월별 지출.
// 옆 "월별 지원·입사 추이"와 높이를 맞추고, 월별 지출 막대가 카드 바닥에 붙게 합니다.
export function CostSummaryCard({ cost, monthly }) {
  const [hovered, setHovered] = useState(null);
  const categories = cost.byCategory.filter((c) => c.amount > 0);
  const maxMonth = Math.max(...monthly.map((m) => m.amount), 1);
  const lastWithData = monthly.map((m) => m.amount !== 0).lastIndexOf(true);

  return (
    <Card
      title="올해 채용비용"
      subtitle="매달 반복 비용 포함 · 환불은 차감"
      className="flex h-full flex-col"
      right={
        <Link href="/cost" className="shrink-0 text-[12.5px] font-semibold text-gray-500 hover:text-gray-900">
          자세히 보기 →
        </Link>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div>
            <p className="text-[12px] font-medium text-gray-500">누적</p>
            <p className="text-[26px] font-bold leading-none tracking-tight text-gray-900">{fmtWon(cost.totalSpend)}</p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-gray-500">채용 1명당</p>
            <p className="text-[18px] font-bold leading-none text-gray-900">{cost.avgCph != null ? fmtWon(cost.avgCph) : "—"}</p>
          </div>
          {cost.cheapestChannel && (
            <div>
              <p className="text-[12px] font-medium text-gray-500">가장 효율적인 채널</p>
              <p className="text-[18px] font-bold leading-none text-gray-900">
                {cost.cheapestChannel.channel}
                <span className="ml-1 text-[12px] font-medium text-gray-500">{fmtWon(cost.cheapestChannel.cph)}/명</span>
              </p>
            </div>
          )}
        </div>

        {categories.length > 0 && (
          <div>
            <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
              {categories.map((c, i) => (
                <div
                  key={c.label}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(c.amount / cost.totalSpend) * 100}%`, backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                  title={`${c.label} ${fmtWon(c.amount)}`}
                />
              ))}
            </div>
            <div className="mt-2.5 flex flex-col gap-1">
              {categories.map((c, i) => (
                <div key={c.label} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="flex items-center gap-1.5 text-gray-600">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }} />
                    {c.label}
                  </span>
                  <span className="tabular-nums font-semibold text-gray-900">
                    {fmtWon(c.amount)} <span className="font-normal text-gray-400">({Math.round((c.amount / cost.totalSpend) * 100)}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {monthly.length > 0 && (
          <div className="mt-auto">
            <p className="mb-1.5 text-[12px] font-semibold text-gray-700">월별 지출</p>
            <div className="flex h-14 items-end gap-1.5 border-b border-gray-200">
              {monthly.map((m, i) => {
                const show = hovered === m.month || (!hovered && i === lastWithData);
                const pct = Math.max(m.amount, 0) / maxMonth;
                return (
                  <div
                    key={m.month}
                    className="relative flex h-full flex-1 items-end"
                    onMouseEnter={() => setHovered(m.month)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    {show && (
                      <span
                        className="absolute inset-x-[-12px] whitespace-nowrap text-center text-[11px] font-semibold tabular-nums text-gray-700"
                        style={{ bottom: `calc(${pct * 100}% + 2px)` }}
                      >
                        {fmtWon(m.amount)}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${Math.max(pct * 100, m.amount > 0 ? 3 : 0)}%`,
                        backgroundColor: MONTH_BAR,
                        opacity: hovered && hovered !== m.month ? 0.45 : 1,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1.5">
              {monthly.map((m) => (
                <span key={m.month} className="flex-1 text-center text-[11px] text-gray-400">
                  {m.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
