// 업로드 파일을 대시보드 데이터로 바꿀 때 쓰는 규칙 모음 — 브라우저(파일 읽기)와
// 서버(검사·반영) 양쪽에서 같이 씁니다.

export const SOURCES = ["원티드", "그룹바이", "리멤버", "그리팅", "연봉 설문", "인사 데이터"];
// 지원자를 새로 만들지 않고, 이미 있는 지원자의 연봉 정보만 채우는 파일
export const SURVEY_SOURCE = "연봉 설문";
// 지원자가 아니라 입사자(employees)를 갱신하는 파일
export const HR_SOURCE = "인사 데이터";

// 플랫폼 파일로 들어온 지원자가 연결되는 채널.
export const SOURCE_CHANNEL = { 원티드: "CH-WANTED", 그룹바이: "CH-GROUPBY", 리멤버: "CH-REMEMBER" };

// 새로 만드는 지원자 ID 앞머리 — 어느 파일에서 처음 들어왔는지 알 수 있게 합니다.
export const SOURCE_ID_PREFIX = { 원티드: "WANTED", 그룹바이: "GROUPBY", 리멤버: "REMEMBER", 그리팅: "GREETING" };

// 그리팅의 "지원경로" 값 → 채널. 원티드·그룹바이·리멤버로 지원한 사람이 면접 단계부터
// 그리팅으로 넘어오는 경우가 많아서, 이 값으로 원래 플랫폼 기록을 찾아 이어 붙입니다.
const GREETING_PATH_CHANNEL = {
  원티드: "CH-WANTED",
  "wanted.co.kr": "CH-WANTED",
  그룹바이: "CH-GROUPBY",
  리멤버: "CH-REMEMBER",
  "회사 채용사이트(자사 홈페이지)": "CH-COMPANY",
  "careers.example.com": "CH-DIRECT",
  직접등록: "CH-DIRECT",
  "cafe.naver.com": "CH-COMMUNITY",
  "온라인 커뮤니티/카페": "CH-COMMUNITY",
  사람인: "CH-SARAMIN",
  잡코리아: "CH-JOBKOREA",
  "지인 추천": "CH-REFERRAL",
  "임직원 추천": "CH-REFERRAL",
  잡플래닛: "CH-JOBPLANET",
};
// 출처를 특정할 수 없는 값 — 따로 알리지 않고 "기타"로 둡니다.
const GREETING_PATH_OTHER = new Set(["알수없음", "google.com", "naver.com", "search.naver.com"]);
export const GREETING_TEST_PATH = "테스트";
export const FALLBACK_CHANNEL = "CH-OTHER";

export function greetingPathChannel(path) {
  const p = (path ?? "").trim();
  if (GREETING_PATH_CHANNEL[p]) return { channelId: GREETING_PATH_CHANNEL[p], known: true };
  return { channelId: FALLBACK_CHANNEL, known: GREETING_PATH_OTHER.has(p) || !p };
}

// ── 진행 단계 ────────────────────────────────────────────
// 단계 하나 + 결과(진행 중/불합격/지원 취소/합격)를 "APPLIED|active"처럼 묶어서 표현합니다.
// current_stage_key는 "어디까지 통과했는지"를 뜻해요 — 서류에서 떨어진 사람은
// 서류합격(DOC_REVIEW)이 아니라 지원접수(APPLIED)에 머뭅니다.
export const RESULT_OPTIONS = [
  { value: "APPLIED|active", label: "지원접수 · 진행 중" },
  { value: "DOC_REVIEW|active", label: "서류합격 · 진행 중" },
  { value: "INTERVIEW_1|active", label: "1차면접 단계" },
  { value: "INTERVIEW_2|active", label: "2차면접 단계" },
  { value: "OFFER|active", label: "오퍼 단계" },
  { value: "HIRED|hired", label: "최종 합격" },
  { value: "APPLIED|rejected", label: "서류 불합격" },
  { value: "APPLIED|withdrawn", label: "지원 취소" },
];
// 그리팅·원티드는 결과(불합격 등)가 다른 칸에 따로 있어서, 단계 이름은 단계만 고르면 됩니다.
export const STAGE_ONLY_SOURCES = new Set(["그리팅", "원티드"]);
export function resultOptionsFor(source) {
  return STAGE_ONLY_SOURCES.has(source)
    ? RESULT_OPTIONS.filter((o) => o.value.endsWith("|active") || o.value === "HIRED|hired")
    : RESULT_OPTIONS;
}

export function normalizeLabel(s) {
  return String(s ?? "").replace(/\s+/g, "").toLowerCase();
}

