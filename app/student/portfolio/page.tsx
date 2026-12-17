import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { addToPortfolio, removeFromPortfolio, setPortfolioVisibility } from "../personal/actions";

export const dynamic = "force-dynamic";

export default async function Portfolio({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const [{ data: items }, { data: builds }, { data: projects }, college] = await Promise.all([
    supabase.from("portfolio_item").select("id, title, description, visibility, build_id, project_id, created_at").eq("student_id", ctx.person_id).order("created_at", { ascending: false }),
    supabase.from("build").select("id, title, mode, data").eq("student_id", ctx.person_id).eq("status", "submitted").order("updated_at", { ascending: false }),
    supabase.from("project").select("id, title, summary").eq("owner_id", ctx.person_id),
    collegeName(),
  ]);
  const usedBuilds = new Set((items ?? []).map((i) => i.build_id).filter(Boolean));
  const usedProjects = new Set((items ?? []).map((i) => i.project_id).filter(Boolean));
  const candidates = [
    ...(builds ?? []).filter((b) => !usedBuilds.has(b.id)).map((b) => ({ key: `b-${b.id}`, kind: b.mode === "academic" ? "Topic build" : "Personal build", build_id: b.id, project_id: "", title: b.title, description: (b.data as Record<string, string>)?.what ?? "" })),
    ...(projects ?? []).filter((p) => !usedProjects.has(p.id)).map((p) => ({ key: `p-${p.id}`, kind: "Project", build_id: "", project_id: p.id, title: p.title, description: p.summary ?? "" })),
  ];

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/personal">Personal</a> › Portfolio</p>
      <h1>My portfolio</h1>
      <Flash err={sp.err} />
      <p className="lede">You choose what goes in and who sees it. &quot;College&quot; means students and guides in your college. Nothing here is public.</p>
      <div className="grid2">
        <div className="panel">
          <h3>In my portfolio</h3>
          {(items ?? []).length === 0 ? <p className="note">Empty for now. Add a build or a project.</p> : (items ?? []).map((i) => (
            <div key={i.id} className="item">
              <p><b>{i.title}</b> <span className="chip">{i.visibility === "college" ? "College" : "Only me"}</span></p>
              {i.description && <p className="note">{i.description.slice(0, 300)}</p>}
              <div className="inline">
                <form action={setPortfolioVisibility}><input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="visibility" value={i.visibility === "college" ? "private" : "college"} />
                  <button className="ghost" type="submit">{i.visibility === "college" ? "Make private" : "Share with college"}</button></form>
                <form action={removeFromPortfolio}><input type="hidden" name="id" value={i.id} /><button className="ghost" type="submit">Remove</button></form>
              </div>
            </div>
          ))}
        </div>
        <div className="panel">
          <h3>Add to portfolio</h3>
          {candidates.length === 0 ? <p className="note">Submitted builds and projects you started show up here.</p> : candidates.map((c) => (
            <form key={c.key} className="item f" action={addToPortfolio}>
              <input type="hidden" name="build_id" value={c.build_id} />
              <input type="hidden" name="project_id" value={c.project_id} />
              <input type="hidden" name="title" value={c.title} />
              <input type="hidden" name="description" value={c.description.slice(0, 2000)} />
              <p><b>{c.title}</b> <span className="chip">{c.kind}</span></p>
              <div className="inline">
                <select name="visibility" defaultValue="private"><option value="private">Only me</option><option value="college">College</option></select>
                <button className="ghost" type="submit">Add</button>
              </div>
            </form>
          ))}
        </div>
      </div>
    </Shell>
  );
}
