import "server-only";
import { supabaseServer } from "@/lib/supabase/server";

export const KIND_LABEL: Record<string, string> = {
  challenge: "Challenge", hackathon: "Hackathon", gov_project: "Government project",
  research: "Research", internship: "Internship",
};
export const PROJECT_STATUS: Record<string, string> = { idea: "Idea", active: "In progress", done: "Done" };

export type ArenaItem = {
  id: string; kind: string; title: string; summary: string | null; details: string | null;
  subject_codes: string[]; team_size_max: number; closes_on: string | null; source_url: string | null;
  status: string; posted_by: string; created_at: string;
};
export type Person = { person_id: string; full_name: string; role: string; learnself_id: string | null; section: string | null };

/** Names directory for the college (no emails). */
export async function directory(): Promise<Map<string, Person>> {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("directory");
  return new Map(((data ?? []) as Person[]).map((p) => [p.person_id, p]));
}

/**
 * Rank Arena items for a student (adapted from the old rankOpportunities):
 * items tied to subjects the student has already shown come first, then items tied to
 * this semester's subjects, then the rest, soonest closing first. Nothing is hidden and
 * nothing is singled out as "the" recommendation.
 */
export function rankArena(items: ArenaItem[], shownCodes: Set<string>, semesterCodes: Set<string>): ArenaItem[] {
  const score = (i: ArenaItem) => {
    const shown = i.subject_codes.filter((c) => shownCodes.has(c)).length;
    const current = i.subject_codes.filter((c) => semesterCodes.has(c)).length;
    return shown * 10 + current;
  };
  const closes = (i: ArenaItem) => (i.closes_on ? Date.parse(i.closes_on) : Number.MAX_SAFE_INTEGER);
  return [...items].sort((a, b) => score(b) - score(a) || closes(a) - closes(b));
}

/** Open for entries: posted as open and the closing date (if any) has not passed. */
export const isOpenNow = (i: { status: string; closes_on: string | null }, today: string) =>
  i.status === "open" && !(i.closes_on && i.closes_on < today);

/** "Closes today", "Closes in 3 days", or the date when it is further away. */
export function closesText(closes_on: string | null, today: string): string | null {
  if (!closes_on) return null;
  const days = Math.round((Date.parse(closes_on) - Date.parse(today)) / 864e5);
  if (Number.isNaN(days)) return null;
  if (days < 0) return "Closed";
  if (days === 0) return "Closes today";
  return days <= 14 ? `Closes in ${days} day${days === 1 ? "" : "s"}` : `Closes ${closes_on}`;
}

/** Subject codes where the student has at least one demonstrated topic. */
export async function shownSubjectCodes(): Promise<Set<string>> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("topic_outcome")
    .select("outcome, topic:topic_id(unit:unit_id(subject:subject_id(code)))").eq("outcome", "demonstrated");
  const codes = new Set<string>();
  for (const r of (data ?? []) as unknown as { topic: { unit: { subject: { code: string } } } }[]) {
    const c = r.topic?.unit?.subject?.code;
    if (c) codes.add(c);
  }
  return codes;
}

/** Projects the student owns or is an active member of. */
export async function myTeams(meId: string) {
  const supabase = await supabaseServer();
  const [{ data: owned }, { data: joined }] = await Promise.all([
    supabase.from("project").select("id, title, status, visibility, looking_for_members").eq("owner_id", meId).order("updated_at", { ascending: false }),
    supabase.from("project_member").select("status, project:project_id(id, title, status, visibility, looking_for_members, owner_id)").eq("person_id", meId),
  ]);
  type P = { id: string; title: string; status: string; visibility: string; looking_for_members: boolean };
  const member = ((joined ?? []) as unknown as { status: string; project: P | null }[]);
  return {
    owned: (owned ?? []) as P[],
    joined: member.filter((m) => m.status === "active" && m.project).map((m) => m.project as P),
    invites: member.filter((m) => m.status === "invited" && m.project).map((m) => m.project as P),
  };
}

/** One small "build something real" nudge per semester (from the old Portfolio Track). */
export function buildPrompt(subjectNames: string[]): string {
  const anchor = subjectNames[Math.floor(Date.now() / 6048e5) % Math.max(1, subjectNames.length)] ?? "this semester's subjects";
  return `Pick one idea from what you are learning this semester, even just from "${anchor}", and build a small, real version of it. It does not need to be finished or polished, just real.`;
}

export const clip = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);
