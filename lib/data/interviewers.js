// 구글 캘린더 참석자는 이메일로만 들어오기 때문에, 화면에 보여줄 이름·부서·리더 여부를 여기서 붙입니다.
// 목록에 없는 사람은 이메일 앞부분으로 표시됩니다. (아래는 예시)
const INTERVIEWERS = {
  "leader.a@example.com": { name: "리더 A", dept: "DEV", leader: true },
  "member.d@example.com": { name: "팀원 D", dept: "DEV" },
};

export function interviewerInfo(email) {
  const key = String(email || "").toLowerCase();
  const known = INTERVIEWERS[key];
  return { name: known?.name ?? key.split("@")[0], dept: known?.dept ?? null, leader: !!known?.leader };
}

export function interviewerName(email) {
  return interviewerInfo(email).name;
}
