// 데모용 가상 데이터 — 이름·연봉·비용은 모두 난수로 만든 값이고 실제 사람이나 회사와 관계없습니다.
import { DEMO_NOW } from "./mode";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const T0 = Date.parse(DEMO_NOW.slice(0, 10));
const iso = (d) => new Date(T0 - d * 86400000).toISOString().slice(0, 10);
const SUR = "김이박최정강조윤장임한오서신권황안송류홍".split("");
const G1 = "가나다라마바사아자하".split(""), G2 = "람온솔별빛결찬봄률윤".split("");
const used = new Set();
const nm = () => { let n; do n = pick(SUR) + pick(G1) + pick(G2); while (used.has(n)); used.add(n); return n; };
const P = (id, n, dep, lv, open, st, extra = {}) => ({ position_id: id, position_name: n, department: dep, level: lv, employment_type: "정규직", recruitment_type: "정기채용", headcount: 1, open_date: iso(open), close_date: st === "마감" ? iso(extra.close ?? 30) : null, status: st, is_urgent: !!extra.urgent, notion_url: null, job_description: null });
const positions = [
  P("P1", "백엔드 개발자", "DEV", "주니어", 74, "진행중", { urgent: true }), P("P2", "백엔드 개발자", "DEV", "시니어", 48, "진행중"),
  P("P3", "프로덕트 오너", "PLN", "미들", 61, "마감", { close: 20 }), P("P4", "UI/UX 디자이너", "PLN", "미들", 39, "진행중"),
  P("P5", "브랜드 매니저", "MKT", "미들", 22, "진행중", { urgent: true }), P("P6", "콘텐츠 디자이너", "MKT", "주니어", 57, "마감", { close: 12 }),
  P("P7", "경영지원 매니저", "OPS", "미들", 120, "마감", { close: 70 }), { ...P("P8", "트레이너", "HP", "경력무관", 400, "진행중"), recruitment_type: "상시채용", headcount: null },
];
const channels = [["CH-WANTED", "Wanted"], ["CH-REMEMBER", "Remember"], ["CH-GROUPBY", "GroupBy"], ["CH-COMPANY", "Company"], ["CH-REFERRAL", "Referral"], ["CH-OTHER", "Other"]].map(([channel_id, channel_name]) => ({ channel_id, channel_name }));
const PRE = { "CH-WANTED": "WANTED", "CH-REMEMBER": "REMEMBER", "CH-GROUPBY": "GROUPBY" };
const vol = { P1: 96, P2: 58, P3: 44, P4: 52, P5: 31, P6: 47, P7: 63, P8: 29 };
const hires = { P3: 1, P6: 1, P7: 2, P8: 1 };
const applications = [];
for (const p of positions) {
  const openD = (T0 - Date.parse(p.open_date)) / 86400000, closeD = p.close_date ? (T0 - Date.parse(p.close_date)) / 86400000 : 0;
  let h = hires[p.position_id] ?? 0;
  const span = Math.min(openD, 270);
  for (let i = 0; i < vol[p.position_id]; i++) {
    const ago = Math.round(closeD + rnd() * (span - closeD)), r = rnd();
    let stage = r < 0.72 ? "APPLIED" : r < 0.82 ? "DOC_REVIEW" : r < 0.93 ? "INTERVIEW_1" : r < 0.98 ? "INTERVIEW_2" : "OFFER";
    const ch = pick(["CH-WANTED", "CH-WANTED", "CH-WANTED", "CH-REMEMBER", "CH-REMEMBER", "CH-GROUPBY", "CH-COMPANY", "CH-COMPANY", "CH-REFERRAL", "CH-OTHER"]);
    const active = p.status === "진행중" && ago < 14 && rnd() < 0.75;
    const hired = h > 0 && i % 9 === 4; if (hired) { h--; stage = "HIRED"; }
    const base = { 주니어: 3500, 미들: 4700, 시니어: 6800, 경력무관: 3300 }[p.level];
    const cur = Math.round((base * (0.8 + rnd() * 0.45)) / 50) * 50;
    applications.push({ application_id: `${PRE[ch] ?? "GREETING"}-${String(applications.length + 1).padStart(4, "0")}`, candidate_name: nm(), position_id: p.position_id, channel_id: ch, applied_at: iso(ago), current_stage_key: stage, application_status: hired ? "합격" : active ? "진행중" : "불합격", hire_date: hired ? iso(Math.max(closeD - 4, 6)) : null, rejected_at: hired || active ? null : iso(Math.max(ago - 6, 0)), rejection_reason: !hired && !active && rnd() < 0.1 ? "지원 취소" : null, previous_salary_manwon: rnd() < 0.45 ? String(cur) : null, desired_salary_manwon: rnd() < 0.4 ? String(Math.round((cur * 1.1) / 50) * 50) : null, available_date: null, candidate_level: null, source_key: null, greeting_id: null });
  }
}
const E = (plat, dep, role, start, exit) => ({ employee_id: `S-${start}-${role}`, name: nm(), department: dep, role_title: role, hire_platform: plat, hire_date: iso(start), exit_date: exit ? iso(exit) : null, employment_status: exit ? "퇴사" : "재직중", notes: null });
const employees = [E("사내추천", "HP", "트레이너", 1010), E("사내추천", "DEV", "프론트엔드 개발자", 820), E("사내추천", "OPS", "총무 매니저", 590), E("원티드", "PLN", "기획자", 900, 640), E("원티드", "DEV", "백엔드 개발자", 700), E("원티드", "MKT", "마케터", 520, 330), E("원티드", "PLN", "콘텐츠 디자이너", 11), E("그리팅", "HP", "트레이너", 760), E("그리팅", "HP", "트레이너", 300), E("그리팅", "DEV", "데이터 분석가", 430, 210), E("리멤버", "PLN", "프로덕트 오너", 18), E("리멤버", "OPS", "경영지원 매니저", 66), E("그룹바이", "OPS", "경영지원 매니저", 72), E("인턴지원사업", "MKT", "마케팅 인턴", 44), E("인턴지원사업", "OPS", "운영 인턴", 98)];
const C = (cost_type, description, amt, ago, pid) => ({ cost_id: `c${ago}${description}`, position_id: pid ?? null, cost_type, description, amount_krw: amt * 10000, cost_date: iso(ago), hired_name: null });
const monthly = Array.from({ length: 9 }, (_, i) => ({ cost_id: `r${i}`, cost_type: "그리팅 구독료", description: "그리팅", amount_krw: 200000, cost_date: `2026-0${i + 1}-20`, position_id: null, recurring_cost_id: "r" }));
const costs = [...monthly, C("플랫폼 수수료", "원티드", 350, 11, "P6"), C("플랫폼 수수료", "리멤버", 300, 18, "P3"), C("플랫폼 수수료", "그룹바이", 250, 72, "P7"), C("플랫폼 수수료", "리멤버", 280, 66, "P7"), C("플랫폼 수수료", "원티드", 120, 150, "P7"), C("추천 보너스", "사내추천", 100, 200, "P8")];
export const raw = { positions, channels, applications, stageEvents: [], costs, recurringCosts: [], internHires: [], employees };
const LEAD = [{ name: "리더 A", dept: "DEV", leader: true }, { name: "리더 B", dept: "PLN", leader: true }, { name: "리더 C", dept: "MKT", leader: true }], MEM = [{ name: "팀원 D", dept: "DEV" }, { name: "팀원 E", dept: "OPS" }, { name: "팀원 F", dept: "PLN" }];
export const interviews = Array.from({ length: 34 }, (_, i) => { const day = -9 + i * 2.6, s = T0 - Math.round(day) * 86400000 + (5 + (i % 4)) * 3600000, h = pick([0.5, 1, 1, 1.5]); const round = pick(["1차", "1차", "2차", "커피챗"]), position = pick(["백엔드 개발자", "UI/UX 디자이너", "브랜드 매니저", "콘텐츠 디자이너", "프로덕트 오너"]); return { id: "i" + i, title: `${position} ${round} 인터뷰`, start: new Date(s).toISOString(), end: new Date(s + h * 3600000).toISOString(), hours: h, round, candidate: nm(), position, interviewers: [LEAD[i % 3], MEM[(i * 2) % 3]].map((x) => ({ email: x.name, leader: false, ...x })) }; }).sort((a, b) => a.start.localeCompare(b.start));

