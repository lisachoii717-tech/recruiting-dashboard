import { fetchRealData } from "@/lib/data/fetch";
import { CostPageClient } from "./CostPageClient";

export default async function CostPage() {
  const raw = await fetchRealData();
  return <CostPageClient raw={raw} />;
}
