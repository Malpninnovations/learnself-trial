"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

const back = (id: string) => revalidatePath(`/guide/class/${id}`);

export async function markLab(fd: FormData) {
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const marks = Number(fd.get("marks")), max = Number(fd.get("max_marks") || 10);
  if (!(marks >= 0 && marks <= max)) return;
  await supabase.from("lab_mark").upsert({ lab_record_id: String(fd.get("record_id")), teacher_id: me.id,
    marks, max_marks: max, comment: String(fd.get("comment") ?? "").slice(0, 1000) || null, marked_at: new Date().toISOString() });
  back(String(fd.get("assignment_id")));
}

export async function setCoverage(fd: FormData) {
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const pct = Math.max(0, Math.min(100, Number(fd.get("percent"))));
  await supabase.from("lesson_coverage").upsert({ section_id: String(fd.get("section_id")), unit_id: String(fd.get("unit_id")),
    percent: pct, updated_by: me.id, updated_at: new Date().toISOString() });
  back(String(fd.get("assignment_id")));
}

export async function addTask(fd: FormData) {
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  await supabase.from("class_task").insert({ section_id: String(fd.get("section_id")), subject_id: String(fd.get("subject_id")),
    title: title.slice(0, 300), due_on: String(fd.get("due_on") || "") || null, created_by: me.id });
  back(String(fd.get("assignment_id")));
}

export async function postSectionNotice(fd: FormData) {
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  await supabase.from("notice").insert({ scope: "section", section_id: String(fd.get("section_id")), title: title.slice(0, 200),
    body: String(fd.get("body") ?? "").slice(0, 2000) || null, posted_by: me.id });
  back(String(fd.get("assignment_id")));
}

/** Review a student's build: Shown / Partly / Not yet, with a comment. Counts in the student's mirror. */
export async function reviewBuild(fd: FormData) {
  await requireRole("teacher");
  const supabase = await supabaseServer();
  const verdict = String(fd.get("verdict") ?? "");
  if (!["shown", "partly", "not_yet"].includes(verdict)) return;
  await supabase.rpc("review_build", { p_build: String(fd.get("build_id")),
    p_verdict: verdict, p_comment: String(fd.get("comment") ?? "").slice(0, 2000) || null });
  const a = String(fd.get("assignment_id") ?? "");
  if (a) back(a);
  revalidatePath("/guide/requests");
}
