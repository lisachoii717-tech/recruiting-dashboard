import clsx from "clsx";

// 기본 가로 막대 리스트. items: [{ label, value, valueLabel, color }]
// item.segments = [{ value, label, valueLabel, className }]를 넘기면, 그 항목만
// 색깔별로 나뉜 누적 막대로 그려집니다(예: 플랫폼 수수료를 채널별로 쪼개서 보여주기).
export function HBarList({ items, barClassName = "bg-blue-500", labelClassName = "text-gray-600" }) {
  const max = Math.max(...items.map((i) => i.value || 0), 1);
  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => (
        <div key={item.label} className="grid grid-cols-[100px_1fr_auto] items-center gap-3">
          <span className={clsx("truncate text-[12.5px]", labelClassName)}>{item.label}</span>
          <div className={clsx("flex overflow-hidden rounded bg-gray-100", item.segments ? "h-6" : "h-4")}>
            {item.segments ? (
              item.segments.map((seg, i) => {
                const pct = (seg.value / max) * 100;
                const showLabel = pct >= 10;
                return (
                  <div
                    key={seg.label ?? i}
                    className={clsx(
                      "flex h-full items-center justify-center overflow-hidden text-[10.5px] font-semibold text-white",
                      seg.className || barClassName
                    )}
                    style={{ width: `${pct}%` }}
                    title={seg.label ? `${seg.label} ${seg.valueLabel ?? seg.value}` : undefined}
                  >
                    {showLabel && <span className="truncate px-1">{seg.label}</span>}
                  </div>
                );
              })
            ) : (
              <div
                className={clsx("h-full rounded", !item.color && (item.className || barClassName))}
                style={{ width: `${Math.max((item.value / max) * 100, 2)}%`, backgroundColor: item.color }}
              />
            )}
          </div>
          <span className="text-right text-[12.5px] font-semibold tabular-nums text-gray-700">
            {item.valueLabel ?? item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
