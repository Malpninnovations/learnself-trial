"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

export async function postCollegeNotice(fd: FormData) {
  const me = await requireRole("admin", "team");
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const supabase = await supabaseServer();
  await supabase.from("notice").insert({ scope: "college", title: title.slice(0, 200), body: String(fd.get("body") ?? "").slice(0, 2000) || null, posted_by: me.id });
  revalidatePath("/admin");
}

export async function postEvent(fd: FormData) {
  const me = await requireRole("admin", "team");
  const title = String(fd.get("title") ?? "").trim();
  const starts_on = String(fd.get("starts_on") ?? "");
  if (!title || !starts_on) return;
  const supabase = await supabaseServer();
  await supabase.from("college_event").insert({ title: title.slice(0, 200), description: String(fd.get("description") ?? "").slice(0, 2000) || null,
    starts_on, ends_on: String(fd.get("ends_on") || "") || null, posted_by: me.id });
  revalidatePath("/admin");
}
