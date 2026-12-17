"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DUMMY_DATA_ONLY } from "@/lib/config";

/** Sends a one-time sign-in link. Only people pre-loaded by the college setup get access. */
export async function sendLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) redirect("/login?e=email");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  redirect(error ? "/login?e=send" : "/login?sent=1");
}

/** DUMMY MODE ONLY: signs in as a fictional example.com person without email. */
export async function demoSignIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!DUMMY_DATA_ONLY || !email.endsWith("example.com")) redirect("/login?e=demo");
  const admin = supabaseAdmin();
  const { data: person } = await admin.from("person").select("id").eq("email", email).maybeSingle();
  if (!person) redirect("/login?e=demo");
  await admin.auth.admin.createUser({ email, email_confirm: true }); // already exists → harmless error
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) redirect("/login?e=demo");
  const supabase = await supabaseServer();
  const { error: vErr } = await supabase.auth.verifyOtp({ type: "email", token_hash: data.properties.hashed_token });
  redirect(vErr ? "/login?e=demo" : "/");
}
