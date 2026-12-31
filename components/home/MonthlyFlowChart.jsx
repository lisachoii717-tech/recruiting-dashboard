"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

// 지원자 수(수십~수백)와 입사자 수(한 자릿수)는 크기가 너무 달라 한 축에 그리면 입사 막대가
// 안 보여서, 같은 달 축을 공유하는 두 줄짜리 작은 차트로 나눠 그립니다.
const SERIES = [
  { key: "applied", label: "지원자", unit: "명", color: "#2a78d6" },
  { key: "hired", label: "입사", unit: "명", color: "#1baf7a" },
];

export function MonthlyFlowChart({ flow }) {
  const [hovered, setHovered] = useState(null);

  return (
    <Card title="월별 지원·입사 추이" subtitle="지원일·입사일 기준 · 마지막 달은 진행 중 · 막대에 마우스를 올리면 숫자가 보여요">
      {flow.length === 0 ? (
        <EmptyState title="아직 집계할 지원 데이터가 없어요" />
      ) : (
        <div className="flex flex-col gap-4">
          {SERIES.map((s) => {
            const max = Math.max(...flow.map((m) => m[s.key]), 1);
            const total = flow.reduce((sum, m) => sum + m[s.key], 0);
            const lastWithData = flow.map((m) => m[s.key] > 0).lastIndexOf(true);
            return (
              <div key={s.key}>
                <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-gray-700">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.label}
                  </span>
                  <span className="tabular-nums text-gray-400">
                    합계 {total.toLocaleString("ko-KR")}
                    {s.unit}
                  </span>
                </div>
                <div className="flex h-20 items-end gap-1.5 border-b border-gray-200">
                  {flow.map((m, i) => {
                    const show = hovered === m.month || (!hovered && i === lastWithData);
                    return (
                      <div
                        key={m.month}
                        className="relative flex h-full flex-1 items-end"
                        onMouseEnter={() => setHovered(m.month)}
                        onMouseLeave={() => setHovered(null)}
                      >
                        {show && (
                          <span className="absolute inset-x-0 text-center text-[11px] font-semibold tabular-nums text-gray-700" style={{ bottom: `calc(${(m[s.key] / max) * 100}% + 2px)` }}>
                            {m[s.key]}
                          </span>
                        )}
                        <div
                          className="w-full rounded-t"
                          style={{
                            height: `${Math.max((m[s.key] / max) * 100, m[s.key] > 0 ? 3 : 0)}%`,
                            backgroundColor: s.color,
                            opacity: hovered && hovered !== m.month ? 0.45 : 1,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="-mt-2 flex gap-1.5">
            {flow.map((m, i) => (
              <span
                key={m.month}
                className={`flex-1 text-center text-[11px] ${i === flow.length - 1 ? "text-gray-300" : "text-gray-400"}`}
                title={i === flow.length - 1 ? "이번 달 (진행 중)" : undefined}
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
