import { AppShell } from "@/components/layout/AppShell";

// 로그인·인증 라우트(/login, /auth/*)는 이 레이아웃 밖에 있어 상단 내비게이션 없이
// 렌더링되고, 그 외 실제 대시보드 화면들만 여기서 AppShell로 감쌉니다.
export default function DashboardGroupLayout({ children }) {
  return <AppShell>{children}</AppShell>;
}
