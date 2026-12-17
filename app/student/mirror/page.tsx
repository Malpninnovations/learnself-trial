import Shell from "@/components/Shell";
import { requireRole, OUTCOME_TEXT, OUTCOME_SHORT } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { type MirrorCard as Card, NEXT_BUTTON as BUTTON, nextHref, hasButton } from "@/lib/mirror";

export const dynamic = "force-dynamic";

type Row = { topic_id: string; outcome: string; evidence_summary: string | null; detail: Card | null;
  previous_outcome: string | null; changed_at: string | null; updated_at: string;
  topic: { title: string; unit: { number: number; subject: { code: string; name: string } } } };

// Better results rank higher; a drop gets "your earlier work still counts".
const RANK: Record<string, number> = { demonstrated: 3, needs_practice: 2, conflicting: 1, insufficient: 0 };
const day = (d: string | null | undefined) => {
  const t = d ? new Date(d) : null;   // never show "Invalid Date" or "NaN"
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "date not recorded";
};

function TopicCard({ r }: { r: Row }) {
  const c = r.detail ?? {};
  const prev = r.previous_outcome;
  const dropped = prev ? RANK[r.outcome] < RANK[prev] : false;
  const attention = r.outcome !== "demonstrated";
  return (
    <details className="card" open={attention && !!prev}>
      <summary>
        <span>U{r.topic.unit.number} · {r.topic.title}</span>
        <span className={`out ${r.outcome}`} title={OUTCOME_TEXT[r.outcome]}>{OUTCOME_SHORT[r.outcome]}</span>
      </summary>
      <div className="body">
        {prev && <p className="changed">
          Changed from {OUTCOME_SHORT[prev]}{c.latest ? ` after your ${c.latest.label} (${day(c.latest.date)})` : ""}.
          {dropped ? " Your earlier work still counts. This newer piece just doesn't match it yet." : ""}
        </p>}
        {c.seen && c.seen.length > 0 && <>
          <p className="note">What we saw</p>
          <ul>{c.seen.map((s, i) => <li key={i}>{s.label} · {day(s.date)}{s.kinds.length ? ` (${s.kinds.join(", ")})` : ""}</li>)}</ul>
        </>}
        <p><b>Why:</b> {c.why ?? r.evidence_summary ?? OUTCOME_TEXT[r.outcome]}</p>
        {c.next && <div className="next">
          <span>{c.next.text}</span>
          {hasButton(c.next.action) && <a className="go" href={nextHref(c.next.action, r.topic_id, r.topic.title, c.next.exp)}>{BUTTON[c.next.action] ?? "Open"} →</a>}
        </div>}
      </div>
    </details>
  );
}

export default async function Mirror() {
  const me = await requireRole("student");
  await studentContext();
  const supabase = await supabaseServer();
  const TOPIC = "topic:topic_id(title, unit:unit_id(number, subject:subject_id(code, name)))";
  const loadOutcomes = async () => {
    const full = await supabase.from("topic_outcome").select(`topic_id, outcome, evidence_summary, detail, previous_outcome, changed_at, updated_at, ${TOPIC}`).eq("student_id", me.id);
    if (!full.error) return full;
    // Database change not applied yet: show the older one-line mirror instead of an empty page.
    return supabase.from("topic_outcome").select(`topic_id, outcome, evidence_summary, updated_at, ${TOPIC}`).eq("student_id", me.id);
  };
  const [{ data: outs }, { data: patterns }, { data: builds }, college] = await Promise.all([
    loadOutcomes(),
    supabase.from("mirror_pattern").select("id, statement"),
    supabase.from("build").select("id, title, status, updated_at").eq("student_id", me.id).eq("status", "submitted").order("updated_at", { ascending: false }),
    collegeName(),
  ]);
  const rows = (outs ?? []) as unknown as Row[];
  const bySubject = new Map<string, Row[]>();
  rows.forEach((r) => {
    const k = `${r.topic.unit.subject.code} · ${r.topic.unit.subject.name}`;
    bySubject.set(k, [...(bySubject.get(k) ?? []), r]);
  });
  const recent = rows.filter((r) => r.previous_outcome && r.changed_at)
    .sort((a, b) => (b.changed_at ?? "").localeCompare(a.changed_at ?? "")).slice(0, 3);
  return (
    <Shell me={me} college={college}>
      <h1>My mirror</h1>
      <p className="lede">What your own work shows so far, why, and one next step for each topic. It updates as you learn, do labs and build.</p>
      <div className="grid2">
        <div className="stack">
          {bySubject.size === 0 && <div className="panel"><p className="note">Nothing yet. Submit a lab record or a build and your mirror starts to fill in.</p></div>}
          {recent.length > 0 && <div className="panel">
            <h3>Recently changed</h3>
            {recent.map((r) => <TopicCard key={r.topic_id} r={r} />)}
          </div>}
          {[...bySubject.entries()].map(([subject, list]) => (
            <div key={subject} className="panel">
              <h3>{subject}</h3>
              <p className="note">{(["demonstrated", "needs_practice", "conflicting", "insufficient"] as const)
                .map((k) => [k, list.filter((r) => r.outcome === k).length] as const).filter(([, n]) => n > 0)
                .map(([k, n]) => `${n} ${OUTCOME_SHORT[k].toLowerCase()}`).join(" · ")}</p>
              {list.sort((a, b) => a.topic.unit.number - b.topic.unit.number || a.topic.title.localeCompare(b.topic.title))
                .map((r) => <TopicCard key={r.topic_id} r={r} />)}
            </div>
          ))}
        </div>
        <div className="stack">
          <div className="panel">
            <h3>Strengths and patterns</h3>
            {(patterns ?? []).length === 0 ? <p className="note">Patterns appear once there is enough of your work to see them.</p> :
              <ul>{(patterns ?? []).map((p) => <li key={p.id}>{p.statement}</li>)}</ul>}
          </div>
          <div className="panel">
            <h3>My builds</h3>
            {(builds ?? []).length === 0 ? <p className="note">Your submitted builds appear here. Choose which ones go in your portfolio.</p> :
              <ul>{(builds ?? []).map((b) => <li key={b.id}>{b.title}</li>)}</ul>}
          </div>
        </div>
      </div>
    </Shell>
  );
}
