// 기간/부서/포지션/채널 공통 필터 — 채용 퍼널·채용 비용 등 여러 탭에서 재사용합니다.
export const PERIOD_OPTIONS = [
  ["all", "전체 기간"],
  ["30", "최근 30일"],
  ["90", "최근 90일"],
  ["180", "최근 180일"],
];

export const DEFAULT_FILTERS = { period: "all", department: "all", positionId: "all", channelId: "all" };

function inPeriod(dateStr, periodDays, today) {
  if (!periodDays) return true;
  if (!dateStr) return false;
  const t = new Date(`${dateStr}T00:00:00Z`).getTime();
  const todayMs = today.getTime();
  const startMs = todayMs - periodDays * 86400000;
  return t >= startMs && t <= todayMs;
}

export function filterApplicants(applicants, positionById, filters, today) {
  const { period, department, positionId, channelId } = filters;
  const periodDays = period && period !== "all" ? Number(period) : null;
  return applicants.filter((a) => {
    if (positionId && positionId !== "all" && a.positionId !== positionId) return false;
    if (department && department !== "all" && positionById[a.positionId]?.department !== department) return false;
    if (channelId && channelId !== "all" && a.channelId !== channelId) return false;
    if (periodDays && !inPeriod(a.appliedAt, periodDays, today)) return false;
    return true;
  });
}

// 비용은 특정 날짜가 아니라 "월" 단위로 기록되어 있고, 채널/공통 고정비처럼 특정
// 포지션에 속하지 않는 항목도 많습니다. 포지션/부서로 좁혔을 때는 그 항목에 직접
// 연결된 비용만 보여줘야 하므로(공통 고정비까지 끼워 넣지 않도록), positionId/department
// 필터가 "전체"일 때만 포지션 미지정 비용을 포함합니다.
export function filterCosts(costs, positionById, filters, today) {
  const { period, department, positionId, channelId } = filters;
  const periodDays = period && period !== "all" ? Number(period) : null;
  return costs.filter((c) => {
    if (positionId && positionId !== "all") {
      if (c.positionId !== positionId) return false;
    } else if (department && department !== "all") {
      if (!c.positionId || positionById[c.positionId]?.department !== department) return false;
    }
    if (channelId && channelId !== "all" && c.channelId !== channelId) return false;
    if (periodDays && !inPeriod(`${c.incurredMonth}-15`, periodDays, today)) return false;
    return true;
  });
}
