"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

function renderDot(bottleneckIdx) {
  return function Dot(props) {
    const { cx, cy, index } = props;
    const isBottleneck = index === bottleneckIdx;
    return <circle key={`dot-${index}`} cx={cx} cy={cy} r={isBottleneck ? 6 : 4} fill={isBottleneck ? "#ef4444" : "#3b82f6"} stroke="#fff" strokeWidth={1.5} />;
  };
}

function renderLabel(data, bottleneckIdx) {
  return function Label(props) {
    const { x, y, index } = props;
    const item = data[index];
    if (!item) return null;
    const isBottleneck = index === bottleneckIdx;
    return (
      <g>
        <text x={x} y={y - 16} textAnchor="middle" fontSize={11} fontWeight={600} fill={isBottleneck ? "#ef4444" : "#374151"}>
          {item.count}명
        </text>
        {item.conversion != null && (
          <text x={x} y={y - 4} textAnchor="middle" fontSize={10} fill={isBottleneck ? "#ef4444" : "#94a3b8"}>
            {item.conversion}%{isBottleneck ? " ⚠" : ""}
          </text>
        )}
      </g>
    );
  };
}

// 전형 단계별 전환 퍼널을 꺾은선 그래프로 표시. bottleneckIdx 지점은 빨간 점 + 라벨로 강조합니다.
export function FunnelLineChart({ funnel, bottleneckIdx }) {
  const maxCount = Math.max(...funnel.map((f) => f.count), 1);
  return (
    <div style={{ width: "100%", height: 280 }}>
      <ResponsiveContainer>
        <LineChart data={funnel} margin={{ top: 36, right: 24, bottom: 4, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="stage" tick={{ fontSize: 11.5, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, Math.ceil(maxCount * 1.15)]} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            formatter={(value, _name, item) => [`${value}명${item?.payload?.conversion != null ? ` · ${item.payload.conversion}%` : ""}`, "인원"]}
            contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
          />
          <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2.5} dot={renderDot(bottleneckIdx)} label={renderLabel(funnel, bottleneckIdx)} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
