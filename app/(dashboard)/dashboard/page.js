import { redirect } from "next/navigation";

// 예전 홈 주소입니다. 지금은 루트 경로("/")를 씁니다.
export default function DashboardPage() {
  redirect("/");
}
