import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { isAllowedEmail } from "@/lib/auth/allowlist";
import { IS_DEMO } from "@/lib/demo/mode";

// 로그인했고 허용 목록에 있는 계정만 통과시킵니다. 세부 권한은 화면이 아니라
// Supabase RLS(데이터 레이어)에서 강제합니다.
export async function middleware(request) {
  // 데모에는 로그인이 없으므로 로그인 관련 주소는 홈으로 보냅니다.
  if (IS_DEMO) {
    return /^\/(login|auth)/.test(request.nextUrl.pathname)
      ? NextResponse.redirect(new URL("/", request.url), 303)
      : NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isLoginPage = pathname.startsWith("/login");
  const isAuthCallback = pathname.startsWith("/auth");

  const signedInAsAllowed = !!user && isAllowedEmail(user.email);

  function redirectWithCookies(url) {
    const redirectRes = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirectRes.cookies.set(c));
    return redirectRes;
  }

  if (!signedInAsAllowed && !isLoginPage && !isAuthCallback) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    if (user && !isAllowedEmail(user.email)) {
      url.searchParams.set("error", "not_allowed");
      await supabase.auth.signOut();
    }
    return redirectWithCookies(url);
  }

  if (signedInAsAllowed && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return redirectWithCookies(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
