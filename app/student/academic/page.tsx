import Shell from "@/components/Shell";
import { requireRole, OUTCOME_SHORT } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AcademicMode() {
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const [all, tasks, notices, outcomes, college, shownRows] = await Promise.all([
    supabase.from("subject").select("id, code, name, semester").eq("syllabus_version_id", ctx.syllabus_version_id)
      .eq("kind", "theory").order("semester").order("code"),
    supabase.from("class_task").select("id, title, due_on, subject:subject_id(code)").eq("section_id", ctx.section_id).order("due_on"),
    supabase.from("notice").select("id, title, body, posted_at").order("posted_at", { ascending: false }).limit(5),
    supabase.from("topic_outcome").select("outcome").eq("student_id", ctx.person_id),
    collegeName(),
    supabase.from("topic_outcome").select("topic:topic_id(unit:unit_id(subject:subject_id(code)))")
      .eq("student_id", ctx.person_id).eq("outcome", "demonstrated"),
  ]);
  // The whole syllabus, semester by semester, with how many topics the student has shown in each subject.
  type Subj = { id: string; code: string; name: string; semester: number };
  const subjects = { data: ((all.data ?? []) as Subj[]).filter((s) => s.semester === ctx.semester) };
  const bySem = new Map<number, Subj[]>();
  ((all.data ?? []) as Subj[]).forEach((s) => bySem.set(s.semester, [...(bySem.get(s.semester) ?? []), s]));
  const shownIn = new Map<string, number>();
  for (const r of (shownRows.data ?? []) as unknown as { topic: { unit: { subject: { code: string } } } | null }[]) {
    const c = r.topic?.unit?.subject?.code;
    if (c) shownIn.set(c, (shownIn.get(c) ?? 0) + 1);
  }
  const counts: Record<string, number> = {};
  (outcomes.data ?? []).forEach((o) => { counts[o.outcome] = (counts[o.outcome] ?? 0) + 1; });
  return (
    <Shell me={me} college={college}>
      <h1>Academic mode</h1>
      <p className="lede">{ctx.full_name} · {ctx.learnself_id ? <span className="code">{ctx.learnself_id}</span> : "ID not assigned yet"} · Batch {ctx.batch} · Section {ctx.section} · Semester {ctx.semester}</p>
      {ctx.is_minor && !ctx.guardian_consent_at && (
        <p className="flag">You can read and practise now. Submitting work opens once your parent or guardian has agreed; your college will contact them.</p>
      )}
      <div className="grid2">
        <div className="panel">
          <h3>My subjects</h3>
          <div className="list">
            {(subjects.data ?? []).map((s) => (
              <a key={s.id} className="row" href={`/student/subject/${s.code}`}><span><span className="code">{s.code}</span><br />{s.name}</span><span>{shownIn.get(s.code) ? <span className="chip">{shownIn.get(s.code)} shown</span> : "›"}</span></a>
            ))}
            {subjects.data.length === 0 && <p className="note">No subjects are set up for Semester {ctx.semester} yet. Your college adds them.</p>}
          </div>
          {bySem.size > 1 && <>
            <h3 style={{ marginTop: 16 }}>Full syllabus</h3>
            {[...bySem.entries()].map(([sem, list]) => (
              <details key={sem} open={sem === ctx.semester}>
                <summary>Semester {sem}{sem === ctx.semester ? " (now)" : ""} · {list.length} subject{list.length === 1 ? "" : "s"}</summary>
                <div className="list">
                  {list.map((s) => <a key={s.id} className="row" href={`/student/subject/${s.code}`}><span><span className="code">{s.code}</span> {s.name}</span><span>›</span></a>)}
                </div>
              </details>
            ))}
          </>}
        </div>
        <div className="stack">
          <div className="panel">
            <h3>My mirror so far</h3>
            {Object.keys(counts).length === 0 ? <p className="note">Your mirror fills in as you learn, do your labs and build. There are no extra quizzes.</p> :
              <p>{Object.entries(counts).map(([k, n]) => <span key={k} className={`out ${k}`} style={{ marginRight: 6 }}>{OUTCOME_SHORT[k]} {n}</span>)}</p>}
            <a href="/student/mirror">Open my mirror</a>
          </div>
          <div className="panel">
            <h3>Tasks</h3>
            {(tasks.data ?? []).length === 0 ? <p className="note">No tasks right now.</p> :
              <ul>{(tasks.data ?? []).map((t) => <li key={t.id}>{t.title}{t.due_on ? ` · due ${t.due_on}` : ""}</li>)}</ul>}
          </div>
          <div className="panel">
            <h3>Notices</h3>
            {notices.error ? <p className="err">Notices could not be loaded. <a href="/student/academic">Try again</a></p> :
              (notices.data ?? []).length === 0 ? <p className="note">No notices.</p> :
              (notices.data ?? []).map((n) => <p key={n.id}><b>{n.title}</b>{n.body ? <><br /><span className="note">{n.body}</span></> : null}</p>)}
          </div>
        </div>
      </div>
    </Shell>
  );
}
