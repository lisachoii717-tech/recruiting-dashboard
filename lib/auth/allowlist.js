// 지원자·연봉처럼 민감한 데이터가 있어서 도메인 전체가 아니라 지정된 사람만 들어올 수 있습니다.
// 로그인 폼, 미들웨어, SSO가 모두 이 목록 하나만 보고 판단합니다. 목록이 비어 있으면 아무도 들어올 수 없습니다.
// DB 쪽 권한은 supabase/schema.sql의 allowed_emails 표가 따로 막습니다.
export const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isAllowedEmail(email) {
  return ALLOWED_EMAILS.includes(String(email || "").trim().toLowerCase());
}
