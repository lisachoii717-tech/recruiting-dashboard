import { createClient } from "@/lib/supabase/server";
import { selectAll } from "@/lib/supabase/selectAll";
import { expandRecurringCosts } from "@/lib/data/recurringCosts";
import { IS_DEMO } from "@/lib/demo/mode";
import { raw as demoRaw } from "@/lib/demo/data";

// 서버 컴포넌트에서 한 번 호출해서 실데이터를 가져옵니다. Supabase RLS가 로그인한
// 사용자의 role(관리자/인터뷰어)에 따라 이미 행 단위로 걸러서 내려주기 때문에,
// 여기서는 그냥 받아온 그대로 씁니다 — 별도 권한 필터링 로직이 필요 없습니다.
export async function fetchRealData() {
  if (IS_DEMO) return demoRaw;

  const supabase = createClient();

  const [positionsRes, channelsRes, applicationsRes, stageEventsRes, costsRes, internHiresRes, employeesRes, recurringRes] =
    await Promise.all([
      supabase.from("positions").select("*"),
      supabase.from("channels").select("*"),
      selectAll(supabase, "applications", { orderBy: "application_id" }),
      supabase.from("stage_events").select("*"),
      supabase.from("costs").select("*"),
      supabase.from("intern_hires").select("*"),
      supabase.from("employees").select("*"),
      supabase.from("recurring_costs").select("*"),
    ]);

  // 반복 비용 규칙은 달마다 비용 행으로 펼쳐서 일반 비용과 합칩니다 — 그래야 합계·CPH·ROI·
  // 내보내기가 따로 손대지 않아도 전부 반영됩니다. (테이블이 아직 없으면 빈 목록)
  const recurringCosts = recurringRes.error ? [] : recurringRes.data ?? [];

  return {
    positions: positionsRes.data ?? [],
    channels: channelsRes.data ?? [],
    applications: applicationsRes.data ?? [],
    stageEvents: stageEventsRes.data ?? [],
    costs: [...(costsRes.data ?? []), ...expandRecurringCosts(recurringCosts)],
    recurringCosts,
    internHires: internHiresRes.data ?? [],
    employees: employeesRes.data ?? [],
  };
}
