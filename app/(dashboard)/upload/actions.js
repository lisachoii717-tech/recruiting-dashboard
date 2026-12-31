"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { selectAll } from "@/lib/supabase/selectAll";
import { IS_DEMO } from "@/lib/demo/mode";
import { importContext } from "@/lib/demo/data";
import { buildImportPlan } from "@/lib/import/plan";
import { SOURCE_ID_PREFIX, normalizeLabel } from "@/lib/import/rules";

const NEEDS_SQL =
  "업로드 기능을 쓰려면 Supabase SQL Editor에서 supabase/schema.sql을 먼저 실행해주세요.";
const CHUNK = 300;

// 새 포지션 별칭 등록 — 이미 등록된 표기(normalized_text 중복)면 조용히 무시합니다.
export async function saveAlias(positionId, aliasText) {
  const trimmed = (aliasText ?? "").trim();
  if (!trimmed) return;
  const supabase = createClient();
  const { error } = await supabase.from("position_aliases").insert({ position_id: positionId, alias_text: trimmed });
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath("/upload");
}

// 처음 보는 단계 이름이 무슨 뜻인지 한 번 고르면 다음 업로드부터 자동으로 인식합니다.
export async function saveStageAlias(source, label, result) {
  const supabase = createClient();
  const { error } = await supabase
    .from("stage_aliases")
    .upsert({ source, label: label ?? "", result }, { onConflict: "source,normalized_label" });
  if (error) throw new Error(error.message);
  revalidatePath("/upload");
}

async function loadContext() {
  if (IS_DEMO) return importContext;
  const supabase = createClient();
  const [positions, positionAliases, stageAliases, channels, applications, employees] = await Promise.all([
    supabase.from("positions").select("position_id, position_name, level, department"),
    supabase.from("position_aliases").select("position_id, alias_text"),
    supabase.from("stage_aliases").select("source, label, normalized_label, result"),
    supabase.from("channels").select("channel_id"),
    selectAll(supabase, "applications", { orderBy: "application_id" }),
    supabase.from("employees").select("*"),
  ]);
  if (stageAliases.error || applications.error?.message?.includes("source_key")) return { needsSql: true };
  for (const r of [positions, positionAliases, channels, applications, employees]) if (r.error) throw new Error(r.error.message);
  if (applications.data.length && !("source_key" in applications.data[0])) return { needsSql: true };
  if (employees.data.length && !("employee_no" in employees.data[0])) return { needsSql: true };
  return {
    positions: positions.data,
    positionAliases: positionAliases.data,
    // DB의 정규화(공백 제거·소문자)와 화면 쪽 정규화를 똑같이 맞춰 씁니다.
    stageAliases: stageAliases.data.map((a) => ({ ...a, normalized_label: normalizeLabel(a.label) })),
    channels: channels.data,
    applications: applications.data,
    employees: employees.data,
  };
}

// 검사만 합니다(아무것도 저장하지 않음). 화면에 보여줄 결과에서 실제 저장용 값은 뺍니다.
export async function previewImport(rows, decisions) {
  const ctx = await loadContext();
  if (ctx.needsSql) return { error: NEEDS_SQL };
  const { writes, ...plan } = buildImportPlan(rows, ctx, decisions);
  return { plan };
}

