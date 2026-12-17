"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { KIND_LABEL, clip } from "@/lib/personal";

export async function postArenaItem(fd: FormData) {
  const me = await requireRole("teacher", "admin", "team");
  const title = clip(fd.get("title"), 200);
  const kind = String(fd.get("kind"));
  if (!title || !KIND_LABEL[kind]) redirect(`/arena?err=${encodeURIComponent("Add a title and pick a type.")}`);
  const codes = clip(fd.get("subject_codes"), 300).toUpperCase().split(/[\s,]+/).filter((c) => /^[A-Z]{2}\d{3}[TP]?$/.test(c));
  const size = Math.max(1, Math.min(10, Number(fd.get("team_size_max")) || 4));
  const url = clip(fd.get("source_url"), 500);
  const supabase = await supabaseServer();
  const { error } = await supabase.from("arena_item").insert({
    kind, title, summary: clip(fd.get("summary"), 500) || null, details: clip(fd.get("details"), 5000) || null,
    subject_codes: codes, team_size_max: size, closes_on: clip(fd.get("closes_on"), 10) || null,
    source_url: /^https?:\/\//.test(url) ? url : null, posted_by: me.id,
  });
  if (error) redirect(`/arena?err=${encodeURIComponent("Could not post the item.")}`);
  revalidatePath("/arena");
}

export async function setArenaStatus(fd: FormData) {
  await requireRole("teacher", "admin", "team");
  const id = clip(fd.get("id"), 64);
  const supabase = await supabaseServer();
  await supabase.from("arena_item").update({ status: fd.get("status") === "closed" ? "closed" : "open" }).eq("id", id);
  revalidatePath(`/arena/${id}`);
}

export async function deleteArenaItem(fd: FormData) {
  await requireRole("teacher", "admin", "team");
  const supabase = await supabaseServer();
  await supabase.from("arena_item").delete().eq("id", clip(fd.get("id"), 64));
  redirect("/arena");
}
