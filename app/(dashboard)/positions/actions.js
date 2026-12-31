"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// 긴급 포지션 별표 토글 — RLS가 관리자(people/exec)만 update를 허용합니다
// (supabase/schema_phase2_evaluation.sql의 is_admin_role 기준).
export async function toggleUrgent(positionId, next) {
  const supabase = createClient();
  const { error } = await supabase.from("positions").update({ is_urgent: next }).eq("position_id", positionId);
  if (error) throw new Error(error.message);
  revalidatePath("/positions");
  revalidatePath("/");
}

// 기존 포지션 수정 — 넘어온 필드만 업데이트합니다. RLS가 관리자만 update를 허용합니다.
export async function updatePosition(positionId, fields) {
  const supabase = createClient();
  const payload = {};
  if (fields.title !== undefined) payload.position_name = fields.title?.trim() || null;
  if (fields.department !== undefined) payload.department = fields.department?.trim() || null;
  if (fields.level !== undefined) payload.level = fields.level || null;
  if (fields.employmentType !== undefined) payload.employment_type = fields.employmentType || null;
  if (fields.recruitmentType !== undefined) payload.recruitment_type = fields.recruitmentType || null;
  if (fields.status !== undefined) payload.status = fields.status || null;
  if (fields.headcount !== undefined) payload.headcount = fields.headcount || null;
  if (fields.openDate !== undefined) payload.open_date = fields.openDate || null;
  if (fields.notionUrl !== undefined) payload.notion_url = fields.notionUrl?.trim() || null;
  if (fields.recruiterName !== undefined) payload.recruiter_name = fields.recruiterName?.trim() || null;
  if (fields.interviewer1st !== undefined) payload.interviewer_1st = fields.interviewer1st?.trim() || null;
  if (fields.interviewer2nd !== undefined) payload.interviewer_2nd = fields.interviewer2nd?.trim() || null;
  const { error } = await supabase.from("positions").update(payload).eq("position_id", positionId);
  if (error) throw new Error(error.message);
  revalidatePath("/positions");
  revalidatePath("/");
}

// 새 포지션 등록 — 채용 포지션 탭에서 직접, 또는 데이터 업로드 화면의 포지션 매칭
// 단계에서 호출합니다. RLS가 관리자만 insert를 허용합니다.
export async function createPosition({
  title,
  department,
  level,
  employmentType = "정규직",
  recruitmentType = "정기채용",
  headcount,
  notionUrl,
}) {
  const trimmedTitle = (title ?? "").trim();
  if (!trimmedTitle) throw new Error("포지션명을 입력해주세요.");
  const supabase = createClient();
  const positionId = `NEW-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const { error } = await supabase.from("positions").insert({
    position_id: positionId,
    position_name: trimmedTitle,
    department: department?.trim() || null,
    level: level || null,
    employment_type: employmentType || "정규직",
    recruitment_type: recruitmentType || "정기채용",
    headcount: headcount || null,
    notion_url: notionUrl?.trim() || null,
    open_date: new Date().toISOString().slice(0, 10),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/upload");
  revalidatePath("/positions");
  revalidatePath("/");
  return positionId;
}
