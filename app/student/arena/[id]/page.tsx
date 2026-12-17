import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName, canSubmit } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, closesText, isOpenNow, myTeams, type ArenaItem } from "@/lib/personal";
import { removeEntry, saveEntry, startEntry } from "../../personal/actions";

export const dynamic = "force-dynamic";

type Entry = { id: string; project_id: string; status: string; note: string | null; link: string | null; build_id: string | null; submitted_at: string | null };

export default async function ArenaItemPage({ params, searchParams }:
  { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const { data: item } = await supabase.from("arena_item").select("*").eq("id", id).maybeSingle();
  if (!item) notFound();
  const i = item as ArenaItem;
  const [teams, { data: entries }, college] = await Promise.all([
    myTeams(ctx.person_id),
    supabase.from("arena_entry").select("id, project_id, status, note, link, build_id, submitted_at").eq("item_id", id),
    collegeName(),
  ]);
  const projects = [...teams.owned, ...teams.joined];
  const byProject = new Map(((entries ?? []) as Entry[]).map((e) => [e.project_id, e]));
  const ids = projects.map((p) => p.id);
  const { data: builds } = ids.length
    ? await supabase.from("build").select("id, project_id, title, status").in("project_id", ids).eq("status", "submitted")
    : { data: [] as { id: string; project_id: string; title: string; status: string }[] };
  const free = projects.filter((p) => !byProject.has(p.id));
  const allowed = canSubmit(ctx);
  const today = new Date().toISOString().slice(0, 10);
  const open = isOpenNow(i, today);   // past the closing date counts as closed

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/arena">Arena</a> › {KIND_LABEL[i.kind]}</p>
      <h1>{i.title}</h1>
      <p className="tags">
        <span className="chip">{KIND_LABEL[i.kind]}</span>
        <span className="chip">{i.team_size_max === 1 ? "Solo" : `Teams up to ${i.team_size_max}`}</span>
        {open && closesText(i.closes_on, today) && <span className="chip">{closesText(i.closes_on, today)}</span>}
        {!open && <span className="chip">Closed</span>}
        {i.subject_codes.map((c) => <span key={c} className="code">{c}</span>)}
      </p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="panel">
          {i.summary && <p><b>{i.summary}</b></p>}
          {i.details && <p style={{ whiteSpace: "pre-wrap" }}>{i.details}</p>}
          {i.source_url && <p><a href={i.source_url} target="_blank" rel="noreferrer">Official page</a></p>}
        </div>
        <div className="stack">
          {projects.filter((p) => byProject.has(p.id)).map((p) => {
            const e = byProject.get(p.id)!;
            const teamBuilds = (builds ?? []).filter((b) => b.project_id === p.id);
            return (
              <div key={p.id} className="panel">
                <h3>Entry from {p.title}</h3>
                {e.status === "submitted" ? (
                  <>
                    <p className="okmsg">Submitted{e.submitted_at ? ` on ${e.submitted_at.slice(0, 10)}` : ""}.</p>
                    {e.note && <p>{e.note}</p>}
                    {e.link && <p><a href={e.link} target="_blank" rel="noreferrer">{e.link}</a></p>}
                    {e.build_id && <p className="note">Build: {teamBuilds.find((b) => b.id === e.build_id)?.title ?? "attached"}</p>}
                  </>
                ) : (
                  <form className="f" action={saveEntry}>
                    <input type="hidden" name="entry_id" value={e.id} />
                    <input type="hidden" name="item_id" value={id} />
                    <label>What your team did<textarea name="note" defaultValue={e.note ?? ""} maxLength={3000} /></label>
                    <label>Link (file, video, code or photos)<input name="link" defaultValue={e.link ?? ""} maxLength={500} /></label>
                    <label>Attach one of the team&apos;s submitted builds
                      <select name="build_id" defaultValue={e.build_id ?? ""}>
                        <option value="">None</option>
                        {teamBuilds.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                      </select>
                    </label>
                    <p className="note">Anyone in the team can edit this draft. Once submitted it is locked.</p>
                    <div className="inline">
                      <button className="ghost" name="intent" value="draft" type="submit">Save draft</button>
                      <button name="intent" value="submit" type="submit" disabled={!allowed || !open}>Submit entry</button>
                    </div>
                  </form>
                )}
                {e.status === "draft" && (
                  <form action={removeEntry} style={{ marginTop: 8 }}>
                    <input type="hidden" name="entry_id" value={e.id} /><input type="hidden" name="item_id" value={id} />
                    <button className="ghost" type="submit">Withdraw draft</button>
                  </form>
                )}
                <p className="note"><a href={`/student/projects/${p.id}`}>Open the team project</a></p>
              </div>
            );
          })}
          {open && (
            <div className="panel">
              <h3>Take part</h3>
              {free.length > 0 ? (
                <form className="f" action={startEntry}>
                  <input type="hidden" name="item_id" value={id} />
                  <label>Enter with
                    <select name="project_id" required>{free.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                  </label>
                  <button type="submit">Start an entry</button>
                </form>
              ) : <p className="note">{projects.length ? "All your teams have entered." : "You need a team first. A team of one is fine."}</p>}
              <p><a href={`/student/projects?for=${id}#new`}>Start a new team for this</a></p>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
