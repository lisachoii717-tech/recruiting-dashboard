import clsx from "clsx";

export function ProgressBar({ pct, label }) {
  const clamped = Math.max(0, Math.min(100, pct ?? 0));
  return (
    <div>
      <div className="h-3 overflow-hidden rounded-full bg-gray-100">
        <div
          className={clsx("h-full rounded-full", clamped >= 90 ? "bg-red-500" : "bg-blue-500")}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {label && <div className="mt-1.5 text-[12px] text-gray-500">{label}</div>}
    </div>
  );
}
