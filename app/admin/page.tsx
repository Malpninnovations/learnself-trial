import Shell from "@/components/Shell";
import { requireRole } from "@/lib/session";
import { supabaseServer } from "@/lib/supabase/server";
import { postCollegeNotice, postEvent } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const me = await requireRole("admin", "team");
  const supabase = await supabaseServer();
  const [{ data: college }, { data: batches }, { data: dir }, { data: notices }, { data: events }] = await Promise.all([
    supabase.from("college").select("name, short_code, affiliation").maybeSingle(),
    supabase.from("batch").select("id, label, current_semester, syllabus:syllabus_version_id(code), section(name)").order("admission_year", { ascending: false }),
    supabase.rpc("directory"),
    supabase.from("notice").select("id, title, posted_at").eq("scope", "college").order("posted_at", { ascending: false }).limit(5),
    supabase.from("college_event").select("id, title, starts_on").order("starts_on").limit(5),
  ]);
  const people = (dir ?? []) as { role: string }[];
  const count = (r: string) => people.filter((p) => p.role === r).length;
  return (
    <Shell me={me} college={college?.name ?? null}>
      <h1>{college?.name}</h1>
      <p className="lede">{college?.affiliation} · Code <span className="code">{college?.short_code}</span></p>
      <div className="grid2">
        <div className="stack">
          <div className="panel">
            <h3>People</h3>
            <p>{count("student")} students · {count("teacher")} guides · {count("admin")} admin</p>
            <p className="note">Changes to people, batches and curriculum go through the LearnSelf team. Student results stay with students and their guides; guides can export class reports to share with the college.</p>
          </div>
          <div className="panel">
            <h3>Batches</h3>
            <table className="data"><thead><tr><th>Batch</th><th>Semester</th><th>Syllabus</th><th>Sections</th></tr></thead><tbody>
              {(batches ?? []).map((b) => <tr key={b.id}><td>{b.label}</td><td>{b.current_semester}</td>
                <td>{(b.syllabus as unknown as { code: string }).code}</td><td>{(b.section as unknown as { name: string }[]).map((s) => s.name).join(", ")}</td></tr>)}
            </tbody></table>
          </div>
        </div>
        <div className="stack">
          <div className="panel">
            <h3>College notices</h3>
            <ul>{(notices ?? []).map((n) => <li key={n.id}>{n.title}</li>)}</ul>
            <form className="f" action={postCollegeNotice}><label>Title<input name="title" required /></label>
              <label>Details<textarea name="body" /></label><button type="submit">Post notice</button></form>
          </div>
          <div className="panel">
            <h3>Events</h3>
            <ul>{(events ?? []).map((e) => <li key={e.id}>{e.title} · {e.starts_on}</li>)}</ul>
            <form className="f" action={postEvent}><label>Title<input name="title" required /></label>
              <label>Starts<input name="starts_on" type="date" required /></label><label>Ends<input name="ends_on" type="date" /></label>
              <label>Details<textarea name="description" /></label><button type="submit">Add event</button></form>
          </div>
        </div>
      </div>
    </Shell>
  );
}
