import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import Markdown from "@/components/Markdown";
import Flash from "@/components/Flash";
import { requireRole, one } from "@/lib/session";
import { studentContext, collegeName, canSubmit, FIELD_LABEL } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { saveLab, saveBuild, reviseBuild } from "../../actions";
import { VERDICT } from "@/lib/mirror";

export const dynamic = "force-dynamic";

type Tab = "learn" | "lab" | "build";

export default async function TopicPage({ params, searchParams }:
  { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = (sp.tab ?? "learn") as Tab;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const { data: topic } = await supabase.from("topic")
    .select("id, title, unit:unit_id(id, number, title, subject:subject_id(code, name))").eq("id", id).maybeSingle();
  if (!topic) notFound();
  const unit = topic.unit as unknown as { id: string; number: number; title: string; subject: { code: string; name: string } };
  const college = await collegeName();
  const allowed = canSubmit(ctx);

  let body: React.ReactNode = null;
  if (tab === "learn") {
    const { data: sections } = await supabase.rpc("learn_page", { p_topic: id });
    body = (sections ?? []).length === 0 ? <p className="note">Learning material for this topic is being prepared.</p> :
      <div className="learn">{(sections as { seq: number; title: string; body: string }[]).map((s) =>
        <section key={s.seq}><h2>{s.title}</h2><Markdown text={s.body} /></section>)}</div>;
  } else if (tab === "lab") {
    const [{ data: practicals }, { data: fields }] = await Promise.all([
      supabase.from("practical").select("id, number, title, subject:subject_id(code)").eq("unit_id", unit.id).order("number"),
      supabase.rpc("lab_fields", { p_topic: id }),
    ]);
    const ids = (practicals ?? []).map((p) => p.id);
    const { data: records } = ids.length ? await supabase.from("lab_record").select("id, practical_id, status, data, lab_mark(marks, max_marks, comment)").in("practical_id", ids) : { data: [] };
    const byPractical = new Map((records ?? []).map((r) => [r.practical_id, r]));
    body = (practicals ?? []).length === 0 ? <p className="note">This topic has no linked practical. Your learning and build still count.</p> : (
      <div className="stack">
        {(practicals ?? []).map((p) => {
          const rec = byPractical.get(p.id) as { status: string; data: Record<string, string>; lab_mark: unknown } | undefined;
          const locked = rec?.status === "submitted";
          const mark = one(rec?.lab_mark as { marks: number; max_marks: number; comment: string | null } | { marks: number; max_marks: number; comment: string | null }[] | null);
          return (
            <div key={p.id} id={`exp-${p.number}`} className="panel">
              <h2><span className="code">{(p.subject as unknown as { code: string }).code} Exp {p.number}</span> {p.title}</h2>
              {locked ? <p className="okmsg">Submitted{mark ? ` · Marked ${mark.marks}/${mark.max_marks}` : " · waiting for marking"}</p> : null}
              {mark?.comment ? <p className="note">Guide: {mark.comment}</p> : null}
              <form className="f" action={saveLab}>
                <input type="hidden" name="practical_id" value={p.id} />
                <input type="hidden" name="topic_id" value={id} />
                {((fields as string[]) ?? []).map((f) => (
                  <label key={f}>{FIELD_LABEL[f] ?? f}
                    <textarea name={`f_${f}`} defaultValue={rec?.data?.[f] ?? ""} disabled={locked} />
                  </label>
                ))}
                {!locked && <div style={{ display: "flex", gap: 8 }}>
                  <button className="ghost" name="intent" value="draft" type="submit">Save draft</button>
                  <button name="intent" value="submit" type="submit" disabled={!allowed}>Submit for marking</button>
                </div>}
              </form>
            </div>
          );
        })}
      </div>
    );
  } else {
    const [{ data: brief }, { data: build }] = await Promise.all([
      supabase.from("topic_build").select("title, brief").eq("topic_id", id).maybeSingle(),
      supabase.from("build").select("id, title, status, data, build_review(verdict, comment, reviewed_at)").eq("topic_id", id).eq("mode", "academic").maybeSingle(),
    ]);
    const review = one(build?.build_review as { verdict: string | null; comment: string | null; reviewed_at: string | null } | { verdict: string | null; comment: string | null; reviewed_at: string | null }[] | null);
    const locked = build?.status === "submitted";
    const d = (build?.data ?? {}) as Record<string, string>;
    const versions = ((build?.data as { versions?: { title: string; submitted_at: string; review?: { verdict: string } | null }[] } | undefined)?.versions ?? []);
    body = (
      <div className="stack">
        {brief && <div className="panel"><h2>{brief.title}</h2><p>{brief.brief}</p></div>}
        <div className="panel">
          {locked && <p className="okmsg">Submitted. You can add it to your <a href="/student/portfolio">portfolio</a>.</p>}
          {locked && !review?.verdict && <p className="note">Waiting for your guide&apos;s review.</p>}
          {review?.verdict && <div className="reply"><p><b>Guide&apos;s review:</b> <span className="chip">{VERDICT[review.verdict]}</span></p>
            {review.comment && <p>{review.comment}</p>}</div>}
          {locked && <form action={reviseBuild} style={{ marginBottom: 12 }}>
            <input type="hidden" name="topic_id" value={id} />
            <button className="ghost" type="submit">Revise build</button>
            <span className="note"> Your submitted version is kept. Submit again when you&apos;re ready.</span>
          </form>}
          {versions.length > 0 && <p className="note">Earlier versions: {versions.map((v, i) => `v${i + 1} (${String(v.submitted_at).slice(0, 10)}${v.review ? `, reviewed: ${VERDICT[v.review.verdict]}` : ""})`).join(", ")}. This is v{versions.length + 1}.</p>}
          <form className="f" action={saveBuild}>
            <input type="hidden" name="topic_id" value={id} />
            <label>Title<input name="title" defaultValue={build?.title ?? brief?.title ?? ""} disabled={locked} /></label>
            <label>What you made and how<textarea name="what" defaultValue={d.what ?? ""} disabled={locked} /></label>
            <label>Link to your file, photo or video<input name="link" defaultValue={d.link ?? ""} disabled={locked} /></label>
            <label>What you learned while building it<textarea name="reflection" defaultValue={d.reflection ?? ""} disabled={locked} /></label>
            {!locked && <div style={{ display: "flex", gap: 8 }}>
              <button className="ghost" name="intent" value="draft" type="submit">Save draft</button>
              <button name="intent" value="submit" type="submit" disabled={!allowed}>Submit build</button>
            </div>}
          </form>
        </div>
      </div>
    );
  }

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/academic">Academic</a> › <a href={`/student/subject/${unit.subject.code}`}>{unit.subject.code}</a> › Unit {unit.number}</p>
      <h1>{topic.title}</h1>
      <p className="lede">{unit.subject.name} · Unit {unit.number}: {unit.title}</p>
      <nav className="tabs">
        {(["learn", "lab", "build"] as Tab[]).map((t) =>
          <a key={t} className={t === tab ? "on" : ""} href={`?tab=${t}`}>{t === "learn" ? "Learn" : t === "lab" ? "Lab" : "Build"}</a>)}
      </nav>
      <Flash err={sp.err} />
      {body}
    </Shell>
  );
}