// 데이터 관리 검사 화면용 — 실제 buildImportPlan에 넣습니다.
const row = (o) => ({ name: null, positionText: null, postingId: null, appliedAt: null, stageLabel: "", outcome: null, rejectedAt: null, hireDate: null, rejectionReason: null, currentSalary: null, desiredSalary: null, availableDate: null, originPath: null, greetingId: null, sourceKey: null, ...o });
const mk = (src, file, a, i, o = {}) => row({ source: src, fileName: file, where: `${i + 2}행`, rowId: `${src}-${i}`, name: a.candidate_name, positionText: positions.find((p) => p.position_id === a.position_id).position_name, postingId: a.position_id, appliedAt: a.applied_at, stageLabel: { 원티드: "지원서 접수", 그리팅: "지원 접수", 리멤버: "불합격" }[src], outcome: a.application_status === "불합격" ? "rejected" : a.hire_date ? "hired" : "active", rejectedAt: a.rejected_at, hireDate: a.hire_date, sourceKey: src === "그리팅" ? null : `${src}:${a.application_id}`, greetingId: src === "그리팅" ? a.application_id : null, originPath: src === "그리팅" ? "회사 채용사이트(자사 홈페이지)" : null, ...o });
const simple = (ch) => applications.filter((a) => a.channel_id === ch && a.current_stage_key === "APPLIED" && a.rejection_reason == null);
const W = "원티드_지원자.xlsx", GR = "그리팅_지원자정보.xlsx", R = "리멤버_백엔드 개발자.xlsx";
const w = simple("CH-WANTED").map((a, i) => mk("원티드", W, a, i));
w.filter((r) => r.outcome === "active").slice(0, 3).forEach((r) => Object.assign(r, { outcome: "rejected", rejectedAt: iso(1) }));
for (let i = 0; i < 4; i++) w.push(mk("원티드", W, { application_id: "n" + i, candidate_name: nm(), position_id: ["P1", "P2", "P5", "P4"][i], applied_at: iso(i + 1), application_status: "진행중" }, 500 + i));
for (let i = 0; i < 2; i++) w.push(mk("원티드", W, { application_id: "u" + i, candidate_name: nm(), position_id: "P5", applied_at: iso(i + 1), application_status: "진행중" }, 600 + i, { postingId: null, positionText: "[경력] BM | 5년 이상" }));
const g = simple("CH-COMPANY").map((a, i) => mk("그리팅", GR, a, i));
g.filter((r) => r.outcome === "active").slice(0, 2).forEach((r) => (r.stageLabel = "실무자 면접"));
const rm = simple("CH-REMEMBER").filter((a) => a.application_status === "불합격").map((a, i) => mk("리멤버", R, a, i, { outcome: null }));
export const sampleFiles = [{ id: 1, name: W, source: "원티드", detail: "시트 9개", rows: w }, { id: 2, name: GR, source: "그리팅", detail: null, rows: g }, { id: 3, name: R, source: "리멤버", detail: "백엔드 개발자", rows: rm }];
export const importContext = { positions, positionAliases: [], stageAliases: [], channels, applications, employees: [] };
const at = (d) => new Date(T0 - d * 86400000 + 3600000).toISOString();
export const batches = [{ batch_id: "b1", sources: ["원티드", "그리팅"], counts: { insert: 11, update: 6 }, created_by: null, created_at: at(6), undone_at: null }, { batch_id: "b2", sources: ["리멤버", "그룹바이"], counts: { insert: 23, update: 4 }, created_by: null, created_at: at(16), undone_at: null }];
