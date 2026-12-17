"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { studentContext, canSubmit, workProblem, cleanLink, FIELD_LABEL } from "@/lib/student";

/** Back to the topic tab with a message the page shows. */
const failTopic = (topic_id: string, tab: string, msg: string): never =>
  redirect(`/student/topic/${topic_id}?tab=${tab}&err=${encodeURIComponent(msg)}`);

/** Save or submit a lab record. Submitted records are locked by the database. */
export async function saveLab(formData: FormData) {
  const ctx = await studentContext();
  const practical_id = String(formData.get("practical_id"));
  const topic_id = String(formData.get("topic_id"));
  let submit = formData.get("intent") === "submit";
  if (submit && !canSubmit(ctx)) return;
  const data: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (k.startsWith("f_")) data[k.slice(2)] = String(v).slice(0, 5000);
  // A record that is empty or keyboard mashing is kept as a draft, never submitted for marking.
  const problem = submit ? (Object.values(data).every((v) => !v.trim())
    ? "The record is empty. Fill in what you did before submitting."
    : workProblem(Object.entries(data).map(([k, v]) => ({ label: FIELD_LABEL[k] ?? k, value: v })))) : null;
  if (problem) submit = false;
  const supabase = await supabaseServer();
  const row = { student_id: ctx.person_id, practical_id, data, status: submit ? "submitted" : "draft",
                submitted_at: submit ? new Date().toISOString() : null };
  const { data: existing } = await supabase.from("lab_record").select("id").eq("practical_id", practical_id).maybeSingle();
  if (existing) await supabase.from("lab_record").update(row).eq("id", existing.id);
  else await supabase.from("lab_record").insert(row);
  revalidatePath(`/student/topic/${topic_id}`);
  if (problem) failTopic(topic_id, "lab", `Saved as a draft, not submitted. ${problem}`);
}

/** Save or submit the topic's build. */
export async function saveBuild(formData: FormData) {
  const ctx = await studentContext();
  const topic_id = String(formData.get("topic_id"));
  let submit = formData.get("intent") === "submit";
  if (submit && !canSubmit(ctx)) return;
  const rawLink = String(formData.get("link") ?? "").slice(0, 500);
  const link = cleanLink(rawLink);
  const data = {
    what: String(formData.get("what") ?? "").slice(0, 5000),
    link: link ?? rawLink,
    reflection: String(formData.get("reflection") ?? "").slice(0, 3000),
  };
  const title = String(formData.get("title") ?? "My build").slice(0, 200) || "My build";
  // Junk or a link that is not a web address is kept as a draft so the student can fix it.
  const problem = submit ? workProblem([
    { label: "Title", value: title }, { label: "What you made and how", value: data.what, required: true },
    { label: "What you learned", value: data.reflection }], link) : null;
  if (problem) submit = false;
  const supabase = await supabaseServer();
  const { data: existing } = await supabase.from("build").select("id, status").eq("topic_id", topic_id).eq("mode", "academic").maybeSingle();
  if (existing?.status === "submitted") return;
  const row = { student_id: ctx.person_id, mode: "academic", topic_id, title, data, status: submit ? "submitted" : "draft" };
  if (existing) await supabase.from("build").update(row).eq("id", existing.id);
  else await supabase.from("build").insert(row);
  revalidatePath(`/student/topic/${topic_id}`);
  if (problem) failTopic(topic_id, "build", `Saved as a draft, not submitted. ${problem}`);
}

/** Reopen a submitted topic build so the student can improve it. The submitted version is kept. */
export async function reviseBuild(formData: FormData) {
  await studentContext();
  const topic_id = String(formData.get("topic_id"));
  const supabase = await supabaseServer();
  const { data: b } = await supabase.from("build").select("id").eq("topic_id", topic_id).eq("mode", "academic").maybeSingle();
  if (b) await supabase.rpc("reopen_build", { p_build: b.id });
  revalidatePath(`/student/topic/${topic_id}`);
  revalidatePath("/student/mirror");
}
