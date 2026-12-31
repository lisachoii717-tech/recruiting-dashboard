"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// 새 비용 항목 등록 — 어느 비용 항목(카테고리)에 속하는지, 어떤 플랫폼/거래처인지,
// 어느 포지션·누구를 뽑은 돈인지를 직접 지정할 수 있습니다. 환불이면 금액을 마이너스로
// 저장해서 합계·CPH에서 그만큼 빠지게 합니다. RLS가 관리자만 insert를 허용합니다.
export async function createCost({ category, description, positionId, amountKrw, costDate, isRefund, hiredName }) {
  const trimmedCategory = (category ?? "").trim();
  if (!trimmedCategory) throw new Error("비용 항목을 선택하거나 입력해주세요.");
  const amount = Math.abs(Number(amountKrw));
  if (!amount) throw new Error("금액을 입력해주세요.");
  if (!costDate) throw new Error("발생일을 입력해주세요.");

  const row = {
    position_id: positionId || null,
    cost_type: trimmedCategory,
    amount_krw: Math.round(amount) * (isRefund ? -1 : 1),
    cost_date: costDate,
    description: description?.trim() || null,
  };
  if (hiredName?.trim()) row.hired_name = hiredName.trim();

  const supabase = createClient();
  const { error } = await supabase.from("costs").insert(row);
  if (error) throw new Error(error.message);
  revalidateCostViews();
}

// 잘못 입력한 비용 항목 삭제. RLS가 관리자만 delete를 허용합니다.
export async function deleteCost(costId) {
  const supabase = createClient();
  const { error } = await supabase.from("costs").delete().eq("cost_id", costId);
  if (error) throw new Error(error.message);
  revalidateCostViews();
}

function revalidateCostViews() {
  revalidatePath("/cost");
  revalidatePath("/funnel");
  revalidatePath("/stats");
  revalidatePath("/");
}

function currentMonthStart() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  return `${today.slice(0, 7)}-01`;
}

// 매달 같은 날 나가는 고정 비용(예: 그리팅 구독료)을 규칙 한 줄로 등록합니다.
// startMonth는 "YYYY-MM" — 그 달부터 이번 달까지 결제일이 지난 달이 자동으로 비용에 잡힙니다.
export async function createRecurringCost({ category, description, positionId, amountKrw, dayOfMonth, startMonth }) {
  const trimmedCategory = (category ?? "").trim();
  if (!trimmedCategory) throw new Error("비용 항목을 선택하거나 입력해주세요.");
  const amount = Number(amountKrw);
  if (!amount || amount <= 0) throw new Error("매달 나가는 금액을 입력해주세요.");
  const day = Number(dayOfMonth);
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error("매달 결제일을 1~31 사이로 입력해주세요.");
  if (!/^\d{4}-\d{2}$/.test(startMonth ?? "")) throw new Error("시작 월을 선택해주세요.");

  const supabase = createClient();
  const { error } = await supabase.from("recurring_costs").insert({
    cost_type: trimmedCategory,
    description: description?.trim() || null,
    position_id: positionId || null,
    amount_krw: Math.round(amount),
    day_of_month: day,
    start_month: `${startMonth}-01`,
  });
  if (error) throw new Error(error.message);
  revalidateCostViews();
}

// 해지한 고정 비용 — 이번 달까지는 비용으로 남기고 다음 달부터 더 이상 잡히지 않게 합니다.
export async function stopRecurringCost(recurringCostId) {
  const supabase = createClient();
  const { error } = await supabase
    .from("recurring_costs")
    .update({ end_month: currentMonthStart() })
    .eq("recurring_cost_id", recurringCostId);
  if (error) throw new Error(error.message);
  revalidateCostViews();
}

// 잘못 등록한 고정 비용 — 지난 달들까지 포함해 전부 없앱니다.
export async function deleteRecurringCost(recurringCostId) {
  const supabase = createClient();
  const { error } = await supabase.from("recurring_costs").delete().eq("recurring_cost_id", recurringCostId);
  if (error) throw new Error(error.message);
  revalidateCostViews();
}
