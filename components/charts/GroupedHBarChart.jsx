"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// 부서별 목표 vs 실제처럼 카테고리마다 두 값을 비교하는 가로 막대 그래프.
// 부서(카테고리) 사이 간격을 넉넉히 둬서 옆 부서 막대와 붙어 보이지 않게 합니다.
export function GroupedHBarChart({ data, seriesA, seriesB, height }) {
  const rowHeight = 52; // 카테고리 1개당 높이 — 이 값을 늘리면 부서 간 간격이 더 벌어집니다
  const chartHeight = height ?? Math.max(data.length * rowHeight, 200);
  return (
    <div style={{ width: "100%", height: chartHeight }}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 24, bottom: 4, left: 4 }}
          barCategoryGap="30%"
          barGap={3}
        >
          <CartesianGrid stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fontSize: 12, fill: "#475569" }}
            axisLine={false}
            tickLine={false}
            width={80}
          />
          <Tooltip
            cursor={{ fill: "#f8fafc" }}
            contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey={seriesA.key} name={seriesA.label} fill="#94a3b8" radius={[4, 4, 4, 4]} barSize={14} />
          <Bar dataKey={seriesB.key} name={seriesB.label} fill="#3b82f6" radius={[4, 4, 4, 4]} barSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
