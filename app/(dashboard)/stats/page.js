import { fetchRealData } from "@/lib/data/fetch";
import { StatsPageClient } from "./StatsPageClient";

export default async function StatsPage() {
  const raw = await fetchRealData();
  return <StatsPageClient raw={raw} />;
}
