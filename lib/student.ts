import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type StudentCtx = {
  person_id: string; full_name: string; learnself_id: string; section_id: string; section: string;
  batch_id: string; batch: string; semester: number; syllabus_version_id: string;
  consent_at: string | null; is_minor: boolean; guardian_consent_at: string | null;
};

export async function studentContext(): Promise<StudentCtx> {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("my_student_context").maybeSingle();
  if (!data) redirect("/login");
  const ctx = data as StudentCtx;
  if (!ctx.consent_at) redirect("/consent");
  return ctx;
}

/** Under-18 students can read but not submit until a guardian has agreed. */
export const canSubmit = (c: StudentCtx) => !c.is_minor || !!c.guardian_consent_at;

// ───────── Input checks: only real work goes into builds, projects and the portfolio ─────────
const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"].flatMap((r) => [r, [...r].reverse().join("")]);

/** One word that looks like keyboard mashing: "hhhhh", "dfghjk", "qwertyuiop", "asdfgjk". */
function junkWord(w: string) {
  if (/([a-z])\1{3,}/.test(w)) return true;               // the same letter 4+ times in a row
  if (w.length >= 6 && !/[aeiouy]/.test(w)) return true;  // a long word with no vowel
  for (let i = 0; i + 5 <= w.length; i++) {               // 5+ keys in a row on the keyboard
    const part = w.slice(i, i + 5);
    if (KEY_ROWS.some((r) => r.includes(part))) return true;
  }
  return false;
}

/** True when text is mostly keyboard mashing or has no letters or numbers at all. Empty text is not junk. */
export function isJunk(text: string) {
  const t = text.trim().toLowerCase();
  if (!t) return false;
  if (!/[a-z0-9]/.test(t)) return true;
  const words = (t.match(/[a-z]+/g) ?? []).filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  return words.filter(junkWord).length * 2 >= words.length;
}

/** A web link, cleaned: "" stays "", "drive.google.com/x" becomes "https://drive.google.com/x", anything else is null. */
export function cleanLink(raw: string): string | null {
  const s = raw.trim();
  if (!s) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** The first problem with a piece of work, in plain words, or null when it is fine to submit. */
export function workProblem(fields: { label: string; value: string; required?: boolean }[], link?: string | null): string | null {
  for (const f of fields) {
    if (f.required && !f.value.trim()) return `${f.label} is empty. Write a few real sentences about it.`;
    if (isJunk(f.value)) return `${f.label} does not look like real words. Write what you actually did.`;
  }
  if (link === null) return "The link is not a web address. Paste a full link, for example https://drive.google.com/…";
  return null;
}

export async function collegeName() {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("college").select("name").maybeSingle();
  return data?.name ?? null;
}

export const FIELD_LABEL: Record<string, string> = {
  expectation: "What do you expect? (write this before you start)",
  estimate: "Your rough estimate (before calculating)",
  "formula-reasons": "Your formula and why you chose each ingredient",
  "method-reason": "Which test or method, and why",
  observations: "Observations (with units)",
  calculation: "Calculation, if any (show units at every step)",
  result: "Result",
  deviation: "What went differently from the plan, and what you did",
  why: "Why? Explain your result in your own words",
  photos: "Photo links (microscope images, products)",
  scenario: "The situation",
  "what-was-said": "What was said (key points)",
  reflection: "Reflection",
  "rule-applied": "Which rule applies, and why",
  code: "Your code (paste or link)",
  interpretation: "What the result means",
  "user-evidence": "What real users told you",
  "changes-made": "What you changed after feedback",
};
