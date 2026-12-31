import { interviewerInfo } from "@/lib/data/interviewers";
import { IS_DEMO } from "@/lib/demo/mode";
import { interviews as demoInterviews } from "@/lib/demo/data";

// 구글 "👫 채용" 캘린더(iCal 비공개 주소)에서 인터뷰 일정만 골라냅니다.
// 홈의 "다가오는 면접 일정"과 채용 퍼널의 "인터뷰 투입시간"이 이 하나를 같이 씁니다.
// 구글 호출을 매 요청마다 하지 않도록 10분 캐시합니다.
const REVALIDATE_SECONDS = 600;

// 제목에 이 단어가 있으면 인터뷰로 봅니다("커피챗 준비" 같은 내부 준비 일정은 제외).
const INTERVIEW_TITLE = /인터뷰|커피챗|콜챗/;
const NOT_INTERVIEW_TITLE = /준비/;

const ROUND_RULES = [
  [/1\s*\+\s*2차/, "1+2차"],
  [/1차/, "1차"],
  [/2차/, "2차"],
  [/컬[쳐처]핏/, "컬처핏"],
  [/커피챗|콜챗/, "커피챗"],
  [/전화/, "전화"],
];

// 캘린더 제목의 포지션 표기(백엔드/백엔드 개발자, PO, PD 등)를 대시보드 포지션명으로 묶습니다.
const POSITION_RULES = [
  [/백엔드|back\s*end/i, "백엔드 개발자"],
  [/프론트/, "프론트엔드 개발자"],
  [/\bPO\b|프로덕트\s*오너/i, "프로덕트 오너"],
  [/\bPD\b|프로덕트\s*디자이너/i, "프로덕트 디자이너"],
  [/UI\s*\/?\s*UX|UX\s*\/?\s*UI/i, "UI/UX 디자이너"],
  [/콘텐츠|컨텐츠/, "콘텐츠 디자이너"],
  [/\bAT\b|의무\s*트레이너/i, "의무 트레이너(AT)"],
  [/코치/, "코치"],
  [/파이낸스|경영지원|회계/, "경영지원 매니저"],
  [/피플|\bHR\b/i, "HR·피플 매니저"],
  [/브랜드|\bBM\b/i, "브랜드 매니저"],
  [/데이터/, "데이터 분석가"],
  [/CEO|일본/i, "CEO Staff"],
  [/세일즈/, "세일즈 매니저"],
  [/오퍼레이션/, "오퍼레이션"],
  [/인턴|일경험|청년일자리/, "인턴(지원사업)"],
  [/마케팅|마케터|\bMD\b/i, "마케팅"],
];

function unescapeText(s) {
  return (s ?? "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
}

function parseUtc(value) {
  const m = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
}

function parseTitle(title) {
  const body = title.replace(/^\s*\[[^\]]*\]\s*/, "");
  const round = ROUND_RULES.find(([re]) => re.test(title))?.[1] ?? "인터뷰";
  const nameMatches = [...body.matchAll(/([가-힣]{2,4}|[A-Za-z]+(?:\s[A-Za-z]+)?)\s*님/g)];
  const candidate = nameMatches.length ? nameMatches[nameMatches.length - 1][1] : null;
  const positionRaw = body
    .replace(/([가-힣]{2,4}|[A-Za-z]+(?:\s[A-Za-z]+)?)\s*님/g, " ")
    .replace(/1\s*\+\s*2차|[12]차|비대면|컬[쳐처]핏|전화|채용|인터뷰|커피챗|콜챗|실기|\+/g, " ")
    .replace(/[_\-·]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const position = POSITION_RULES.find(([re]) => re.test(positionRaw))?.[1] ?? (positionRaw || "포지션 미기재");
  return { round, candidate, position };
}

export function parseRecruitingIcs(ics) {
  const unfolded = ics.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").replace(/\r/g, "");
  return unfolded
    .split("BEGIN:VEVENT")
    .slice(1)
    .map((block) => {
      const lines = block.split("END:VEVENT")[0].split("\n").filter(Boolean);
      const value = (key) => {
        const line = lines.find((l) => l.startsWith(`${key}:`) || l.startsWith(`${key};`));
        return line ? line.slice(line.indexOf(":") + 1) : null;
      };
      const title = unescapeText(value("SUMMARY"));
      const start = parseUtc(value("DTSTART"));
      const end = parseUtc(value("DTEND"));
      if (!start || !end || !INTERVIEW_TITLE.test(title) || NOT_INTERVIEW_TITLE.test(title)) return null;

      // 회의실(resource 캘린더)과 "불참"으로 답한 사람은 면접관에서 뺍니다.
      const interviewers = lines
        .filter((l) => l.startsWith("ATTENDEE"))
        .filter((l) => !/resource\.calendar\.google\.com/.test(l) && !/PARTSTAT=DECLINED/.test(l))
        .map((l) => l.slice(l.toLowerCase().lastIndexOf("mailto:") + 7).trim().toLowerCase())
        .filter(Boolean);

      return {
        id: value("UID") ?? `${title}-${start.toISOString()}`,
        title,
        start: start.toISOString(),
        end: end.toISOString(),
        hours: Math.round(((end - start) / 3600000) * 100) / 100,
        ...parseTitle(title),
        interviewers: interviewers.map((email) => ({ email, ...interviewerInfo(email) })),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.start.localeCompare(b.start));
}

// 캘린더 주소가 없거나 구글 응답이 실패하면 null — 화면에서 "캘린더 연결 전"으로 보여줍니다.
export async function fetchRecruitingInterviews() {
  if (IS_DEMO) return demoInterviews;
  const url = process.env.RECRUITING_CALENDAR_ICS_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) {
      console.error("[fetchRecruitingInterviews]", res.status);
      return null;
    }
    return parseRecruitingIcs(await res.text());
  } catch (err) {
    console.error("[fetchRecruitingInterviews]", err);
    return null;
  }
}
