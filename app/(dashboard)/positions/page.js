import { fetchRealData } from "@/lib/data/fetch";
import { PositionsPageClient } from "./PositionsPageClient";

export default async function PositionsPage() {
  const raw = await fetchRealData();
  return <PositionsPageClient raw={raw} />;
}