// 지금까지 실제 파일에서 본 단계 이름. 처음 보는 이름은 검사 화면에서 한 번만 골라주면
// stage_aliases 테이블에 저장돼 다음부터 자동으로 인식합니다.
const BUILT_IN_STAGE_LABELS = {
  그리팅: {
    지원접수: "APPLIED|active",
    지원서제출: "APPLIED|active",
    서류검토: "APPLIED|active",
    서류검토중: "APPLIED|active",
    서류합격: "DOC_REVIEW|active",
    실무자면접: "INTERVIEW_1|active",
    실기인터뷰: "INTERVIEW_1|active",
    "1차면접": "INTERVIEW_1|active",
    컬쳐핏인터뷰: "INTERVIEW_2|active",
    컬처핏인터뷰: "INTERVIEW_2|active",
    임원면접: "INTERVIEW_2|active",
    "2차면접": "INTERVIEW_2|active",
    처우협의: "OFFER|active",
    입사제안: "OFFER|active",
    입사: "HIRED|hired",
    최종합격: "HIRED|hired",
  },
  원티드: {
    지원서접수: "APPLIED|active",
    서류통과: "DOC_REVIEW|active",
    최종합격: "HIRED|hired",
  },
  그룹바이: {
    "": "APPLIED|active",
    지원완료: "APPLIED|active",
    불합격: "APPLIED|rejected",
    지원취소: "APPLIED|withdrawn",
    서류합격: "DOC_REVIEW|active",
    합격: "HIRED|hired",
    최종합격: "HIRED|hired",
  },
  리멤버: {
    지원접수: "APPLIED|active",
    불합격: "APPLIED|rejected",
    지원취소: "APPLIED|withdrawn",
    서류합격: "DOC_REVIEW|active",
    최종합격: "HIRED|hired",
  },
};

// stageAliases: stage_aliases 테이블 행 배열 ({source, normalized_label, result})
export function resolveStageLabel(source, label, stageAliases = []) {
  const n = normalizeLabel(label);
  const saved = stageAliases.find((a) => a.source === source && a.normalized_label === n);
  if (saved) return saved.result;
  return BUILT_IN_STAGE_LABELS[source]?.[n] ?? null;
}

export function splitResult(result) {
  const [stageKey, outcome] = String(result).split("|");
  return { stageKey, outcome };
}

// ── 공통 정리 함수 ─────────────────────────────────────────
export function normalizeName(s) {
  return String(s ?? "").replace(/\s+/g, "").trim();
}

// "2026-09-14 13:21", "2026.09.14", "2026/9/14" → "2026-09-14" (또는 시간까지)
export function toDateTime(v) {
  if (v == null || v === "") return null;
  const s = String(v).trim();
  // 구글폼처럼 "2026. 7. 3"으로 점 뒤에 띄어쓰기가 있는 형식도 받습니다.
  const m = s.match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})(?:[ T.]+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const date = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return m[4] != null ? `${date} ${m[4].padStart(2, "0")}:${m[5]}` : date;
}

export function toDateOnly(v) {
  const dt = toDateTime(v);
  return dt ? dt.slice(0, 10) : null;
}

// "4,200만원", "6000만원~성과급 20%" → "4200". 숫자가 없으면 null.
export function salaryText(v) {
  if (v == null) return null;
  const m = String(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  return m ? String(Number(m[0])) : null;
}

// 설문처럼 자유롭게 적은 연봉을 만원 단위 숫자로 — "계약: 8100만 원, 주거지원: 450만 원" → 8100,
// "1억 2천" → 12000, "48,000,000원" → 4800, "4800이상" → 4800. "10~15% 상승", "협의"처럼
// 금액이 없으면 null. 여러 금액이 있으면 맨 앞(보통 계약 연봉)을 씁니다.
export function manwonFromText(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v >= 1e6 ? Math.round(v / 1e4) : v >= 100 ? Math.round(v) : null;
  const s = String(v).replace(/,/g, "");
  const eok = s.match(/(\d+(?:\.\d+)?)\s*억(?:\s*(\d+)\s*천)?(?:\s*(\d+)\s*만)?/);
  if (eok) return Math.round(Number(eok[1]) * 10000 + Number(eok[2] ?? 0) * 1000 + Number(eok[3] ?? 0));
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(%|퍼센트|만|원)?/g)) {
    const n = Number(m[1]);
    const unit = m[2];
    if (unit === "%" || unit === "퍼센트") continue;
    const monthly = s.slice(Math.max(0, m.index - 3), m.index).includes("월");
    if (unit === "만") return Math.round(monthly ? n * 12 : n);
    if (n >= 1e6) return Math.round(n / 1e4);
    if (n >= 1000) return Math.round(n);
  }
  return null;
}
