import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Role = "student" | "teacher" | "admin" | "team";
export type Me = { id: string; full_name: string; role: Role; email: string };

/** The signed-in person, or null. */
export async function getMe(): Promise<Me | null> {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.from("person").select("id, full_name, role, email")
    .eq("auth_user_id", auth.user.id).maybeSingle();
  return (data as Me) ?? null;
}

/** Require a signed-in person with one of the given roles. */
export async function requireRole(...roles: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (!roles.includes(me.role)) redirect(homeFor(me.role));
  return me;
}

export function homeFor(role: Role) {
  return role === "student" ? "/student" : role === "teacher" ? "/guide" : "/admin";
}

export const OUTCOME_TEXT: Record<string, string> = {
  demonstrated: "You've shown this.",
  needs_practice: "Keep practising this.",
  insufficient: "Not enough yet to tell.",
  conflicting: "Mixed signals. Worth a quick talk with your guide.",
};
export const OUTCOME_SHORT: Record<string, string> = {
  demonstrated: "Demonstrated", needs_practice: "Needs practice",
  insufficient: "Not enough evidence yet", conflicting: "Mixed signals",
};

/** Supabase returns one-to-one embeds as an object and one-to-many as an array; accept both. */
export function one<T>(x: T | T[] | null | undefined): T | undefined {
  return Array.isArray(x) ? x[0] : x ?? undefined;
}
