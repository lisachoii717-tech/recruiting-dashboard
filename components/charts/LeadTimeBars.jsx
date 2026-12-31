import clsx from "clsx";

// 단계별 리드타임: 실제 소요일 막대 + 목표(SLA) 지점 표시. 병목 단계는 주황색으로 강조합니다.
export function LeadTimeBars({ rows, bottleneckIdx }) {
  const max = Math.max(...rows.map((r) => Math.max(r.avgDays ?? 0, r.targetDays ?? 0)), 1);
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => {
        const isBottleneck = i === bottleneckIdx;
        const over = r.avgDays != null && r.avgDays > r.targetDays;
        return (
          <div key={r.stageKey} className="grid grid-cols-[96px_1fr_140px] items-center gap-3">
            <span className={clsx("truncate text-[12.5px]", isBottleneck ? "font-semibold text-orange-600" : "text-gray-600")}>
              {r.stage}
              {isBottleneck && <span className="ml-1 text-[10.5px]">⚠</span>}
            </span>
            <div className="relative h-5 overflow-hidden rounded bg-gray-100">
              {r.avgDays != null && (
                <div
                  className={clsx("h-full rounded", over ? "bg-orange-500" : "bg-blue-500")}
                  style={{ width: `${Math.max((r.avgDays / max) * 100, 2)}%` }}
                />
              )}
              {r.targetDays != null && (
                <div className="absolute inset-y-0 w-0.5 bg-gray-400" style={{ left: `${Math.min((r.targetDays / max) * 100, 100)}%` }} />
              )}
            </div>
            <span className="whitespace-nowrap text-right text-[12px] text-gray-500">
              {r.avgDays != null ? (
                <span className={clsx("font-semibold", over ? "text-orange-600" : "text-gray-700")}>실제 {r.avgDays}일</span>
              ) : (
                <span className="text-gray-400">데이터 없음</span>
              )}{" "}
              · 목표 {r.targetDays}일
            </span>
          </div>
        );
      })}
    </div>
  );
}
