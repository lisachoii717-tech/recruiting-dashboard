import { now as currentTime } from "@/lib/demo/mode";
import { fetchRealData } from "@/lib/data/fetch";
import { fetchRecruitingInterviews } from "@/lib/data/calendar";
import { FunnelPageClient } from "./FunnelPageClient";

export default async function FunnelPage() {
  const [raw, interviews] = await Promise.all([fetchRealData(), fetchRecruitingInterviews()]);
  const now = currentTime().toISOString();
  const pastInterviews = interviews ? interviews.filter((iv) => iv.start < now) : null;
  return <FunnelPageClient raw={raw} interviews={pastInterviews} />;
}
