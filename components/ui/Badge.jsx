import clsx from "clsx";

const TONE = {
  blue: "bg-blue-50 text-blue-700 border-blue-100",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
  gray: "bg-gray-100 text-gray-500 border-gray-200",
  red: "bg-red-50 text-red-600 border-red-100",
};

export function Badge({ tone = "gray", children }) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-semibold",
        TONE[tone]
      )}
    >
      {children}
    </span>
  );
}

const POSITION_STATUS_TONE = {
  // Phase 1 목업 상태값
  채용중: "blue",
  보류: "amber",
  마감: "emerald",
  취소: "gray",
  // 실데이터(main 브랜치 Supabase) 상태값 — 값 체계가 다릅니다
  진행중: "blue",
  완료: "emerald",
};

export function PositionStatusBadge({ status }) {
  return <Badge tone={POSITION_STATUS_TONE[status] || "gray"}>{status}</Badge>;
}

const PRIORITY_TONE = { high: "red", normal: "gray" };
const PRIORITY_LABEL = { high: "급함", normal: "보통" };

export function PriorityBadge({ priority }) {
  if (priority !== "high") return null;
  return <Badge tone={PRIORITY_TONE[priority]}>🔥 {PRIORITY_LABEL[priority]}</Badge>;
}
