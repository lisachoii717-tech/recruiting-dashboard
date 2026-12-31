// 실데이터(main 브랜치 Supabase) 스키마 기준 상수.
// applications.current_stage_key 값 체계는 Phase 1 목업(7단계)과 달리 6단계입니다
// (최종합격/오퍼수락이 OFFER 하나로 합쳐져 있습니다).
export const STAGE_ORDER = [
  { key: "APPLIED", label: "지원접수" },
  { key: "DOC_REVIEW", label: "서류합격" },
  { key: "INTERVIEW_1", label: "1차면접" },
  { key: "INTERVIEW_2", label: "2차면접" },
  { key: "OFFER", label: "오퍼" },
  { key: "HIRED", label: "입사" },
];
export const STAGE_RANK = Object.fromEntries(STAGE_ORDER.map((s, i) => [s.key, i]));

// positions.status 값 체계도 목업(채용중/보류/마감/취소)과 다릅니다.
// "완료"와 "마감"은 피플팀 기준으로 같은 의미라 "마감" 하나로 통일합니다.
export const CLOSED_POSITION_STATUSES = ["마감"];
export const POSITION_STATUS_OPTIONS = ["all", "진행중", "보류", "마감"];
export const POSITION_STATUS_SORT_ORDER = { 진행중: 0, 보류: 1, 마감: 2 };

// 불합격 사유는 rejection_reason 원문(형식적으로 체크된 경우가 많음) 대신,
// "어느 단계에서 떨어졌는지"를 기준으로 재분류합니다 (피플팀이 실제로 쓰던 기준).
// 노쇼/지원 취소는 이 단계별 분류와 별개로 원문에서 감지해 각자 자기 카테고리로 집계합니다.
// APPLIED는 서류 심사에서 바로 불합격한 사람(서류합격 단계까지 못 간 사람) 기준입니다 —
// current_stage_key가 "서류 불합격이면 APPLIED로 되돌린다"는 규칙과 짝을 맞춘 값입니다.
export const STAGE_REJECT_LABEL = {
  APPLIED: "기본 조건 미달", // 서류 불합격
  DOC_REVIEW: "서류합격 후 보류", // 서류는 통과했지만 면접 전/중 단계에서 정리된 경우
  INTERVIEW_1: "요구 역량 미달", // 1차 불합격
  INTERVIEW_2: "컬처핏 불일치", // 2차 불합격
  OFFER: "입사 거절", // 오퍼~입사 사이 드랍 — 조건 결렬뿐 아니라 다른 회사 선택 등 이유를 특정하지 않음
};

// 단계별 목표 리드타임(SLA) 대신, 채용 속도 KPI가 참고할 목표 Time-to-Fill(일).
// 회사 기준이 확정되면 이 값만 바꾸면 됩니다.
export const TARGET_TTF_DAYS = 35;

// positions.level(주니어/미들/시니어/경력직/경력무관)이 실제로 몇 년 차를 뜻하는지
// — 피플팀이 정리해준 기준값입니다. 회사 기준이 다르면 이 값만 바꾸면 됩니다.
export const LEVEL_YEAR_RANGE = {
  주니어: "0~3년",
  미들: "4~8년",
  시니어: "9년 이상",
  경력직: "3년 이상",
  경력무관: "무관",
};

// 인사 대시보드 조직도와 같은 부서 코드 — 포지션 부서는 이 중에서만 고르게 해서
// 변환 없이 조직도에 바로 붙게 합니다.
export const DEPARTMENT_CODES = ["CEO", "CEO STAFF", "OPS", "MKT", "PLN", "DEV", "BP", "HP", "GYM_A", "GYM_B"];

// 연봉 분석 등에서 쓰는 "경력" 필터의 표준 순서. 실데이터엔 "경력직"(3년 이상)이
// 별도 값으로 있지만 "미들"과 정의가 사실상 겹쳐서 미들에 합쳐서 봅니다. "경력무관"은
// 비교할 고정 연차가 없어 연봉 분석의 연차별 비교 대상에서는 제외합니다(포지션
// 전체 평균에는 계속 포함됩니다).
export const LEVEL_ORDER = ["주니어", "미들", "시니어"];
const LEVEL_GROUP_ALIAS = { 경력직: "미들" };
export function normalizeLevelGroup(level) {
  if (!level) return null;
  return LEVEL_GROUP_ALIAS[level] ?? level;
}

// 포지션×연차별 연봉 마지노선(만원, 예시 값) — 실제 평균 현재연봉과 대조해서
// 초과/여유를 판단하는 기준입니다. 값이 없는 포지션·연차는 비교하지 않습니다.
export const SALARY_CEILINGS = {
  "경영지원 매니저": { 미들: 4800 },
  "백엔드 개발자": { 주니어: 3600, 시니어: 7100 },
  "프로덕트 오너": { 미들: 5200 },
  "콘텐츠 디자이너": { 주니어: 3700 },
  "UI/UX 디자이너": { 미들: 4900 },
};
