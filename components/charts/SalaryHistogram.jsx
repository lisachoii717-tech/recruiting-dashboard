"use client";

// 현재연봉·기대연봉을 구간별 인원수 막대(히스토그램)로 보여줍니다. 점 분포도와 달리
// 인원수가 많은 그룹과 적은 그룹을 같은 방식으로 읽을 수 있고, 극단값 하나가 축
// 전체를 늘리지 않도록 5~95퍼센타일 구간으로 축을 잡고 그 밖 값은 양 끝 구간에
// 포함시킵니다.
const CURRENT_COLOR = "#2a78d6";
const DESIRED_COLOR = "#eb6834";
const BIN_COUNT = 8;
const MAX_BAR_H = 96;

function buildBins(all) {
  const sorted = [...all].sort((a, b) => a - b);
  const n = sorted.length;
  const pct = (q) => sorted[Math.min(n - 1, Math.max(0, Math.round(q * (n - 1))))];
  let lo = pct(0.05);
  let hi = pct(0.95);
  if (hi <= lo) {
    lo = sorted[0];
    hi = sorted[n - 1];
  }
  if (hi === lo) hi = lo + 100;
  const step = (hi - lo) / BIN_COUNT;
  return { lo, hi, step };
}

function binCounts(values, lo, step) {
  const counts = Array(BIN_COUNT).fill(0);
  values.forEach((v) => {
    let idx = Math.floor((v - lo) / step);
    idx = Math.max(0, Math.min(BIN_COUNT - 1, idx));
    counts[idx] += 1;
  });
  return counts;
}

export function SalaryHistogram({ rows }) {
  const currentValues = rows.map((r) => r.currentSalary).filter((v) => v != null);
  const desiredValues = rows.map((r) => r.desiredSalary).filter((v) => v != null);
  const nonNumericDesired = rows.filter((r) => r.desiredSalary == null && r.desiredSalaryRaw).length;
  const all = [...currentValues, ...desiredValues];
  if (all.length === 0) return null;

  const { lo, step } = buildBins(all);
  const currentCounts = binCounts(currentValues, lo, step);
  const desiredCounts = binCounts(desiredValues, lo, step);
  const maxCount = Math.max(...currentCounts, ...desiredCounts, 1);
  const edges = Array.from({ length: BIN_COUNT + 1 }, (_, i) => Math.round(lo + i * step));

  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[12px] font-semibold text-gray-500">연봉 구간별 인원 분포 (단위 만원)</span>
        <div className="flex items-center gap-4 text-[11.5px] text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: CURRENT_COLOR }} />
            현재연봉 · {currentValues.length}명
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: DESIRED_COLOR }} />
            기대연봉 · {desiredValues.length}명
          </span>
        </div>
      </div>

      <div className="flex items-end gap-2" style={{ height: MAX_BAR_H + 8 }}>
        {currentCounts.map((cCount, i) => {
          const dCount = desiredCounts[i];
          return (
            <div key={i} className="flex flex-1 items-end justify-center gap-0.5">
              <div
                className="w-full rounded-t"
                style={{ height: `${(cCount / maxCount) * MAX_BAR_H}px`, background: CURRENT_COLOR, minHeight: cCount ? 2 : 0 }}
                title={`현재연봉 ${edges[i].toLocaleString("ko-KR")}~${edges[i + 1].toLocaleString("ko-KR")}만원 · ${cCount}명`}
              />
              <div
                className="w-full rounded-t"
                style={{ height: `${(dCount / maxCount) * MAX_BAR_H}px`, background: DESIRED_COLOR, minHeight: dCount ? 2 : 0 }}
                title={`기대연봉 ${edges[i].toLocaleString("ko-KR")}~${edges[i + 1].toLocaleString("ko-KR")}만원 · ${dCount}명`}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-1.5 flex text-[10.5px] text-gray-400">
        {edges.slice(0, -1).map((v, i) => (
          <div key={i} className="flex-1 text-center">
            {v.toLocaleString("ko-KR")}
          </div>
        ))}
      </div>

      {nonNumericDesired > 0 && (
        <p className="mt-2 text-[11.5px] text-gray-400">
          기대연봉이 "회사 내규에 따름" 등 숫자가 아닌 값인 {nonNumericDesired}명은 이 차트에서 제외했습니다.
        </p>
      )}
    </div>
  );
}
