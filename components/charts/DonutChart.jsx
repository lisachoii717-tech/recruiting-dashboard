"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export const DONUT_COLORS = ["#2563eb", "#0ea5e9", "#6366f1", "#94a3b8", "#f59e0b"];

// 도넛 차트 + 가운데 총액 표시. items: [{ label, value, valueLabel, color }]
// showTotal=false로 두면(작게 쓸 때) 가운데 글자 없이 도넛만 그립니다.
// fluid=true면 고정 px 대신 부모 높이에 맞춰 커지고 작아집니다 — 옆 카드와 높이를
// 맞춘 레이아웃에서, 남는 공간만큼 도넛도 같이 커지게 하고 싶을 때 씁니다.
export function DonutChart({ items, totalLabel, size = 200, showTotal = true, fluid = false }) {
  return (
    <div
      className={fluid ? "relative aspect-square h-[170px] max-h-full shrink-0 sm:h-[190px]" : "relative shrink-0"}
      style={fluid ? undefined : { width: size, height: size }}
    >
      <ResponsiveContainer>
        <PieChart>
          <Pie data={items} dataKey="value" nameKey="label" innerRadius="65%" outerRadius="100%" paddingAngle={2} stroke="none">
            {items.map((item, i) => (
              <Cell key={item.label} fill={item.color || DONUT_COLORS[i % DONUT_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value, name) => [items.find((i) => i.label === name)?.valueLabel ?? value, name]}
            contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
          />
        </PieChart>
      </ResponsiveContainer>
      {showTotal && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium text-gray-400">총 누적</span>
          <span className="text-[19px] font-bold text-gray-900">{totalLabel}</span>
        </div>
      )}
    </div>
  );
}
