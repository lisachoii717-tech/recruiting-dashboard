import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// service role 키를 쓰는 관리자 클라이언트 — RLS를 무시하므로 서버 전용 코드에서만,
// 그것도 SSO 핸드오프처럼 반드시 필요한 곳에서만 써야 합니다. 절대 클라이언트
// 컴포넌트나 NEXT_PUBLIC_* 환경변수로 노출하면 안 됩니다.
export function createAdminClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
