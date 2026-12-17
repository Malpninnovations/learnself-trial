import Shell from "@/components/Shell";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, closesText, isOpenNow, myTeams, rankArena, shownSubjectCodes, type ArenaItem } from "@/lib/personal";

export const dynamic = "force-dynamic";

export default async function Arena({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; subject?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: allItems }, { data: subjects }, { data: events }, shown, college, teams] = await Promise.all([
    supabase.from("arena_item").select("*").eq("status", "open"),
    supabase.from("subject").select("code").eq("syllabus_version_id", ctx.syllabus_version_id).eq("semester", ctx.semester),
    supabase.from("college_event").select("id, title, description, starts_on, ends_on").gte("starts_on", today).order("starts_on"),
    shownSubjectCodes(),
    collegeName(),
    myTeams(ctx.person_id),
  ]);
  // Past the closing date means closed, even if nobody changed the status.
  const items = ((allItems ?? []) as ArenaItem[]).filter((i) => isOpenNow(i, today));
  const teamIds = [...teams.owned, ...teams.joined].map((p) => p.id);
  const { data: myEntries } = teamIds.length
    ? await supabase.from("arena_entry").select("item_id, status").in("project_id", teamIds)
    : { data: [] as { item_id: string; status: string }[] };
  const entered = new Map<string, string>();
  (myEntries ?? []).forEach((e) => { if (entered.get(e.item_id) !== "submitted") entered.set(e.item_id, e.status); });
  const q = (sp.q ?? "").trim().toLowerCase();
  const semCodes = new Set((subjects ?? []).map((s) => s.code));
  let ranked = rankArena(items, shown, semCodes);
  if (sp.kind && KIND_LABEL[sp.kind]) ranked = ranked.filter((i) => i.kind === sp.kind);
  if (sp.subject) ranked = ranked.filter((i) => i.subject_codes.includes(sp.subject!));
  if (q) ranked = ranked.filter((i) => `${i.title} ${i.summary ?? ""} ${i.details ?? ""}`.toLowerCase().includes(q));
  const kinds = Object.keys(KIND_LABEL).filter((k) => items.some((i) => i.kind === k));
  const itemCodes = [...new Set(items.flatMap((i) => i.subject_codes))].sort();

  return (
    <Shell me={me} college={college}>
      <h1>Arena</h1>
      <p className="lede">Real problems to solve with your team: challenges, hackathons, government projects, research and internships posted in your college. Items tied to subjects you have shown, then this semester&apos;s subjects, come first. Everything is open to you.</p>
      <form className="inline" method="get" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {sp.kind && <input type="hidden" name="kind" value={sp.kind} />}
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search the Arena" aria-label="Search the Arena" />
        {itemCodes.length > 0 && (
          <select name="subject" defaultValue={sp.subject ?? ""} aria-label="Subject">
            <option value="">All subjects</option>
            {itemCodes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <button className="ghost" type="submit">Filter</button>
        {(q || sp.subject) && <a href={sp.kind ? `?kind=${sp.kind}` : "/student/arena"}>Clear</a>}
      </form>
      {kinds.length > 1 && (
        <nav className="tabs">
          <a className={!sp.kind ? "on" : ""} href="/student/arena">All</a>
          {kinds.map((k) => <a key={k} className={sp.kind === k ? "on" : ""} href={`?kind=${k}`}>{KIND_LABEL[k]}</a>)}
        </nav>
      )}
      <div className="grid2">
        <div className="stack">
          {ranked.length === 0 ? <div className="panel"><p className="note">{q || sp.subject ? "Nothing matches. Try another search." : "Nothing open right now. Guides and your college post new items here."}</p></div> :
            ranked.map((i) => (
              <a key={i.id} className="row" href={`/student/arena/${i.id}`}>
                <span>
                  <b>{i.title}</b>
                  {i.summary && <><br /><span className="note">{i.summary}</span></>}
                  <span className="tags">
                    <span className="chip">{KIND_LABEL[i.kind]}</span>
                    <span className="chip">{i.team_size_max === 1 ? "Solo" : `Teams up to ${i.team_size_max}`}</span>
                    {closesText(i.closes_on, today) && <span className="chip">{closesText(i.closes_on, today)}</span>}
                    {entered.has(i.id) && <span className="chip">{entered.get(i.id) === "submitted" ? "Your team submitted" : "Your team has a draft"}</span>}
                    {i.subject_codes.map((c) => <span key={c} className="code">{c}</span>)}
                  </span>
                </span>
                <span>›</span>
              </a>
            ))}
        </div>
        <div className="panel">
          <h3>College events</h3>
          {(events ?? []).length === 0 ? <p className="note">No upcoming events.</p> : (events ?? []).map((e) => (
            <div key={e.id} className="item">
              <p><b>{e.title}</b></p>
              <p className="note">{e.starts_on}{e.ends_on && e.ends_on !== e.starts_on ? ` to ${e.ends_on}` : ""}</p>
              {e.description && <p>{e.description}</p>}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
