export function fmtWon(n) {
  if (n == null) return "—";
  if (Math.abs(n) >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억원`;
  return `${Math.round(n / 10_000).toLocaleString("ko-KR")}만원`;
}

export function fmtPct(n, digits = 0) {
  if (n == null) return "—";
  return `${digits ? n.toFixed(digits) : Math.round(n)}%`;
}

const KST_DATETIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

// 캘린더 일정처럼 UTC ISO 시각을 한국 시간으로 "9/14(월) 14:00" 형태로 보여줍니다.
export function fmtDateTimeKst(iso) {
  if (!iso) return "—";
  const parts = Object.fromEntries(KST_DATETIME.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.month}/${parts.day}(${parts.weekday}) ${parts.hour}:${parts.minute}`;
}

export function fmtDate(dateStr) {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  return `${Number(m)}/${Number(d)}`;
}
