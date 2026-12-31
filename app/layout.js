import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata = {
  title: "채용 대시보드",
  description: "채용 퍼널·비용·속도·리텐션·평가를 한 곳에서 보는 채용 대시보드",
};

// 로그인 화면(/login, /auth/*)은 상단 내비게이션이 없어야 해서, 그 화면들을
// 감싸는 RoleProvider/AppShell은 app/(dashboard)/layout.js로 옮겼습니다.
export default function RootLayout({ children }) {
  return (
    <html lang="ko" className={GeistSans.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
