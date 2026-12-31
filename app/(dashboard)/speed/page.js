import { redirect } from "next/navigation";

// 채용 속도는 채용 퍼널 탭과 내용이 겹쳐서 그쪽으로 합쳤습니다.
export default function SpeedPage() {
  redirect("/funnel");
}
