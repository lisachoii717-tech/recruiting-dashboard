import { now } from "@/lib/demo/mode";
// 반복 비용 규칙(recurring_costs)을 달마다 costs 테이블과 같은 모양의 행으로 펼칩니다.
// 시작 월부터 (중지 월과 이번 달 중 이른 쪽)까지, 결제일이 이미 지난 달만 포함합니다.
// 31일처럼 그 달에 없는 날은 그 달 마지막 날로 봅니다.

const pad = (n) => String(n).padStart(2, "0");

export function kstToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now());
}

export function expandRecurringCosts(rules, today = kstToday()) {
  const [ty, tm] = today.split("-").map(Number);
  const rows = [];
  (rules ?? []).forEach((rule) => {
    if (!rule.start_month) return;
    let [y, m] = rule.start_month.split("-").map(Number);
    const [ey, em] = rule.end_month ? rule.end_month.split("-").map(Number) : [ty, tm];
    const lastY = ey * 12 + em < ty * 12 + tm ? ey : ty;
    const lastM = ey * 12 + em < ty * 12 + tm ? em : tm;
    while (y * 12 + m <= lastY * 12 + lastM) {
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const date = `${y}-${pad(m)}-${pad(Math.min(rule.day_of_month, lastDay))}`;
      if (date <= today) {
        rows.push({
          cost_id: `recurring-${rule.recurring_cost_id}-${y}-${pad(m)}`,
          position_id: rule.position_id ?? null,
          channel_id: null,
          cost_type: rule.cost_type,
          amount_krw: rule.amount_krw,
          cost_date: date,
          description: rule.description,
          recurring_cost_id: rule.recurring_cost_id,
        });
      }
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  });
  return rows;
}
