"use client";

// 현재연봉·기대연봉을 지원자 단위 점으로 찍어 분포를 보여주는 차트.
// rows: computeSalaryComparison() 결과. groupKey: "position" | "levelRaw".
const CURRENT_COLOR = "#2a78d6";
const DESIRED_COLOR = "#eb6834";
const AXIS_STEPS = 4;

function roundToStep(n, step) {
  return Math.round(n / step) * step;
}

export function SalaryDotPlot({ rows, groupKey, groupLabel }) {
  const numeric = rows.filter((r) => r.currentSalary != null || r.desiredSalary != null);
  if (numeric.length === 0) return null;

  const allValues = numeric.flatMap((r) => [r.currentSalary, r.desiredSalary]).filter((v) => v != null);
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const pad = Math.max((rawMax - rawMin) * 0.1, 500);
  const step = Math.max(roundToStep((rawMax - rawMin + pad * 2) / 20, 100), 100);
  const domainMin = Math.max(roundToStep(rawMin - pad, step), 0);
  const domainMax = roundToStep(rawMax + pad, step);
  const span = domainMax - domainMin || 1;
  const pct = (v) => ((v - domainMin) / span) * 100;

  const groups = {};
  numeric.forEach((r) => {
    const key = r[groupKey] ?? "—";
    (groups[key] ||= []).push(r);
  });
  const groupEntries = Object.entries(groups).sort((a, b) => b[1].length - a[1].length);

  const axisLabels = Array.from({ length: AXIS_STEPS + 1 }, (_, i) => domainMin + (span * i) / AXIS_STEPS);

  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[12px] font-semibold text-gray-500">{groupLabel}별 연봉 분포 (단위 만원)</span>
        <div className="flex items-center gap-4 text-[11.5px] text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: CURRENT_COLOR }} />
            현재연봉
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: DESIRED_COLOR }} />
            기대연봉
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {groupEntries.map(([key, groupRows]) => {
          const currentRows = groupRows.filter((r) => r.currentSalary != null);
          const desiredRows = groupRows.filter((r) => r.desiredSalary != null);
          return (
            <div key={key}>
              <div className="mb-1.5 text-[12.5px] font-semibold text-gray-800">
                {key} <span className="font-normal text-gray-400">· {groupRows.length}명</span>
              </div>
              <div className="relative h-4">
                {currentRows.map((r) => (
                  <span
                    key={r.applicantId}
                    className="absolute top-0.5 h-2.5 w-2.5 -translate-x-1/2 rounded-full"
                    style={{ left: `${pct(r.currentSalary)}%`, background: CURRENT_COLOR }}
                    title={`${r.name} · ${r.currentSalary.toLocaleString("ko-KR")}만원`}
                  />
                ))}
              </div>
              <div className="relative h-4">
                {desiredRows.map((r) => (
                  <span
                    key={r.applicantId}
                    className="absolute top-0.5 h-2.5 w-2.5 -translate-x-1/2 rounded-full"
                    style={{ left: `${pct(r.desiredSalary)}%`, background: DESIRED_COLOR }}
                    title={`${r.name} · ${r.desiredSalary.toLocaleString("ko-KR")}만원`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex justify-between border-t border-gray-200 pt-1.5 text-[11px] text-gray-400">
        {axisLabels.map((v, i) => (
          <span key={i}>{Math.round(v).toLocaleString("ko-KR")}만원</span>
        ))}
      </div>
    </div>
  );
}
