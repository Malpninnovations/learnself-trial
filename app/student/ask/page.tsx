import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { directory } from "@/lib/personal";
import { askGuide, closeMyRequest } from "../personal/actions";
import { inviteToChat } from "../../chat/actions";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { open: "Waiting for a guide", claimed: "A guide picked this up", answered: "Answered", closed: "Closed" };

export default async function AskGuide({ searchParams }: { searchParams: Promise<{ err?: string; topic?: string; show?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const [{ data: reqs }, { data: assigns }, people, college] = await Promise.all([
    supabase.from("guide_request").select("id, topic, details, reply, status, guide_id, created_at").eq("student_id", ctx.person_id).order("created_at", { ascending: false }),
    supabase.from("teacher_assignment").select("teacher_id, subject:subject_id(code)").eq("section_id", ctx.section_id),
    directory(),
    collegeName(),
  ]);
  const myGuides = new Map<string, string[]>();
  for (const a of (assigns ?? []) as unknown as { teacher_id: string; subject: { code: string } }[]) {
    myGuides.set(a.teacher_id, [...(myGuides.get(a.teacher_id) ?? []), a.subject.code]);
  }
  const name = (pid: string | null) => (pid ? people.get(pid)?.full_name ?? "Guide" : "Any of my guides");
  // Each request is its own thread. Waiting and answered ones show first; closed ones stay out of the way.
  const show = ["waiting", "answered", "closed", "all"].includes(sp.show ?? "") ? sp.show! : "active";
  const all = reqs ?? [];
  const list = all.filter((r) => show === "all" ? true : show === "closed" ? r.status === "closed"
    : show === "answered" ? r.status === "answered" : show === "waiting" ? ["open", "claimed"].includes(r.status) : r.status !== "closed");
  const tab = (key: string, label: string) => <a key={key} className={show === key ? "on" : ""} href={key === "active" ? "?" : `?show=${key}`}>{label}</a>;

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/personal">Personal</a> › Ask a guide</p>
      <h1>Ask a guide</h1>
      <p className="lede">Stuck on a build, a lab, an idea or a project? Ask. A guide who teaches you picks it up.</p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="panel">
          <h3>New request</h3>
          <form className="f" action={askGuide}>
            <label>What do you need help with?<input name="topic" required maxLength={300} defaultValue={sp.topic ?? ""} /></label>
            <label>Details<textarea name="details" maxLength={3000} /></label>
            <label>Who
              <select name="guide_id" defaultValue="">
                <option value="">Any of my guides</option>
                {[...myGuides.entries()].map(([id, codes]) => <option key={id} value={id}>{name(id)} · {codes.join(", ")}</option>)}
              </select>
            </label>
            <button type="submit">Send</button>
          </form>
        </div>
        <div className="panel">
          <h3>My requests</h3>
          <nav className="tabs">{[tab("active", "Not closed"), tab("waiting", "Waiting"), tab("answered", "Answered"), tab("closed", "Closed"), tab("all", "All")]}</nav>
          {list.length === 0 ? <p className="note">{all.length === 0 ? "No requests yet." : "Nothing here."}</p> : list.map((r) => (
            <div key={r.id} className="item">
              <p><b>{r.topic}</b> <span className="chip">{STATUS[r.status]}</span></p>
              <p className="note">To {name(r.guide_id)} · {r.created_at.slice(0, 10)}</p>
              {r.details && <p>{r.details}</p>}
              {r.reply && <p className="reply">{r.reply}</p>}
              {r.guide_id && r.status !== "open" && (
                <form action={inviteToChat} style={{ marginBottom: 6 }}>
                  <input type="hidden" name="person_id" value={r.guide_id} />
                  <button className="ghost" type="submit">Message {name(r.guide_id)}</button>
                  <span className="note"> Opens a chat once they accept.</span>
                </form>
              )}
              {r.status !== "closed" && <form action={closeMyRequest}><input type="hidden" name="id" value={r.id} /><button className="ghost" type="submit">{r.reply ? "Done, close it" : "Cancel"}</button></form>}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
