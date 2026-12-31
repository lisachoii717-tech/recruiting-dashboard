import clsx from "clsx";
import Link from "next/link";

const INSIGHT_TONE = {
  good: { light: "text-emerald-600", dark: "text-emerald-300" },
  warning: { light: "text-amber-600", dark: "text-amber-300" },
  bad: { light: "text-red-600", dark: "text-red-300" },
  neutral: { light: "text-gray-500", dark: "text-slate-300" },
};

// primary=true 카드는 그 페이지의 대표 지표 1개에만 사용합니다 (진한 네이비 배경 강조).
// href를 넘기면 관련 탭으로 이동하는 링크 카드가 됩니다.
// insight={{ text, tone }}를 넘기면 caption 아래에 판단/해석 한 줄을 강조색으로 보여줍니다.
// footer를 넘기면, 이 숫자를 구성하는 세부 내역을 같은 카드 안에 구분선으로 나눠 보여줍니다
// (숫자와 세부 내역이 하나의 카드라는 게 드러나도록, 별도 카드로 분리하지 않습니다).
export function KpiCard({ label, value, unit, caption, primary = false, href, insight, footer }) {
  const Comp = href ? Link : "div";
  const insightColor = insight ? INSIGHT_TONE[insight.tone ?? "neutral"][primary ? "dark" : "light"] : null;
  return (
    <Comp
      href={href}
      className={clsx(
        "flex flex-col overflow-hidden rounded-2xl border shadow-sm",
        primary ? "border-slate-900 bg-slate-900 text-white" : "border-gray-200 bg-white text-gray-900",
        href && (primary ? "transition hover:bg-slate-800" : "transition hover:border-blue-300 hover:shadow-md")
      )}
    >
      <div className="flex flex-col gap-1.5 p-5">
        <div className={clsx("text-[12.5px] font-medium", primary ? "text-slate-300" : "text-gray-500")}>{label}</div>
        <div className="flex items-baseline gap-1">
          <span className="text-[26px] font-bold leading-none tracking-tight tabular-nums">{value}</span>
          {unit && <span className={clsx("text-sm font-medium", primary ? "text-slate-300" : "text-gray-500")}>{unit}</span>}
        </div>
        {caption && <div className={clsx("text-[12px] leading-snug", primary ? "text-slate-300" : "text-gray-500")}>{caption}</div>}
        {insight && (
          <div className={clsx("text-[12px] font-semibold leading-snug", insightColor)}>
            {insight.text}
          </div>
        )}
      </div>
      {footer && (
        <div className={clsx("border-t px-5 py-3", primary ? "border-slate-700" : "border-gray-100")}>{footer}</div>
      )}
    </Comp>
  );
}
