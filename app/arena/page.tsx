import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type ArenaItem } from "@/lib/personal";
import { postArenaItem } from "./actions";

export const dynamic = "force-dynamic";

/** Arena for guides, the principal and the LearnSelf team: post items and see entries. */
export default async function ArenaManage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("teacher", "admin", "team");
  const supabase = await supabaseServer();
  const [{ data }, college] = await Promise.all([
    supabase.from("arena_item").select("*").order("created_at", { ascending: false }),
    collegeName(),
  ]);
  const items = (data ?? []) as ArenaItem[];
  const mine = items.filter((i) => i.posted_by === me.id || me.role === "team");
  const others = items.filter((i) => !mine.includes(i));
  const counts = new Map<string, number>();
  await Promise.all(mine.map(async (i) => {
    const { data: e } = await supabase.rpc("arena_entries_for", { p_item: i.id });
    counts.set(i.id, (e ?? []).length);
  }));
  const row = (i: ArenaItem, own: boolean) => (
    <a key={i.id} className="row" href={own ? `/arena/${i.id}` : undefined}>
      <span><b>{i.title}</b><br /><span className="note">{KIND_LABEL[i.kind]} · {i.status === "open" ? "Open" : "Closed"}{i.closes_on ? ` · closes ${i.closes_on}` : ""}{own ? ` · ${counts.get(i.id) ?? 0} submitted entr${counts.get(i.id) === 1 ? "y" : "ies"}` : ""}</span></span>
      {own && <span>›</span>}
    </a>
  );

  return (
    <Shell me={me} college={college}>
      <h1>Arena</h1>
      <p className="lede">Post real problems for students to solve in teams: challenges, hackathons, government projects with grants, research and internship calls. Students see items closest to their subjects first. Events go on the College page.</p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="stack">
          <div className="panel">
            <h3>Posted by {me.role === "team" ? "anyone" : "me"}</h3>
            {mine.length === 0 ? <p className="note">Nothing posted yet.</p> : <div className="list">{mine.map((i) => row(i, true))}</div>}
          </div>
          {others.length > 0 && <div className="panel"><h3>Posted by others</h3><div className="list">{others.map((i) => row(i, false))}</div></div>}
        </div>
        <div className="panel">
          <h3>Post to the Arena</h3>
          <form className="f" action={postArenaItem}>
            <label>Type
              <select name="kind" defaultValue="challenge">{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <label>Title<input name="title" required maxLength={200} /></label>
            <label>One-line summary<input name="summary" maxLength={500} /></label>
            <label>Details: what students should make or find, and how it will be judged<textarea name="details" maxLength={5000}
              placeholder={"Task: what to make or find\nWho can take part (eligibility):\nPrizes or credit:\nKey dates and how to submit:\nHow it will be judged:"} /></label>
            <label>Related subject codes (optional, e.g. BP104T, BP105T)<input name="subject_codes" maxLength={300} /></label>
            <label>Largest team size<input name="team_size_max" type="number" min={1} max={10} defaultValue={4} /></label>
            <label>Closes on (optional)<input name="closes_on" type="date" /></label>
            <label>Official link (optional, for government or outside calls)<input name="source_url" type="url" maxLength={500} /></label>
            <button type="submit">Post</button>
          </form>
        </div>
      </div>
    </Shell>
  );
}
