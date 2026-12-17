import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import { requireRole, OUTCOME_SHORT, one } from "@/lib/session";
import { collegeName, FIELD_LABEL } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { markLab, setCoverage, addTask, postSectionNotice, reviewBuild } from "../../actions";
import ReviewForm from "@/components/ReviewForm";

export const dynamic = "force-dynamic";
type Tab = "results" | "marking" | "builds" | "coverage" | "tasks";

export default async function ClassPage({ params, searchParams }:
  { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const tab = ((await searchParams).tab ?? "results") as Tab;
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const { data: a } = await supabase.from("teacher_assignment")
    .select("id, section_id, subject_id, subject:subject_id(id, code, name, kind, theory_subject_id), section:section_id(name, batch:batch_id(label))")
    .eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!a) notFound();
  const subject = a.subject as unknown as { id: string; code: string; name: string; kind: string; theory_subject_id: string | null };
  const section = a.section as unknown as { name: string; batch: { label: string } };
  const theoryId = subject.theory_subject_id ?? subject.id;
  const college = await collegeName();
  const hidden = <><input type="hidden" name="assignment_id" value={id} /><input type="hidden" name="section_id" value={a.section_id} /></>;

  let body: React.ReactNode = null;
  if (tab === "results") {
    const { data } = await supabase.rpc("class_outcomes", { p_assignment: id });
    const rows = (data ?? []) as { person_id: string; full_name: string; learnself_id: string; unit_number: number; outcome: string | null }[];
    const units = [...new Set(rows.map((r) => r.unit_number))].sort((x, y) => x - y);
    const people = [...new Map(rows.map((r) => [r.person_id, r])).values()];
    body = (
      <div className="panel scroll">
        <p className="note">Overall results by unit, with names. Individual activities stay with the student.</p>
        <table className="data"><thead><tr><th>Student</th><th>ID</th>{units.map((u) => <th key={u}>Unit {u}</th>)}</tr></thead>
          <tbody>{people.map((p) => (
            <tr key={p.person_id}><td>{p.full_name}</td><td className="code">{p.learnself_id}</td>
              {units.map((u) => { const o = rows.find((r) => r.person_id === p.person_id && r.unit_number === u)?.outcome;
                return <td key={u}>{o ? <span className={`out ${o}`}>{OUTCOME_SHORT[o]}</span> : <span className="note">–</span>}</td>; })}</tr>
          ))}</tbody></table>
      </div>
    );
  } else if (tab === "marking") {
    const { data: subs } = await supabase.from("subject").select("id").or(`id.eq.${subject.id},theory_subject_id.eq.${theoryId}`);
    const { data: pr } = await supabase.from("practical").select("id, number, title")
      .in("subject_id", (subs ?? []).map((x) => x.id));
    const ids = (pr ?? []).map((p) => p.id);
    const { data: recs } = ids.length ? await supabase.from("lab_record")
      .select("id, practical_id, data, submitted_at, student:student_id(full_name), lab_mark(marks, max_marks, comment)")
      .in("practical_id", ids).eq("status", "submitted").order("submitted_at") : { data: [] };
    const prMap = new Map((pr ?? []).map((p) => [p.id, p]));
    body = (recs ?? []).length === 0 ? <div className="panel"><p className="note">No submitted lab records yet.</p></div> : (
      <div className="stack">{(recs ?? []).map((r) => {
        const p = prMap.get(r.practical_id)!; const mk = one(r.lab_mark as unknown as { marks: number; max_marks: number; comment: string | null } | { marks: number; max_marks: number; comment: string | null }[] | null);
        const data = r.data as Record<string, string>;
        return (
          <div key={r.id} className="panel">
            <h2>{(r.student as unknown as { full_name: string }).full_name} · Exp {p.number}: {p.title}</h2>
            {Object.entries(data).filter(([, v]) => v).map(([k, v]) => <p key={k}><b>{FIELD_LABEL[k] ?? k}:</b> {v}</p>)}
            <form className="f" action={markLab} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
              {hidden}<input type="hidden" name="record_id" value={r.id} />
              <label>Marks<input name="marks" type="number" min={0} step="0.5" defaultValue={mk?.marks ?? ""} required style={{ width: 90 }} /></label>
              <label>Out of<input name="max_marks" type="number" min={1} defaultValue={mk?.max_marks ?? 10} style={{ width: 90 }} /></label>
              <label style={{ flex: 1 }}>Comment<input name="comment" defaultValue={mk?.comment ?? ""} /></label>
              <button type="submit">{mk ? "Update mark" : "Save mark"}</button>
            </form>
          </div>);
      })}</div>
    );
  } else if (tab === "builds") {
    const [{ data: studs }, { data: tops }] = await Promise.all([
      supabase.from("student").select("person_id").eq("section_id", a.section_id),
      supabase.from("topic").select("id, unit:unit_id!inner(subject_id)").eq("unit.subject_id", theoryId),
    ]);
    const sIds = (studs ?? []).map((x) => x.person_id), tIds = (tops ?? []).map((x) => x.id);
    const { data: bl } = sIds.length && tIds.length ? await supabase.from("build")
      .select("id, title, data, updated_at, student:student_id(full_name), topic:topic_id(title, unit:unit_id(number)), build_review(verdict, comment)")
      .eq("mode", "academic").eq("status", "submitted").in("student_id", sIds).in("topic_id", tIds).order("updated_at") : { data: [] };
    type B = { id: string; title: string; data: Record<string, string>; updated_at: string; student: { full_name: string };
      topic: { title: string; unit: { number: number } }; build_review: { verdict: string | null; comment: string | null } | { verdict: string | null; comment: string | null }[] | null };
    const list = ((bl ?? []) as unknown as B[]).map((b) => ({ ...b, rv: one(b.build_review) }))
      .sort((x, y) => Number(!!x.rv?.verdict) - Number(!!y.rv?.verdict));
    const todo = list.filter((b) => !b.rv?.verdict).length;
    body = list.length === 0 ? <div className="panel"><p className="note">No submitted builds yet.</p></div> : (
      <div className="stack">
        <p className="note">{todo} waiting for review. A quick review counts in the student&apos;s mirror like a practical mark, so topics without a practical can be confirmed too.</p>
        {list.map((b) => (
          <div key={b.id} className="panel">
            <h2>{b.student.full_name} · U{b.topic.unit.number} {b.topic.title}</h2>
            <p><b>{b.title}</b> <span className="note">submitted {b.updated_at.slice(0, 10)}</span></p>
            {b.data?.what && <p><b>What they made:</b> {b.data.what}</p>}
            {b.data?.link && <p><b>Link:</b> <a href={b.data.link} target="_blank" rel="noreferrer">{b.data.link}</a></p>}
            {b.data?.reflection && <p><b>What they learned:</b> {b.data.reflection}</p>}
            <ReviewForm action={reviewBuild} buildId={b.id} assignmentId={id} verdict={b.rv?.verdict ?? null} comment={b.rv?.comment ?? null} />
          </div>
        ))}
      </div>
    );
  } else if (tab === "coverage") {
    const [{ data: units }, { data: cov }] = await Promise.all([
      supabase.from("unit").select("id, number, title").eq("subject_id", theoryId).order("number"),
      supabase.from("lesson_coverage").select("unit_id, percent").eq("section_id", a.section_id),
    ]);
    const c = new Map((cov ?? []).map((x) => [x.unit_id, x.percent]));
    body = <div className="panel stack">{(units ?? []).map((u) => (
      <form key={u.id} action={setCoverage} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {hidden}<input type="hidden" name="unit_id" value={u.id} />
        <span style={{ flex: 1, minWidth: 200 }}>Unit {u.number}: {u.title}</span>
        <input name="percent" type="number" min={0} max={100} step={10} defaultValue={c.get(u.id) ?? 0} style={{ width: 90 }} /> %
        <button className="ghost" type="submit">Save</button>
      </form>))}</div>;
  } else {
    const { data: tasks } = await supabase.from("class_task").select("id, title, due_on").eq("section_id", a.section_id).eq("subject_id", a.subject_id).order("due_on");
    body = (
      <div className="grid2">
        <div className="panel">
          <h3>Class tasks</h3>
          <ul>{(tasks ?? []).map((t) => <li key={t.id}>{t.title}{t.due_on ? ` · due ${t.due_on}` : ""}</li>)}</ul>
          <form className="f" action={addTask}>{hidden}<input type="hidden" name="subject_id" value={a.subject_id} />
            <label>New task<input name="title" required /></label><label>Due date<input name="due_on" type="date" /></label>
            <button type="submit">Add task</button></form>
        </div>
        <div className="panel">
          <h3>Section notice</h3>
          <form className="f" action={postSectionNotice}>{hidden}
            <label>Title<input name="title" required /></label><label>Details<textarea name="body" /></label>
            <button type="submit">Post to Section {section.name}</button></form>
        </div>
      </div>
    );
  }

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/guide">My classes</a> › {subject.code} · Section {section.name}</p>
      <p className="note">Export this class: <a href={`/guide/export?period=week&class=${id}`} download>weekly</a> · <a href={`/guide/export?period=month&class=${id}`} download>monthly</a></p>
      <h1>{subject.name}</h1>
      <p className="lede"><span className="code">{subject.code}</span> · Batch {section.batch.label} · Section {section.name}</p>
      <nav className="tabs">{(["results", "marking", "builds", "coverage", "tasks"] as Tab[]).map((t) =>
        <a key={t} className={t === tab ? "on" : ""} href={`?tab=${t}`}>{{ results: "Results", marking: "Marking", builds: "Builds", coverage: "Coverage", tasks: "Tasks & notices" }[t]}</a>)}</nav>
      {body}
    </Shell>
  );
}
