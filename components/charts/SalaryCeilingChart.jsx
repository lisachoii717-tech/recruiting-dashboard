"use client";

import { useState } from "react";

const ROW_GRID = "grid grid-cols-[minmax(110px,160px)_44px_minmax(0,1fr)_minmax(118px,150px)] items-center gap-x-3";
const BAR_OK = "#2a78d6";
const BAR_OVER = "#d03b3b";

function manwon(n) {
  return `${Math.round(n).toLocaleString("ko-KR")}만원`;
}

function niceStep(max) {
  const rough = max / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

// byPosition(computeCurrentSalaryInsights 결과)을 포지션 × 연차 행으로 펼칩니다.
// 연차 구분이 없는 포지션은 "전체" 한 행으로 보여줍니다.
function toRows(byPosition) {
  return byPosition.flatMap((p) => {
    const levels = p.byLevel.length
      ? p.byLevel
      : [{ label: "전체", avg: p.avg, min: p.min, max: p.max, sampleSize: p.sampleSize, ceiling: null, overCeiling: null }];
    return levels.map((l, i) => ({ key: `${p.label}-${l.label}`, position: p.label, firstOfGroup: i === 0, ...l }));
  });
}

// 포지션·연차별 평균 현재연봉 가로 막대 + 피플팀 연봉 마지노선(세로선).
// 마지노선을 넘은 막대만 빨간색으로 칠하고, 초과분을 ▲ 표시와 함께 글자로도 적어서
// 색만으로 판단하지 않게 합니다.
export function SalaryCeilingChart({ byPosition }) {
  const [hovered, setHovered] = useState(null);
  const rows = toRows(byPosition);
  const rawMax = Math.max(...rows.map((r) => Math.max(r.avg, r.ceiling ?? 0)), 1);
  const step = niceStep(rawMax);
  const axisMax = Math.ceil(rawMax / step) * step;
  const ticks = Array.from({ length: Math.round(axisMax / step) + 1 }, (_, i) => i * step);
  const pct = (v) => `${(v / axisMax) * 100}%`;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-gray-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: BAR_OK }} />
          마지노선 이내 · 기준 없음
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: BAR_OVER }} />
          마지노선 초과
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-[2px] bg-gray-900" />
          마지노선
        </span>
        <span className="ml-auto text-[11.5px] text-gray-400">단위: 만원 · 평균 현재연봉</span>
      </div>

      <div>
        {rows.map((r) => {
          const over = r.overCeiling != null && r.overCeiling > 0;
          const isHovered = hovered === r.key;
          return (
            <div
              key={r.key}
              className={`${ROW_GRID} py-1 ${r.firstOfGroup ? "border-t border-gray-100 pt-2" : ""}`}
              onMouseEnter={() => setHovered(r.key)}
              onMouseLeave={() => setHovered(null)}
            >
              <div className="truncate text-[12.5px] font-semibold text-gray-900">{r.firstOfGroup ? r.position : ""}</div>
              <div className="text-[12px] text-gray-500">{r.label}</div>
              <div className="relative h-7 cursor-default">
                {ticks.map((t) => (
                  <span key={t} className="absolute inset-y-0 w-px bg-gray-100" style={{ left: pct(t) }} />
                ))}
                <span
                  className="absolute left-0 top-1/2 h-3.5 -translate-y-1/2 rounded-r"
                  style={{ width: pct(r.avg), backgroundColor: over ? BAR_OVER : BAR_OK, opacity: hovered && !isHovered ? 0.45 : 1 }}
                />
                {r.ceiling != null && (
                  <span className="absolute inset-y-0.5 w-[2px] -translate-x-1/2 bg-gray-900" style={{ left: pct(r.ceiling) }} />
                )}
                {isHovered && (
                  <div
                    className="pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11.5px] leading-snug text-white shadow-lg"
                    style={{ left: `min(max(${pct(r.avg)}, 100px), calc(100% - 100px))` }}
                  >
                    <div className="font-semibold">
                      {r.position} · {r.label}
                    </div>
                    <div>
                      평균 {manwon(r.avg)} · {r.sampleSize}명
                    </div>
                    <div className="text-gray-300">
                      범위 {manwon(r.min)} ~ {manwon(r.max)}
                    </div>
                    {r.ceiling != null && (
                      <div className="text-gray-300">
                        마지노선 {manwon(r.ceiling)} · {r.overCeiling > 0 ? "+" : ""}
                        {manwon(r.overCeiling)}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="text-[12px]">
                <span className="font-semibold tabular-nums text-gray-900">{manwon(r.avg)}</span>
                <span className="text-gray-400"> · {r.sampleSize}명</span>
                {over && <div className="font-semibold tabular-nums text-red-600">▲ +{manwon(r.overCeiling)}</div>}
              </div>
            </div>
          );
        })}
        <div className={`${ROW_GRID} pb-4`}>
          <div />
          <div />
          <div className="relative h-4 border-t border-gray-300">
            {ticks.map((t, i) => i % 2 === 0 && (
              <span
                key={t}
                className={`absolute top-1 text-[10.5px] tabular-nums text-gray-400 ${
                  i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"
                }`}
                style={{ left: pct(t) }}
              >
                {t.toLocaleString("ko-KR")}
              </span>
            ))}
          </div>
          <div />
        </div>
      </div>
    </div>
  );
}
