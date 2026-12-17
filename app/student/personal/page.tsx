import Shell from "@/components/Shell";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, PROJECT_STATUS, buildPrompt, closesText, isOpenNow, myTeams, rankArena, shownSubjectCodes, type ArenaItem } from "@/lib/personal";
import { answerInvite } from "./actions";

export const dynamic = "force-dynamic";

export default async function PersonalHome() {
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: subjects }, { data: items }, { data: events }, { data: updates }, teams, shown, college, { count: buildCount }] = await Promise.all([
    supabase.from("subject").select("code, name").eq("syllabus_version_id", ctx.syllabus_version_id).eq("semester", ctx.semester).eq("kind", "theory").order("code"),
    supabase.from("arena_item").select("*").eq("status", "open"),
    supabase.from("college_event").select("id, title, starts_on, ends_on").gte("starts_on", today).order("starts_on").limit(5),
    supabase.from("domain_update").select("id, title, summary, source_url, published_on").order("published_on", { ascending: false }).limit(5),
    myTeams(ctx.person_id),
    shownSubjectCodes(),
    collegeName(),
    supabase.from("build").select("id", { count: "exact", head: true }).eq("student_id", ctx.person_id).eq("mode", "personal").eq("status", "submitted"),
  ]);
  const semCodes = new Set((subjects ?? []).map((s) => s.code));
  const top = rankArena(((items ?? []) as ArenaItem[]).filter((i) => isOpenNow(i, today)), shown, semCodes).slice(0, 3);
  const projects = [...teams.owned, ...teams.joined];

  return (
    <Shell me={me} college={college}>
      <h1>Personal mode</h1>
      <p className="lede">Your own projects, your teams, the Arena and what is happening in pharmacy. It all counts in your mirror.</p>

      {teams.invites.length > 0 && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h3>Team invites</h3>
          {teams.invites.map((p) => (
            <div key={p.id} className="row">
              <span>You are invited to <b>{p.title}</b></span>
              <span className="inline">
                <form action={answerInvite}><input type="hidden" name="project_id" value={p.id} /><button name="answer" value="accept" type="submit">Join</button></form>
                <form action={answerInvite}><input type="hidden" name="project_id" value={p.id} /><button className="ghost" name="answer" value="decline" type="submit">No thanks</button></form>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="grid2">
        <div className="stack">
          <div className="panel">
            <h3>Build something real</h3>
            <p>{buildPrompt((subjects ?? []).map((s) => s.name))}</p>
            <p className="note">{buildCount ? `You have submitted ${buildCount} personal build${buildCount === 1 ? "" : "s"} so far.` : "No submitted personal builds yet."}</p>
            <a className="btn" href="/student/projects#new">Start a project</a>
          </div>
          <div className="panel">
            <h3>My projects and teams</h3>
            {projects.length === 0 ? <p className="note">No projects yet. Start one, or join a classmate&apos;s team.</p> :
              <div className="list">{projects.map((p) => (
                <a key={p.id} className="row" href={`/student/projects/${p.id}`}><span>{p.title}</span><span className="chip">{PROJECT_STATUS[p.status] ?? p.status}</span></a>
              ))}</div>}
            <p><a href="/student/projects">All projects and open teams</a> · <a href="/student/portfolio">My portfolio</a> · <a href="/student/ask">Ask a guide</a></p>
          </div>
        </div>
        <div className="stack">
          <div className="panel">
            <h3>In the Arena</h3>
            {top.length === 0 ? <p className="note">Nothing open right now.</p> : top.map((i) => (
              <a key={i.id} className="row" href={`/student/arena/${i.id}`} style={{ marginBottom: 6 }}>
                <span>{i.title}<br /><span className="note">{KIND_LABEL[i.kind]}{closesText(i.closes_on, today) ? ` · ${closesText(i.closes_on, today)}` : ""}</span></span><span>›</span>
              </a>
            ))}
            <a href="/student/arena">Open the Arena</a>
          </div>
          <div className="panel">
            <h3>College events</h3>
            {(events ?? []).length === 0 ? <p className="note">No upcoming events.</p> :
              <ul>{(events ?? []).map((e) => <li key={e.id}>{e.title} · {e.starts_on}{e.ends_on && e.ends_on !== e.starts_on ? ` to ${e.ends_on}` : ""}</li>)}</ul>}
          </div>
          <div className="panel">
            <h3>Pharmacy today</h3>
            {(updates ?? []).length === 0 ? <p className="note">No updates yet.</p> : (updates ?? []).map((u) => (
              <p key={u.id}><b>{u.source_url ? <a href={u.source_url} target="_blank" rel="noreferrer">{u.title}</a> : u.title}</b>
                {u.summary ? <><br /><span className="note">{u.summary}</span></> : null}</p>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  );
}
