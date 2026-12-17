import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { studentContext, collegeName, canSubmit } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { PROJECT_STATUS, directory } from "@/lib/personal";
import { openTeamChat } from "../../../chat/actions";
import { answerRequest, deleteBuild, deleteProject, inviteMember, removeMember, requestReview, saveProjectBuild, updateProject } from "../../personal/actions";
import { VERDICT } from "@/lib/mirror";

export const dynamic = "force-dynamic";

type Build = { id: string; student_id: string; title: string; status: string; topic_id: string | null; data: Record<string, string>; updated_at: string };

export default async function ProjectPage({ params, searchParams }:
  { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; edit?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const { data: project } = await supabase.from("project")
    .select("id, owner_id, title, summary, visibility, looking_for_members, status").eq("id", id).maybeSingle();
  if (!project) notFound();
  const [{ data: members }, { data: builds }, { data: entries }, { data: topics }, people, college, { data: reviews }, { data: assigns }] = await Promise.all([
    supabase.from("project_member").select("person_id, status").eq("project_id", id),
    supabase.from("build").select("id, student_id, title, status, topic_id, data, updated_at").eq("project_id", id).order("updated_at", { ascending: false }),
    supabase.from("arena_entry").select("id, status, item:item_id(id, title)").eq("project_id", id),
    supabase.from("topic").select("id, title, unit:unit_id!inner(number, subject:subject_id!inner(code, semester, syllabus_version_id))")
      .eq("unit.subject.semester", ctx.semester).eq("unit.subject.syllabus_version_id", ctx.syllabus_version_id),
    directory(),
    collegeName(),
    supabase.from("build_review").select("build_id, requested_to, requested_at, verdict, comment").eq("student_id", ctx.person_id),
    supabase.from("teacher_assignment").select("teacher_id").eq("section_id", ctx.section_id),
  ]);
  const reviewOf = new Map((reviews ?? []).map((r) => [r.build_id, r]));
  const myGuides = [...new Set((assigns ?? []).map((x) => x.teacher_id))];
  const isOwner = project.owner_id === ctx.person_id;
  const mem = members ?? [];
  const active = mem.filter((m) => m.status === "active");
  const inTeam = isOwner || active.some((m) => m.person_id === ctx.person_id);
  const name = (pid: string) => people.get(pid)?.full_name ?? "Classmate";
  const taken = new Set([project.owner_id, ...mem.map((m) => m.person_id)]);
  const classmates = [...people.values()].filter((p) => p.role === "student" && !taken.has(p.person_id));
  const topicList = ((topics ?? []) as unknown as { id: string; title: string; unit: { number: number; subject: { code: string } } }[])
    .sort((a, b) => (a.unit.subject.code + a.unit.number + a.title).localeCompare(b.unit.subject.code + b.unit.number + b.title));
  const topicName = new Map(topicList.map((t) => [t.id, `${t.unit.subject.code} U${t.unit.number}: ${t.title}`]));
  const editing = (builds ?? []).find((b) => b.id === sp.edit && b.student_id === ctx.person_id && b.status === "draft") as Build | undefined;
  const allowed = canSubmit(ctx);

  return (
    <Shell me={me} college={college}>
      <p className="note"><a href="/student/personal">Personal</a> › <a href="/student/projects">Projects</a></p>
      <h1>{project.title}</h1>
      <p className="lede">{PROJECT_STATUS[project.status]} · {project.visibility === "college" ? "Visible to your college" : "Only your team"}{project.looking_for_members ? " · Looking for members" : ""}</p>
      <Flash err={sp.err} />
      {project.summary && <p>{project.summary}</p>}

      <div className="grid2">
        <div className="stack">
          <div className="panel">
            <h3>Builds</h3>
            <p className="note">Each build is one real step: what you made, a link to it, and what you learned. If it uses a topic from your subjects, name it and it counts in your mirror.</p>
            {(builds ?? []).length === 0 ? <p className="note">No builds yet.</p> : ((builds ?? []) as Build[]).map((b) => (
              <div key={b.id} className="item">
                <p><b>{b.title}</b> <span className="chip">{b.status === "submitted" ? "Submitted" : "Draft"}</span></p>
                <p className="note">By {b.student_id === ctx.person_id ? "you" : name(b.student_id)}{b.topic_id && topicName.get(b.topic_id) ? ` · ${topicName.get(b.topic_id)}` : ""}</p>
                {b.data?.what && <p>{b.data.what}</p>}
                {b.data?.link && <p><a href={b.data.link} target="_blank" rel="noreferrer">{b.data.link}</a></p>}
                {b.student_id === ctx.person_id && b.status === "draft" && <a href={`?edit=${b.id}#build`}>Continue this draft</a>}
                {b.student_id === ctx.person_id && !reviewOf.get(b.id)?.verdict && (
                  <details><summary className="note" style={{ cursor: "pointer" }}>Delete this build</summary>
                    <form className="f" action={deleteBuild}>
                      <input type="hidden" name="build_id" value={b.id} /><input type="hidden" name="project_id" value={id} />
                      <p className="note">This removes the build, its place in your portfolio and anything it added to your mirror. It cannot be undone.</p>
                      <label className="check"><input type="checkbox" name="confirm" value="yes" required /> Yes, delete &quot;{b.title}&quot;</label>
                      <div className="inline"><button className="ghost" type="submit">Delete build</button></div>
                    </form>
                  </details>
                )}
                {(() => {
                  const rv = reviewOf.get(b.id);
                  if (b.student_id !== ctx.person_id || b.status !== "submitted") return null;
                  if (rv?.verdict) return <div className="reply"><p><b>Review:</b> <span className="chip">{VERDICT[rv.verdict]}</span></p>{rv.comment && <p>{rv.comment}</p>}</div>;
                  if (rv?.requested_at) return <p className="note">Review asked for {rv.requested_at.slice(0, 10)}{rv.requested_to ? ` from ${name(rv.requested_to)}` : " from your guides"}. Waiting.</p>;
                  return (
                    <details><summary className="note" style={{ cursor: "pointer" }}>Want feedback? Ask for a review</summary>
                      <form className="f" action={requestReview}>
                        <input type="hidden" name="build_id" value={b.id} /><input type="hidden" name="project_id" value={id} />
                        <label>From
                          <select name="guide_id" defaultValue="">
                            <option value="">Any of my guides</option>
                            {myGuides.map((g) => <option key={g} value={g}>{name(g)}</option>)}
                          </select>
                        </label>
                        <input type="hidden" name="kind" value="guide" />
                        <label>What do you want feedback on?<input name="note" maxLength={1000} /></label>
                        <div className="inline"><button className="ghost" type="submit">Ask for review</button></div>
                      </form>
                    </details>
                  );
                })()}
              </div>
            ))}
          </div>
          {inTeam && (
            <div className="panel" id="build">
              <h3>{editing ? "Continue your build" : "Add a build"}</h3>
              <form className="f" action={saveProjectBuild}>
                <input type="hidden" name="project_id" value={id} />
                {editing && <input type="hidden" name="build_id" value={editing.id} />}
                <label>Title<input name="title" maxLength={200} defaultValue={editing?.title ?? ""} required /></label>
                <label>What you made and how<textarea name="what" defaultValue={editing?.data?.what ?? ""} /></label>
                <label>Link to your file, photo or video<input name="link" defaultValue={editing?.data?.link ?? ""} /></label>
                <label>What you learned while building it<textarea name="reflection" defaultValue={editing?.data?.reflection ?? ""} /></label>
                <label>Topic it uses most (optional)
                  <select name="topic_id" defaultValue={editing?.topic_id ?? ""}>
                    <option value="">None / outside my subjects</option>
                    {topicList.map((t) => <option key={t.id} value={t.id}>{topicName.get(t.id)}</option>)}
                  </select>
                </label>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button className="ghost" name="intent" value="draft" type="submit">Save draft</button>
                  <button name="intent" value="submit" type="submit" disabled={!allowed}>Submit build</button>
                  {editing && <a href={`/student/projects/${id}`}>Cancel</a>}
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="stack">
          <div className="panel">
            <h3>Team</h3>
            <ul>
              <li>{name(project.owner_id)}{isOwner ? " (you)" : ""} · started it</li>
              {active.map((m) => (
                <li key={m.person_id}>{name(m.person_id)}{m.person_id === ctx.person_id ? " (you)" : ""}
                  {isOwner && <form action={removeMember} style={{ display: "inline", marginLeft: 8 }}>
                    <input type="hidden" name="project_id" value={id} /><input type="hidden" name="person_id" value={m.person_id} />
                    <button className="ghost" type="submit">Remove</button></form>}
                </li>
              ))}
            </ul>
            {isOwner && mem.filter((m) => m.status === "requested").map((m) => (
              <div key={m.person_id} className="row">
                <span>{name(m.person_id)} asked to join</span>
                <span className="inline">
                  <form action={answerRequest}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="person_id" value={m.person_id} /><button name="answer" value="accept" type="submit">Accept</button></form>
                  <form action={answerRequest}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="person_id" value={m.person_id} /><button className="ghost" name="answer" value="decline" type="submit">Decline</button></form>
                </span>
              </div>
            ))}
            {isOwner && mem.some((m) => m.status === "invited") && <p className="note">Invited: {mem.filter((m) => m.status === "invited").map((m) => name(m.person_id)).join(", ")}</p>}
            {isOwner && (
              <form className="f" action={inviteMember} style={{ marginTop: 10 }}>
                <input type="hidden" name="project_id" value={id} />
                <label>Invite a classmate
                  <select name="person_id" required defaultValue="">
                    <option value="" disabled>Choose…</option>
                    {classmates.map((p) => <option key={p.person_id} value={p.person_id}>{p.full_name}{p.section ? ` · ${p.section}` : ""}</option>)}
                  </select>
                </label>
                <button className="ghost" type="submit">Send invite</button>
              </form>
            )}
            {inTeam && (
              <form action={openTeamChat} style={{ marginTop: 10 }}><input type="hidden" name="project_id" value={id} /><button className="ghost" type="submit">Open team chat</button></form>
            )}
            {!isOwner && inTeam && (
              <form action={removeMember} style={{ marginTop: 10 }}><input type="hidden" name="project_id" value={id} /><button className="ghost" type="submit">Leave this team</button></form>
            )}
          </div>

          <div className="panel">
            <h3>Arena entries</h3>
            {(entries ?? []).length === 0 ? <p className="note">This team has not entered anything in the Arena yet. <a href="/student/arena">Browse the Arena</a></p> :
              <ul>{((entries ?? []) as unknown as { id: string; status: string; item: { id: string; title: string } }[]).map((e) => (
                <li key={e.id}><a href={`/student/arena/${e.item.id}`}>{e.item.title}</a> · {e.status === "submitted" ? "Submitted" : "Draft"}</li>
              ))}</ul>}
          </div>

          {isOwner && (
            <div className="panel">
              <h3>Project settings</h3>
              <form className="f" action={updateProject}>
                <input type="hidden" name="project_id" value={id} />
                <label>Title<input name="title" defaultValue={project.title} maxLength={200} required /></label>
                <label>What is it?<textarea name="summary" defaultValue={project.summary ?? ""} maxLength={2000} /></label>
                <label>Stage
                  <select name="status" defaultValue={project.status}>{Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </label>
                <label>Who can see it
                  <select name="visibility" defaultValue={project.visibility}><option value="private">Only me and my team</option><option value="college">Everyone in my college</option></select>
                </label>
                <label className="check"><input type="checkbox" name="looking" defaultChecked={project.looking_for_members} /> Looking for team members</label>
                <button className="ghost" type="submit">Save settings</button>
              </form>
              <details style={{ marginTop: 12 }}><summary className="note" style={{ cursor: "pointer" }}>Delete this project</summary>
                <form className="f" action={deleteProject}>
                  <input type="hidden" name="project_id" value={id} />
                  <p className="note">This deletes the project, its team chat, draft Arena entries and your own builds in it (builds a guide reviewed stay). Teammates keep their builds. It cannot be undone.</p>
                  <label className="check"><input type="checkbox" name="confirm" value="yes" required /> Yes, delete &quot;{project.title}&quot;</label>
                  <div className="inline"><button className="ghost" type="submit">Delete project</button></div>
                </form>
              </details>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
