"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// 월별 추이 라인차트. referenceValue를 넘기면 목표선을 점선으로 표시합니다.
export function TrendLineChart({ data, dataKey, valueSuffix = "", referenceValue, referenceLabel, height = 220 }) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 12, right: 16, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            formatter={(v) => [`${v}${valueSuffix}`, undefined]}
            contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
          />
          {referenceValue != null && (
            <ReferenceLine
              y={referenceValue}
              stroke="#f97316"
              strokeDasharray="4 3"
              label={{ value: referenceLabel ?? `목표 ${referenceValue}${valueSuffix}`, position: "insideTopRight", fontSize: 11, fill: "#f97316" }}
            />
          )}
          <Line type="monotone" dataKey={dataKey} stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
