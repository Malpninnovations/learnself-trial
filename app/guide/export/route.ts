import { requireRole, OUTCOME_SHORT } from "@/lib/session";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type A = { id: string; subject_id: string; subject: { id: string; code: string; name: string; theory_subject_id: string | null };
  section: { name: string; batch: { label: string } } };
type O = { person_id: string; full_name: string; learnself_id: string; unit_number: number; outcome: string | null };

const csv = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Guide's class report: one row per student per class, for the last 7 or 30 days.
 *  Uses the guide's own access rights, so it only ever contains the guide's own classes. */
export async function GET(req: Request) {
  const me = await requireRole("teacher");
  const url = new URL(req.url);
  const period = url.searchParams.get("period") === "month" ? "month" : "week";
  const only = url.searchParams.get("class");
  const to = new Date();
  const from = new Date(to.getTime() - (period === "month" ? 30 : 7) * 86400000);
  const inPeriod = (t: string | null | undefined) => !!t && new Date(t) >= from && new Date(t) <= to;

  const supabase = await supabaseServer();
  let q = supabase.from("teacher_assignment")
    .select("id, subject_id, subject:subject_id(id, code, name, theory_subject_id), section:section_id(name, batch:batch_id(label))")
    .eq("teacher_id", me.id);
  if (only) q = q.eq("id", only);
  const { data: asg } = await q;
  const classes = ((asg ?? []) as unknown as A[])
    .sort((x, y) => (x.subject.code + x.section.name).localeCompare(y.subject.code + y.section.name));

  const head = ["Batch", "Section", "Subject code", "Subject", "Student", "LearnSelf ID",
    `Units: ${OUTCOME_SHORT.demonstrated}`, `Units: ${OUTCOME_SHORT.needs_practice}`, `Units: ${OUTCOME_SHORT.insufficient}`,
    `Units: ${OUTCOME_SHORT.conflicting}`, "Units total",
    "Lab records submitted (period)", "Lab records marked (period)", "Average lab mark % (period)", "Builds submitted (period)"];
  const lines = [head.map(csv).join(",")];

  for (const a of classes) {
    const theoryId = a.subject.theory_subject_id ?? a.subject.id;
    const { data: o } = await supabase.rpc("class_outcomes", { p_assignment: a.id });
    const rows = (o ?? []) as O[];
    const people = [...new Map(rows.map((r) => [r.person_id, r])).values()];
    const ids = people.map((p) => p.person_id);
    if (ids.length === 0) continue;

    const { data: subs } = await supabase.from("subject").select("id").or(`id.eq.${a.subject.id},theory_subject_id.eq.${theoryId},id.eq.${theoryId}`);
    const { data: pr } = await supabase.from("practical").select("id").in("subject_id", (subs ?? []).map((s) => s.id));
    const prIds = (pr ?? []).map((p) => p.id);
    const { data: recs } = prIds.length ? await supabase.from("lab_record")
      .select("student_id, status, submitted_at, lab_mark(marks, max_marks, marked_at)")
      .in("practical_id", prIds).in("student_id", ids) : { data: [] };

    const { data: units } = await supabase.from("unit").select("id").eq("subject_id", theoryId);
    const { data: topics } = (units ?? []).length ? await supabase.from("topic").select("id").in("unit_id", (units ?? []).map((u) => u.id)) : { data: [] };
    const tIds = (topics ?? []).map((t) => t.id);
    const { data: builds } = tIds.length ? await supabase.from("build")
      .select("student_id, status, updated_at").eq("mode", "academic").eq("status", "submitted")
      .in("topic_id", tIds).in("student_id", ids) : { data: [] };

    for (const p of people.sort((x, y) => x.full_name.localeCompare(y.full_name))) {
      const mine = rows.filter((r) => r.person_id === p.person_id);
      const n = (k: string) => mine.filter((r) => r.outcome === k).length;
      const notYet = mine.filter((r) => !r.outcome || r.outcome === "insufficient").length;
      const labs = (recs ?? []).filter((r) => r.student_id === p.person_id);
      const submitted = labs.filter((r) => r.status === "submitted" && inPeriod(r.submitted_at)).length;
      const marks = labs.map((r) => (Array.isArray(r.lab_mark) ? r.lab_mark[0] : r.lab_mark) as { marks: number; max_marks: number; marked_at: string } | undefined)
        .filter((m): m is { marks: number; max_marks: number; marked_at: string } => !!m && inPeriod(m.marked_at));
      const avg = marks.length ? Math.round((marks.reduce((s, m) => s + Number(m.marks) / Number(m.max_marks), 0) / marks.length) * 100) : "";
      const b = (builds ?? []).filter((x) => x.student_id === p.person_id && inPeriod(x.updated_at)).length;
      lines.push([a.section.batch.label, a.section.name, a.subject.code, a.subject.name, p.full_name, p.learnself_id,
        n("demonstrated"), n("needs_practice"), notYet, n("conflicting"), mine.length,
        submitted, marks.length, avg, b].map(csv).join(","));
    }
  }

  lines.push("");
  lines.push(csv(`Report period: ${day(from)} to ${day(to)} (${period === "month" ? "monthly, last 30 days" : "weekly, last 7 days"}). Guide: ${me.full_name}. Unit results are current status; other columns count only this period.`));
  const name = `class-report-${period === "month" ? "monthly" : "weekly"}-${day(to)}.csv`;
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
