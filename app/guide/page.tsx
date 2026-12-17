import Shell from "@/components/Shell";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import RefreshMirrors from "@/components/RefreshMirrors";

export const dynamic = "force-dynamic";

type A = { id: string; subject: { code: string; name: string; kind: string }; section: { name: string; batch: { label: string } } };

export default async function GuideHome({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const [{ data }, college] = await Promise.all([
    supabase.from("teacher_assignment").select("id, subject:subject_id(code, name, kind), section:section_id(name, batch:batch_id(label))").eq("teacher_id", me.id),
    collegeName(),
  ]);
  const list = (data ?? []) as unknown as A[];
  const flags = await Promise.all(list.filter((a) => a.subject.kind === "theory").map(async (a) => {
    const { data: o } = await supabase.rpc("class_outcomes", { p_assignment: a.id });
    return { a, n: ((o ?? []) as { outcome: string | null }[]).filter((r) => r.outcome === "conflicting").length };
  }));
  return (
    <Shell me={me} college={college}>
      <h1>My classes</h1>
      <p className="lede">Overall results by unit, records to mark, and what you have taught.</p>
      <div className="grid2">
        <div className="panel">
          <h3>Classes</h3>
          <div className="list">
            {list.sort((x, y) => (x.subject.code + x.section.name).localeCompare(y.subject.code + y.section.name)).map((a) => (
              <a key={a.id} className="row" href={`/guide/class/${a.id}`}>
                <span><span className="code">{a.subject.code}</span> {a.subject.name}<br /><span className="note">Batch {a.section.batch.label} · Section {a.section.name}</span></span><span>›</span>
              </a>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>Needs a talk</h3>
          {flags.every((f) => f.n === 0) ? <p className="note">No mixed signals right now.</p> :
            flags.filter((f) => f.n > 0).map((f) => (
              <p key={f.a.id} className="flag"><a href={`/guide/class/${f.a.id}`}>{f.a.subject.code} · Section {f.a.section.name}</a>: {f.n} unit result(s) show mixed signals. A short conversation usually settles it.</p>
            ))}
        </div>
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="panel">
          <h3>Export class report</h3>
          <p className="note">One row per student per class: overall unit results, lab records submitted and marked, average lab mark and builds in the period. Opens in Excel. Share it with your college if needed.</p>
          <p><a className="btn" href="/guide/export?period=week" download>Weekly report (last 7 days)</a>{" "}
            <a className="btn" href="/guide/export?period=month" download>Monthly report (last 30 days)</a></p>
        </div>
        <RefreshMirrors back="/guide" status={sp.refresh} />
      </div>
    </Shell>
  );
}
