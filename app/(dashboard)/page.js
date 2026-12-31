import { now as currentTime } from "@/lib/demo/mode";
import { fetchRealData } from "@/lib/data/fetch";
import { fetchRecruitingInterviews } from "@/lib/data/calendar";
import { HomePageClient } from "./HomePageClient";

const UPCOMING_WINDOW_DAYS = 14;
const LOAD_WINDOW_DAYS = 90;

export default async function HomePage() {
  const [raw, interviews] = await Promise.all([fetchRealData(), fetchRecruitingInterviews()]);
  const now = currentTime().getTime();
  const until = now + UPCOMING_WINDOW_DAYS * 86400000;
  const since = now - LOAD_WINDOW_DAYS * 86400000;

  const upcomingInterviews = interviews
    ? interviews.filter((iv) => {
        const t = new Date(iv.start).getTime();
        return t >= now && t < until;
      })
    : null;

  // 점검 신호용 — 최근 90일 인터뷰에서 면접관 투입시간 중 리더가 쓴 비중.
  const recent = (interviews ?? []).filter((iv) => {
    const t = new Date(iv.start).getTime();
    return t >= since && t < now;
  });
  const interviewLoad = interviews
    ? {
        windowDays: LOAD_WINDOW_DAYS,
        count: recent.length,
        personHours: recent.reduce((s, iv) => s + iv.hours * Math.max(iv.interviewers.length, 1), 0),
        leaderHours: recent.reduce((s, iv) => s + iv.hours * iv.interviewers.filter((i) => i.leader).length, 0),
      }
    : null;

  return (
    <HomePageClient
      raw={raw}
      upcomingInterviews={upcomingInterviews}
      upcomingWindowDays={UPCOMING_WINDOW_DAYS}
      interviewLoad={interviewLoad}
    />
  );
}
