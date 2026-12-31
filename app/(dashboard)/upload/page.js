import { fetchRealData } from "@/lib/data/fetch";
import { normalize } from "@/lib/data/compute";
import { createClient } from "@/lib/supabase/server";
import { IS_DEMO } from "@/lib/demo/mode";
import { batches as demoBatches } from "@/lib/demo/data";
import { UploadPageClient } from "./UploadPageClient";

export default async function UploadPage() {
  const raw = await fetchRealData();
  const { positions } = normalize(raw);
  if (IS_DEMO) return <UploadPageClient positions={positions} batches={demoBatches} />;

  const supabase = createClient();
  // 표가 아직 없으면(SQL 실행 전) 빈 기록으로 보여줍니다.
  const { data: batches } = await supabase
    .from("import_batches")
    .select("batch_id, sources, file_names, counts, created_by, created_at, undone_at")
    .order("created_at", { ascending: false })
    .limit(20);
  return <UploadPageClient positions={positions} batches={batches ?? []} />;
}
