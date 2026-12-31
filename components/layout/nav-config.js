// 피플팀이 정한 탭 순서. 구분선이 필요하면 { type: "divider" }를 원하는 위치에 넣으면 됩니다.
export const NAV_ITEMS = [
  { type: "link", href: "/", label: "홈" },
  { type: "link", href: "/positions", label: "채용 포지션" },
  { type: "link", href: "/cost", label: "채용 비용" },
  { type: "link", href: "/funnel", label: "채용 퍼널" },
  { type: "link", href: "/stats", label: "채용 통계" },
  { type: "link", href: "/upload", label: "데이터 관리" },
];

// 근속·부서별 인원·퇴사율 같은 구성원 현황은 인사 대시보드가 담당합니다.
// 주소를 설정하지 않으면 상단의 "인사 대시보드 열기" 버튼이 보이지 않습니다.
export const PEOPLE_DASHBOARD_URL = process.env.NEXT_PUBLIC_PEOPLE_DASHBOARD_URL || null;
