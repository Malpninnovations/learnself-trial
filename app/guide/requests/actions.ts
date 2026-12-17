"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { clip } from "@/lib/personal";

const back = "/guide/requests";

export async function claimRequest(fd: FormData) {
  await requireRole("teacher");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("guide_request_claim", { p_id: clip(fd.get("id"), 64) });
  if (error) redirect(`${back}?err=${encodeURIComponent("Another guide may have picked this up already.")}`);
  revalidatePath(back);
}

export async function replyRequest(fd: FormData) {
  await requireRole("teacher");
  const reply = clip(fd.get("reply"), 3000);
  if (!reply) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("guide_request_reply", { p_id: clip(fd.get("id"), 64), p_reply: reply });
  if (error) redirect(`${back}?err=${encodeURIComponent("Could not send the reply.")}`);
  revalidatePath(back);
}

export async function closeRequest(fd: FormData) {
  await requireRole("teacher");
  const supabase = await supabaseServer();
  await supabase.rpc("guide_request_close", { p_id: clip(fd.get("id"), 64) });
  revalidatePath(back);
}
