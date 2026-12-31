// 지원 포지션 표기가 플랫폼마다 다른 문제(백엔드/backend/벡엔드 등)를 흡수하기 위한
// 정규화 + 별칭 매칭 로직. 공백/대소문자/특수문자를 지운 값으로 비교합니다.
export function normalizePositionText(text) {
  if (!text) return "";
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

// positions: [{id, title}] (normalize()의 결과), aliases: position_aliases 테이블 원본 row 배열
// 매칭되는 포지션이 있으면 positionId를, 없으면 null을 돌려줍니다.
export function matchPositionByText(rawText, positions, aliases) {
  const normalized = normalizePositionText(rawText);
  if (!normalized) return null;

  const byTitle = positions.find((p) => normalizePositionText(p.title) === normalized);
  if (byTitle) return byTitle.id;

  const byAlias = aliases.find((a) => a.normalized_text === normalized);
  if (byAlias) return byAlias.position_id;

  return null;
}

const LEVEL_KEYWORDS = [
  { pattern: /경력무관/, level: "경력무관" },
  { pattern: /신입|주니어/, level: "주니어" },
  { pattern: /시니어/, level: "시니어" },
  { pattern: /미들/, level: "미들" },
];

// 새 포지션을 등록할 때 쓸 경력 레벨을 공고 제목에서 추측합니다. "(미들급)"처럼
// 레벨 단어가 있으면 그대로 쓰고, "(3년 이상)"처럼 숫자만 있으면 LEVEL_YEAR_RANGE
// 구간(주니어 0~2년, 미들 3~6년, 시니어 7년 이상) 기준으로 분류합니다.
export function guessLevelFromText(text) {
  if (!text) return null;
  for (const { pattern, level } of LEVEL_KEYWORDS) {
    if (pattern.test(text)) return level;
  }
  const match = text.match(/(\d+)\s*년/);
  if (match) {
    const years = Number(match[1]);
    if (years <= 2) return "주니어";
    if (years <= 6) return "미들";
    return "시니어";
  }
  if (/경력직/.test(text)) return "경력직";
  return null;
}

// 새 포지션 등록 폼의 포지션명 기본값 — "경영지원 매니저(미들급)"처럼 뒤에 붙은
// 괄호 안 경력 설명은 레벨 필드로 따로 빠지니 제목에서는 지웁니다.
export function stripLevelSuffix(text) {
  const stripped = (text ?? "").replace(/\(.*?\)/g, "").trim();
  return stripped || text || "";
}