// 검사 결과 그대로 반영합니다. 반영 직전에 다시 한 번 같은 검사를 돌려서, 그사이 다른
// 사람이 데이터를 바꿨더라도 지금 DB 기준으로 반영되게 합니다.
export async function commitImport(rows, decisions, fileNames) {
  const supabase = createClient();
  const ctx = await loadContext();
  if (ctx.needsSql) throw new Error(NEEDS_SQL);
  const { counts, writes } = buildImportPlan(rows, ctx, decisions);
  if (counts.review > 0) throw new Error(`확인이 필요한 항목이 ${counts.review}건 남아 있어요.`);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const bySource = {};
  rows.forEach((r) => (bySource[r.source] = (bySource[r.source] ?? 0) + 1));
  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({
      sources: Object.keys(bySource),
      file_names: fileNames,
      counts: { ...counts, rowsBySource: bySource },
      created_by: user?.email ?? null,
    })
    .select("batch_id")
    .single();
  if (batchError) throw new Error(batchError.message);
  const batchId = batch.batch_id;

  // 새 지원자 ID: WANTED-261001a1b2-001 처럼 출처·날짜·업로드 번호를 담습니다.
  const tag = `${new Date().toISOString().slice(2, 10).replace(/-/g, "")}${batchId.slice(0, 4)}`;
  const inserts = writes.inserts.map(({ source, record }, i) => ({
    ...record,
    application_id: `${SOURCE_ID_PREFIX[source]}-${tag}-${String(i + 1).padStart(3, "0")}`,
    last_import_batch_id: batchId,
  }));
  const updates = writes.updates.map(({ after }) => ({ ...after, last_import_batch_id: batchId }));

  // import_changes.application_id 칸에는 바뀐 행의 ID(지원자 ID 또는 사번)를 담고, table_name으로 구분합니다.
  const change = (table, id, action, before) => ({ batch_id: batchId, table_name: table, application_id: id, action, before });
  const changes = [
    ...inserts.map((r) => change("applications", r.application_id, "insert", null)),
    ...writes.updates.map(({ before }) => change("applications", before.application_id, "update", before)),
    ...writes.deletes.map((before) => change("applications", before.application_id, "delete", before)),
    ...writes.employeeInserts.map((r) => change("employees", r.employee_id, "insert", null)),
    ...writes.employeeUpdates.map(({ before }) => change("employees", before.employee_id, "update", before)),
  ];

  // 되돌리기 기록을 먼저 남기고 실제 데이터를 바꿉니다.
  for (let i = 0; i < changes.length; i += CHUNK) {
    const { error } = await supabase.from("import_changes").insert(changes.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < updates.length; i += CHUNK) {
    const { error } = await supabase.from("applications").upsert(updates.slice(i, i + CHUNK), { onConflict: "application_id" });
    if (error) throw new Error(`기존 지원자 업데이트 실패: ${error.message}`);
  }
  for (let i = 0; i < inserts.length; i += CHUNK) {
    const { error } = await supabase.from("applications").insert(inserts.slice(i, i + CHUNK));
    if (error) throw new Error(`새 지원자 추가 실패: ${error.message}`);
  }
  const employeeUpdates = writes.employeeUpdates.map(({ after }) => after);
  for (let i = 0; i < employeeUpdates.length; i += CHUNK) {
    const { error } = await supabase.from("employees").upsert(employeeUpdates.slice(i, i + CHUNK), { onConflict: "employee_id" });
    if (error) throw new Error(`입사자 정보 업데이트 실패: ${error.message}`);
  }
  if (writes.employeeInserts.length) {
    const { error } = await supabase.from("employees").insert(writes.employeeInserts);
    if (error) throw new Error(`새 입사자 추가 실패: ${error.message}`);
  }
  if (writes.deletes.length) {
    const { error } = await supabase
      .from("applications")
      .delete()
      .in(
        "application_id",
        writes.deletes.map((d) => d.application_id)
      );
    if (error) throw new Error(`중복 기록 삭제 실패: ${error.message}`);
  }

  revalidatePath("/", "layout");
  return { counts };
}

// 가장 최근 업로드만 되돌릴 수 있습니다(그 뒤에 올린 파일이 같은 사람을 또 바꿨을 수 있어서).
export async function undoImport(batchId) {
  const supabase = createClient();
  const { data: latest, error: latestError } = await supabase
    .from("import_batches")
    .select("batch_id")
    .is("undone_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (latestError) throw new Error(latestError.message);
  if (latest.batch_id !== batchId) throw new Error("가장 최근 업로드만 되돌릴 수 있어요.");

  const { data: changes, error } = await supabase
    .from("import_changes")
    .select("table_name, application_id, action, before")
    .eq("batch_id", batchId);
  if (error) throw new Error(error.message);

  for (const [table, key] of [
    ["applications", "application_id"],
    ["employees", "employee_id"],
  ]) {
    const mine = changes.filter((c) => (c.table_name ?? "applications") === table);
    const inserted = mine.filter((c) => c.action === "insert").map((c) => c.application_id);
    const restore = mine.filter((c) => c.action !== "insert").map((c) => c.before);
    for (let i = 0; i < inserted.length; i += CHUNK) {
      const { error: e } = await supabase.from(table).delete().in(key, inserted.slice(i, i + CHUNK));
      if (e) throw new Error(e.message);
    }
    for (let i = 0; i < restore.length; i += CHUNK) {
      const { error: e } = await supabase.from(table).upsert(restore.slice(i, i + CHUNK), { onConflict: key });
      if (e) throw new Error(e.message);
    }
  }
  const { error: markError } = await supabase
    .from("import_batches")
    .update({ undone_at: new Date().toISOString() })
    .eq("batch_id", batchId);
  if (markError) throw new Error(markError.message);

  revalidatePath("/", "layout");
}
