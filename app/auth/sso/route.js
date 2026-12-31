import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifySsoToken } from "@/lib/auth/ssoToken";
import { isAllowedEmail } from "@/lib/auth/allowlist";

// 인사대시보드에서 이미 로그인한 사람이 채용대시보드로 넘어올 때 쓰는 통행증(SSO
// 토큰) 수신 엔드포인트입니다. 인사대시보드가 ?token=... 을 붙여서 이 주소로
// 보내주면, 토큰이 유효하고(서명·유효기간) 허용된 계정이면 로그인 화면 없이 바로
// 세션을 만들어 홈으로 보냅니다. 토큰이 없거나 잘못됐으면 평소처럼 로그인 화면으로
// 보냅니다 — 채용대시보드 주소로 직접 들어온 경우와 동일하게 처리됩니다.
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const token = searchParams.get("token");

  const verified = verifySsoToken(token);
  if (!verified || !isAllowedEmail(verified.email)) {
    return NextResponse.redirect(`${origin}/login`);
  }

  try {
    const admin = createAdminClient();
    const { data, error: generateError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: verified.email,
    });
    if (generateError || !data?.properties?.email_otp) {
      console.error("[auth/sso] generateLink 실패", generateError);
      return NextResponse.redirect(`${origin}/login?error=sso_failed`);
    }

    const supabase = createClient();
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: verified.email,
      token: data.properties.email_otp,
      type: "magiclink",
    });
    if (verifyError) {
      console.error("[auth/sso] verifyOtp 실패", verifyError);
      return NextResponse.redirect(`${origin}/login?error=sso_failed`);
    }

    return NextResponse.redirect(`${origin}/`);
  } catch (err) {
    console.error("[auth/sso]", err);
    return NextResponse.redirect(`${origin}/login?error=sso_failed`);
  }
}
