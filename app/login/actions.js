"use server";

import { createClient } from "@/lib/supabase/server";
import { isAllowedEmail } from "@/lib/auth/allowlist";

export async function sendMagicLink(prevState, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return { status: "error", message: "이메일 주소를 입력해주세요." };
  }

  if (!isAllowedEmail(email)) {
    return {
      status: "error",
      message: "접근 권한이 없는 계정입니다.",
    };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || ""}/auth/callback`,
    },
  });

  if (error) {
    console.error("[sendMagicLink]", error);
    return { status: "error", message: "로그인 링크 발송에 실패했습니다. 잠시 후 다시 시도해주세요." };
  }

  return { status: "sent", message: `${email}로 로그인 링크를 보냈습니다. 메일함을 확인해주세요.` };
}
