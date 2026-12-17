"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { clip } from "@/lib/personal";

const err = (to: string, msg: string): never => redirect(`${to}?err=${encodeURIComponent(msg)}`);

export async function inviteToChat(fd: FormData) {
  await requireRole("student", "teacher");
  const person = clip(fd.get("person_id"), 64);
  if (!person) err("/chat", "Choose someone first.");
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("chat_invite", { p_person: person });
  if (error || !data) err("/chat", error?.message ?? "Could not send the invite.");
  redirect(`/chat/${data}`);
}

export async function answerChat(fd: FormData) {
  await requireRole("student", "teacher");
  const id = clip(fd.get("thread_id"), 64);
  const accept = fd.get("answer") === "accept";
  const supabase = await supabaseServer();
  await supabase.rpc("chat_answer", { p_thread: id, p_accept: accept });
  if (accept) redirect(`/chat/${id}`);
  revalidatePath("/chat");
}

export async function sendMessage(fd: FormData) {
  await requireRole("student", "teacher");
  const id = clip(fd.get("thread_id"), 64);
  const body = clip(fd.get("body"), 2000);
  if (!body) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("chat_send", { p_thread: id, p_body: body });
  if (error) err(`/chat/${id}`, error.message);
  revalidatePath(`/chat/${id}`);
}

export async function blockChat(fd: FormData) {
  await requireRole("student", "teacher");
  const id = clip(fd.get("thread_id"), 64);
  const supabase = await supabaseServer();
  await supabase.rpc("chat_block", { p_thread: id, p_block: fd.get("block") === "1" });
  revalidatePath(`/chat/${id}`);
}

export async function reportChat(fd: FormData) {
  await requireRole("student", "teacher");
  const id = clip(fd.get("thread_id"), 64);
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("chat_report_thread", { p_thread: id, p_reason: clip(fd.get("reason"), 1000) });
  redirect(`/chat/${id}?${error ? "err=" + encodeURIComponent("Could not send the report.") : "reported=1"}`);
}

export async function openTeamChat(fd: FormData) {
  await requireRole("student");
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("chat_team_thread", { p_project: clip(fd.get("project_id"), 64) });
  if (error || !data) err("/chat", "Could not open the team chat.");
  redirect(`/chat/${data}`);
}
