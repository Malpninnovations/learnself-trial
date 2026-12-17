import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { PROJECT_STATUS, directory, myTeams } from "@/lib/personal";
import { createProject, requestJoin } from "../personal/actions";

export const dynamic = "force-dynamic";

export default async function Projects({ searchParams }: { searchParams: Promise<{ err?: string; for?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const [teams, people, college, { data: open }, { data: mine }, { data: forItem }] = await Promise.all([
    myTeams(ctx.person_id),
    directory(),
    collegeName(),
    supabase.from("project").select("id, title, summary, owner_id, status, project_member(person_id, status)")
      .eq("visibility", "college").eq("looking_for_members", true).neq("owner_id", ctx.person_id).order("updated_at", { ascending: false }),
    supabase.from("project_member").select("project_id, status").eq("person_id", ctx.person_id),
    sp.for ? supabase.from("arena_item").select("id, title").eq("id", sp.for).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const myStatus = new Map((mine ?? []).map((m) => [m.project_id, m.status]));
  type Open = { id: string; title: string; summary: string | null; owner_id: string; status: string; project_member: { person_id: string; status: string }[] };

  const card = (p: { id: string; title: string; status: string }, role: string) => (
    <a key={p.id} className="row" href={`/student/projects/${p.id}`}><span>{p.title}<br /><span className="note">{role}</span></span><span className="chip">{PROJECT_STATUS[p.status] ?? p.status}</span></a>
  );

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/personal">Personal</a> › Projects</p>
      <h1>Projects and teams</h1>
      <p className="lede">A project is also your team. Start one and invite classmates, or ask to join a team that is looking for members.</p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="stack">
          <div className="panel">
            <h3>Mine</h3>
            {teams.owned.length + teams.joined.length === 0 ? <p className="note">No projects yet.</p> :
              <div className="list">{teams.owned.map((p) => card(p, "You started this"))}{teams.joined.map((p) => card(p, "Team member"))}</div>}
          </div>
          <div className="panel" id="new">
            <h3>Start a project</h3>
            {forItem && <p className="note">For the Arena item <b>{forItem.title}</b>. You will go back to it after creating the team.</p>}
            <form className="f" action={createProject}>
              {forItem && <input type="hidden" name="arena_item" value={forItem.id} />}
              <label>Title<input name="title" required maxLength={200} defaultValue={forItem ? `Team for: ${forItem.title.replace(/^\[Sample\]\s*/, "")}` : ""} /></label>
              <label>What is it?<textarea name="summary" maxLength={2000} /></label>
              <label>Who can see it
                <select name="visibility" defaultValue="private"><option value="private">Only me and my team</option><option value="college">Everyone in my college</option></select>
              </label>
              <label className="check"><input type="checkbox" name="looking" /> Looking for team members (needs &quot;Everyone in my college&quot;)</label>
              <button type="submit">Create project</button>
            </form>
          </div>
        </div>
        <div className="panel">
          <h3>Teams looking for members</h3>
          {((open ?? []) as unknown as Open[]).length === 0 ? <p className="note">No open teams right now.</p> :
            ((open ?? []) as unknown as Open[]).map((p) => {
              const st = myStatus.get(p.id);
              const size = 1 + p.project_member.filter((m) => m.status === "active").length;
              return (
                <div key={p.id} className="item">
                  <p><b>{p.title}</b> <span className="chip">{PROJECT_STATUS[p.status] ?? p.status}</span></p>
                  {p.summary && <p className="note">{p.summary}</p>}
                  <p className="note">Started by {people.get(p.owner_id)?.full_name ?? "a classmate"} · {size} in team</p>
                  {st === "active" ? <a href={`/student/projects/${p.id}`}>You are in this team</a> :
                    st === "requested" ? <p className="note">Request sent. Waiting for the owner.</p> :
                    st === "invited" ? <a href="/student/personal">You have an invite. Answer it on Personal.</a> :
                    <form action={requestJoin}><input type="hidden" name="project_id" value={p.id} /><button className="ghost" type="submit">Ask to join</button></form>}
                </div>
              );
            })}
        </div>
      </div>
    </Shell>
  );
}
