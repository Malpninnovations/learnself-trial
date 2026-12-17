import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import { requireRole, OUTCOME_SHORT } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SubjectPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const { data: subject } = await supabase.from("subject").select("id, code, name")
    .eq("syllabus_version_id", ctx.syllabus_version_id).eq("code", code).maybeSingle();
  if (!subject) notFound();
  const [{ data: units }, { data: outs }, { data: cov }, college] = await Promise.all([
    supabase.from("unit").select("id, number, title, hours, topic(id, seq, title)").eq("subject_id", subject.id).order("number"),
    supabase.from("topic_outcome").select("topic_id, outcome").eq("student_id", ctx.person_id),
    supabase.from("lesson_coverage").select("unit_id, percent").eq("section_id", ctx.section_id),
    collegeName(),
  ]);
  const outcome = new Map((outs ?? []).map((o) => [o.topic_id, o.outcome]));
  const coverage = new Map((cov ?? []).map((c) => [c.unit_id, c.percent]));
  // The learning path: every topic in syllabus order, and the first one not yet shown is the next step.
  const path = (units ?? []).flatMap((u) => [...(u.topic ?? [])].sort((a, b) => a.seq - b.seq).map((t) => ({ ...t, unit: u.number })));
  const shown = path.filter((t) => outcome.get(t.id) === "demonstrated").length;
  const started = path.filter((t) => outcome.has(t.id) && outcome.get(t.id) !== "demonstrated").length;
  const next = path.find((t) => outcome.get(t.id) !== "demonstrated");
  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/academic">Academic</a> › {subject.code}</p>
      <h1>{subject.name}</h1>
      <p className="lede"><span className="code">{subject.code}</span></p>
      {path.length > 0 && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h3>Your path through this subject</h3>
          <p>{shown} of {path.length} topic{path.length === 1 ? "" : "s"} shown{started ? ` · ${started} in progress` : ""} · {path.length - shown - started} not started</p>
          {next ? <p><a className="btn" href={`/student/topic/${next.id}`}>{outcome.has(next.id) ? "Continue" : "Start"}: Unit {next.unit} · {next.title} →</a></p>
            : <p className="okmsg">You have shown every topic in this subject.</p>}
          <p className="note">Topics go in syllabus order. Learn, do the practical and build, and each topic fills in your mirror.</p>
        </div>
      )}
      {path.length === 0 && <div className="panel"><p className="note">Topics for this subject are being prepared.</p></div>}
      <div className="stack">
        {(units ?? []).map((u) => (
          <div key={u.id} className="panel">
            <h2>Unit {u.number}: {u.title}</h2>
            <p className="note">{u.hours ? `${u.hours} hours` : ""}{coverage.has(u.id) ? ` · ${coverage.get(u.id)}% taught` : ""}</p>
            <div className="list">
              {[...(u.topic ?? [])].sort((a, b) => a.seq - b.seq).map((t) => (
                <a key={t.id} className="row" href={`/student/topic/${t.id}`}>
                  <span>{t.title}</span>
                  {outcome.has(t.id) ? <span className={`out ${outcome.get(t.id)}`}>{OUTCOME_SHORT[outcome.get(t.id)!]}</span> : <span className="chip">Start</span>}
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}
