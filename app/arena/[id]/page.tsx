import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type ArenaItem } from "@/lib/personal";
import { deleteArenaItem, setArenaStatus } from "../actions";

export const dynamic = "force-dynamic";

type Entry = { entry_id: string; team: string; members: string[]; note: string | null; link: string | null; build_title: string | null; build_link: string | null; submitted_at: string };

export default async function ArenaItemManage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireRole("teacher", "admin", "team");
  const supabase = await supabaseServer();
  const { data: item } = await supabase.from("arena_item").select("*").eq("id", id).maybeSingle();
  if (!item) notFound();
  const i = item as ArenaItem;
  const own = i.posted_by === me.id || me.role === "team";
  const [{ data: entries }, college] = await Promise.all([
    own ? supabase.rpc("arena_entries_for", { p_item: id }) : Promise.resolve({ data: [] }),
    collegeName(),
  ]);
  const list = (entries ?? []) as Entry[];

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/arena">Arena</a> › {KIND_LABEL[i.kind]}</p>
      <h1>{i.title}</h1>
      <p className="tags">
        <span className="chip">{KIND_LABEL[i.kind]}</span><span className="chip">{i.status === "open" ? "Open" : "Closed"}</span>
        <span className="chip">{i.team_size_max === 1 ? "Solo" : `Teams up to ${i.team_size_max}`}</span>
        {i.closes_on && <span className="chip">Closes {i.closes_on}</span>}
        {i.subject_codes.map((c) => <span key={c} className="code">{c}</span>)}
      </p>
      <div className="grid2">
        <div className="stack">
          <div className="panel">
            {i.summary && <p><b>{i.summary}</b></p>}
            {i.details && <p style={{ whiteSpace: "pre-wrap" }}>{i.details}</p>}
            {i.source_url && <p><a href={i.source_url} target="_blank" rel="noreferrer">Official page</a></p>}
          </div>
          {own && (
            <div className="panel inline">
              <form action={setArenaStatus}><input type="hidden" name="id" value={id} />
                <input type="hidden" name="status" value={i.status === "open" ? "closed" : "open"} />
                <button className="ghost" type="submit">{i.status === "open" ? "Close to new entries" : "Reopen"}</button></form>
              <form action={deleteArenaItem}><input type="hidden" name="id" value={id} /><button className="ghost" type="submit">Delete item</button></form>
            </div>
          )}
        </div>
        <div className="panel">
          <h3>Submitted entries ({list.length})</h3>
          {!own ? <p className="note">Only the person who posted this item sees its entries.</p> :
            list.length === 0 ? <p className="note">No entries yet. Teams see their drafts; you see entries once submitted.</p> :
            list.map((e) => (
              <div key={e.entry_id} className="item">
                <p><b>{e.team}</b> <span className="note">· {e.submitted_at.slice(0, 10)}</span></p>
                <p className="note">{e.members.join(", ")}</p>
                {e.note && <p>{e.note}</p>}
                {e.link && <p><a href={e.link} target="_blank" rel="noreferrer">{e.link}</a></p>}
                {e.build_title && <p className="note">Build: {e.build_link ? <a href={e.build_link} target="_blank" rel="noreferrer">{e.build_title}</a> : e.build_title}</p>}
              </div>
            ))}
        </div>
      </div>
    </Shell>
  );
}
