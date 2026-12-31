import clsx from "clsx";

// 전형 단계별 퍼널 막대. bottleneckIdx로 넘어온 단계는 붉은색으로 강조합니다.
export function FunnelBars({ funnel, bottleneckIdx }) {
  const max = Math.max(...funnel.map((f) => f.count), 1);
  return (
    <div className="flex flex-col gap-2.5">
      {funnel.map((f, i) => {
        const isBottleneck = i === bottleneckIdx;
        return (
          <div
            key={f.stageKey}
            className={clsx("grid grid-cols-[84px_1fr_auto] items-center gap-3 rounded-lg px-2 py-1.5", isBottleneck && "bg-red-50")}
          >
            <span className={clsx("truncate text-[12.5px]", isBottleneck ? "font-semibold text-red-700" : "text-gray-600")}>{f.stage}</span>
            <div className="h-5 overflow-hidden rounded bg-gray-100">
              <div
                className={clsx("h-full rounded", isBottleneck ? "bg-red-500" : "bg-blue-500")}
                style={{ width: `${Math.max((f.count / max) * 100, 2)}%` }}
              />
            </div>
            <span className="whitespace-nowrap text-right text-[12.5px] font-semibold tabular-nums text-gray-700">
              {f.count}명{f.conversion != null ? ` · ${f.conversion}%` : ""}
              {isBottleneck && <span className="ml-1.5 text-[11px] font-bold text-red-600">⚠ 최대 병목</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
