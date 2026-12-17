"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { studentContext, canSubmit, workProblem, cleanLink, isJunk } from "@/lib/student";
import { clip } from "@/lib/personal";

const fail = (to: string, msg: string): never => redirect(`${to}${to.includes("?") ? "&" : "?"}err=${encodeURIComponent(msg)}`);
const projectPath = (id: string) => `/student/projects/${id}`;

// ───────── Projects & teams ─────────
export async function createProject(fd: FormData) {
  const ctx = await studentContext();
  const title = clip(fd.get("title"), 200);
  if (!title) fail("/student/projects", "Give your project a title.");
  const summary = clip(fd.get("summary"), 2000);
  const problem = workProblem([{ label: "The title", value: title }, { label: "What is it?", value: summary }]);
  if (problem) fail("/student/projects", problem);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("project").insert({
    owner_id: ctx.person_id, title, summary: summary || null,
    visibility: fd.get("visibility") === "college" ? "college" : "private",
    looking_for_members: fd.get("looking") === "on",
  }).select("id").single();
  if (error || !data) fail("/student/projects", "Could not create the project.");
  const item = clip(fd.get("arena_item"), 64);
  if (item) redirect(`/student/arena/${item}`);
  redirect(projectPath(data!.id));
}

export async function updateProject(fd: FormData) {
  await studentContext();
  const id = clip(fd.get("project_id"), 64);
  const title = clip(fd.get("title"), 200);
  if (!title) fail(projectPath(id), "Title cannot be empty.");
  const summary = clip(fd.get("summary"), 2000);
  const problem = workProblem([{ label: "The title", value: title }, { label: "What is it?", value: summary }]);
  if (problem) fail(projectPath(id), problem);
  const status = ["idea", "active", "done"].includes(String(fd.get("status"))) ? String(fd.get("status")) : "idea";
  const supabase = await supabaseServer();
  await supabase.from("project").update({
    title, summary: summary || null, status,
    visibility: fd.get("visibility") === "college" ? "college" : "private",
    looking_for_members: fd.get("looking") === "on",
  }).eq("id", id);
  revalidatePath(projectPath(id));
}

export async function inviteMember(fd: FormData) {
  await studentContext();
  const project_id = clip(fd.get("project_id"), 64), person_id = clip(fd.get("person_id"), 64);
  if (!person_id) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from("project_member").insert({ project_id, person_id, status: "invited" });
  if (error) fail(projectPath(project_id), "Could not invite. They may already be in the team or invited.");
  revalidatePath(projectPath(project_id));
}

export async function requestJoin(fd: FormData) {
  const ctx = await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  const supabase = await supabaseServer();
  const { error } = await supabase.from("project_member").insert({ project_id, person_id: ctx.person_id, status: "requested" });
  if (error) fail("/student/projects", "Could not send the request. This team may not be taking members now.");
  revalidatePath("/student/projects");
}

/** Owner accepts or declines a join request. */
export async function answerRequest(fd: FormData) {
  await studentContext();
  const project_id = clip(fd.get("project_id"), 64), person_id = clip(fd.get("person_id"), 64);
  const supabase = await supabaseServer();
  if (fd.get("answer") === "accept")
    await supabase.from("project_member").update({ status: "active" }).eq("project_id", project_id).eq("person_id", person_id).eq("status", "requested");
  else await supabase.from("project_member").delete().eq("project_id", project_id).eq("person_id", person_id);
  revalidatePath(projectPath(project_id));
}

/** Invitee accepts or declines an invite. */
export async function answerInvite(fd: FormData) {
  const ctx = await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  const supabase = await supabaseServer();
  if (fd.get("answer") === "accept")
    await supabase.from("project_member").update({ status: "active" }).eq("project_id", project_id).eq("person_id", ctx.person_id).eq("status", "invited");
  else await supabase.from("project_member").delete().eq("project_id", project_id).eq("person_id", ctx.person_id);
  revalidatePath("/student/personal");
  revalidatePath("/student/projects");
}

/** Owner removes a member, or a member leaves. */
export async function removeMember(fd: FormData) {
  const ctx = await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  const person_id = clip(fd.get("person_id"), 64) || ctx.person_id;
  const supabase = await supabaseServer();
  await supabase.from("project_member").delete().eq("project_id", project_id).eq("person_id", person_id);
  if (person_id === ctx.person_id) redirect("/student/projects");
  revalidatePath(projectPath(project_id));
}

// ───────── Personal builds ─────────
export async function saveProjectBuild(fd: FormData) {
  const ctx = await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  const build_id = clip(fd.get("build_id"), 64);
  let submit = fd.get("intent") === "submit";
  if (submit && !canSubmit(ctx)) fail(projectPath(project_id), "Submitting opens once your parent or guardian has agreed.");
  const title = clip(fd.get("title"), 200) || "My build";
  const topic_id = clip(fd.get("topic_id"), 64) || null;
  const rawLink = clip(fd.get("link"), 500);
  const link = cleanLink(rawLink);
  const data = { what: clip(fd.get("what"), 5000), link: link ?? rawLink, reflection: clip(fd.get("reflection"), 3000) };
  // Junk or a link that is not a web address is kept as a draft so the student can fix it.
  const problem = submit ? workProblem([
    { label: "Title", value: title }, { label: "What you made and how", value: data.what, required: true },
    { label: "What you learned", value: data.reflection }], link) : null;
  if (problem) submit = false;
  const row = { student_id: ctx.person_id, mode: "personal", project_id, topic_id, title, data, status: submit ? "submitted" : "draft" };
  const supabase = await supabaseServer();
  // Only the owner or an active team member can add work to a project.
  const [{ data: owned }, { data: member }] = await Promise.all([
    supabase.from("project").select("id").eq("id", project_id).eq("owner_id", ctx.person_id).maybeSingle(),
    supabase.from("project_member").select("person_id").eq("project_id", project_id).eq("person_id", ctx.person_id).eq("status", "active").maybeSingle(),
  ]);
  if (!owned && !member) fail("/student/projects", "You can only add builds to your own projects or teams you are in.");
  let savedId = build_id;
  if (build_id) {
    const { data: b } = await supabase.from("build").select("status, student_id").eq("id", build_id).maybeSingle();
    if (!b || b.student_id !== ctx.person_id || b.status === "submitted") fail(projectPath(project_id), "This build is locked.");
    await supabase.from("build").update(row).eq("id", build_id);
  } else {
    const { data: made, error } = await supabase.from("build").insert(row).select("id").single();
    if (error || !made) fail(projectPath(project_id), "Could not save the build.");
    savedId = made!.id;
  }
  // A project with work in it is no longer just an idea (only the owner can change this; for others it is a no-op).
  await supabase.from("project").update({ status: "active" }).eq("id", project_id).eq("status", "idea");
  if (problem) redirect(`${projectPath(project_id)}?edit=${savedId}&err=${encodeURIComponent(`Saved as a draft, not submitted. ${problem}`)}#build`);
  redirect(projectPath(project_id));
}

/** Delete one of your own personal builds (draft or submitted, but not once a guide has reviewed it).
 *  Its mirror evidence and portfolio entry go with it; the mirror is worked out again on the next engine run. */
export async function deleteBuild(fd: FormData) {
  await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  if (fd.get("confirm") !== "yes") fail(projectPath(project_id), "Tick the box to confirm the delete.");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("delete_my_build", { p_build: clip(fd.get("build_id"), 64) });
  if (error) fail(projectPath(project_id), error.message.includes("reviewed") ? "A guide has reviewed this build, so it stays in your record." : "Could not delete the build.");
  revalidatePath("/student/portfolio");
  revalidatePath("/student/mirror");
  redirect(projectPath(project_id));
}

/** The owner deletes a project: the team, its chat, draft Arena entries and the owner's own builds in it. */
export async function deleteProject(fd: FormData) {
  await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  if (fd.get("confirm") !== "yes") fail(projectPath(project_id), "Tick the box to confirm the delete.");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("delete_my_project", { p_project: project_id });
  if (error) fail(projectPath(project_id), error.message.includes("Arena") ? "This team has a submitted Arena entry, so the project stays." : "Could not delete the project.");
  revalidatePath("/student/portfolio");
  revalidatePath("/student/mirror");
  revalidatePath("/student/personal");
  redirect("/student/projects");
}

/** Ask for a review of your own submitted build: a guide now, a mentor once Connect opens. */
export async function requestReview(fd: FormData) {
  await studentContext();
  const project_id = clip(fd.get("project_id"), 64);
  const kind = fd.get("kind") === "mentor" ? "mentor" : "guide";
  const to = clip(fd.get("guide_id"), 64) || null;
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("request_build_review", { p_build: clip(fd.get("build_id"), 64), p_kind: kind,
    p_to: to, p_note: clip(fd.get("note"), 1000) || null });
  if (error) fail(projectPath(project_id), error.message.includes("Connect") ? "Mentors join through Connect, which isn't open yet." : "Could not send the review request.");
  redirect(projectPath(project_id));
}

// ───────── Arena ─────────
export async function startEntry(fd: FormData) {
  const ctx = await studentContext();
  const item_id = clip(fd.get("item_id"), 64), project_id = clip(fd.get("project_id"), 64);
  const back = `/student/arena/${item_id}`;
  if (!project_id) fail(back, "Pick a team first.");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("arena_entry").insert({ item_id, project_id, created_by: ctx.person_id });
  if (error) fail(back, "Could not start the entry. This team may already have one, or the item is closed.");
  redirect(back);
}

export async function saveEntry(fd: FormData) {
  const ctx = await studentContext();
  const entry_id = clip(fd.get("entry_id"), 64), item_id = clip(fd.get("item_id"), 64);
  const back = `/student/arena/${item_id}`;
  const submit = fd.get("intent") === "submit";
  if (submit && !canSubmit(ctx)) fail(back, "Submitting opens once your parent or guardian has agreed.");
  const note = clip(fd.get("note"), 3000), rawLink = clip(fd.get("link"), 500);
  const link = cleanLink(rawLink);
  const supabase = await supabaseServer();
  const { error } = await supabase.from("arena_entry").update({
    note: note || null, link: (link ?? rawLink) || null,
    build_id: clip(fd.get("build_id"), 64) || null,
  }).eq("id", entry_id);
  if (error) fail(back, "Could not save the entry.");
  if (submit) {
    // The draft is saved above; junk or a link that is not a web address is not submitted.
    const problem = !note && !link && !clip(fd.get("build_id"), 64)
      ? "The entry is empty. Say what your team did, add a link or attach a build."
      : workProblem([{ label: "What your team did", value: note }], link);
    if (problem) fail(back, `Saved as a draft, not submitted. ${problem}`);
    const { error: e2 } = await supabase.rpc("arena_submit", { p_entry: entry_id });
    if (e2) fail(back, e2.message);
  }
  redirect(back);
}

export async function removeEntry(fd: FormData) {
  await studentContext();
  const entry_id = clip(fd.get("entry_id"), 64), item_id = clip(fd.get("item_id"), 64);
  const supabase = await supabaseServer();
  await supabase.from("arena_entry").delete().eq("id", entry_id).eq("status", "draft");
  redirect(`/student/arena/${item_id}`);
}

// ───────── Portfolio ─────────
export async function addToPortfolio(fd: FormData) {
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  // The title and description come from the student's own submitted build or own project in the
  // database, never from the form, so nobody can put made-up text in a portfolio under a real build's name.
  const build_id = clip(fd.get("build_id"), 64) || null;
  const project_id = build_id ? null : clip(fd.get("project_id"), 64) || null;
  let title = "", description = "";
  if (build_id) {
    const { data: b } = await supabase.from("build").select("title, data")
      .eq("id", build_id).eq("student_id", ctx.person_id).eq("status", "submitted").maybeSingle();
    if (!b) fail("/student/portfolio", "Only your own submitted builds can go in your portfolio.");
    title = String(b!.title ?? "");
    description = String((b!.data as Record<string, unknown> | null)?.what ?? "").slice(0, 2000);
  } else if (project_id) {
    const { data: p } = await supabase.from("project").select("title, summary")
      .eq("id", project_id).eq("owner_id", ctx.person_id).maybeSingle();
    if (!p) fail("/student/portfolio", "Only projects you started can go in your portfolio.");
    title = String(p!.title ?? "");
    description = String(p!.summary ?? "");
  } else return;
  // The portfolio is proof of real work: junk never goes in.
  const problem = workProblem([{ label: "The title", value: title }, { label: "The description", value: description }]);
  if (problem) fail("/student/portfolio", `Not added. ${problem} Fix or delete the build or project first.`);
  await supabase.from("portfolio_item").insert({
    student_id: ctx.person_id, title: title.slice(0, 200), description: description || null,
    build_id, project_id,
    visibility: fd.get("visibility") === "college" ? "college" : "private",
  });
  revalidatePath("/student/portfolio");
}

export async function setPortfolioVisibility(fd: FormData) {
  await studentContext();
  const supabase = await supabaseServer();
  await supabase.from("portfolio_item").update({ visibility: fd.get("visibility") === "college" ? "college" : "private" })
    .eq("id", clip(fd.get("id"), 64));
  revalidatePath("/student/portfolio");
}

export async function removeFromPortfolio(fd: FormData) {
  await studentContext();
  const supabase = await supabaseServer();
  await supabase.from("portfolio_item").delete().eq("id", clip(fd.get("id"), 64));
  revalidatePath("/student/portfolio");
}

// ───────── Ask a guide ─────────
export async function askGuide(fd: FormData) {
  const ctx = await studentContext();
  const topic = clip(fd.get("topic"), 300);
  if (!topic) fail("/student/ask", "Write what you need help with.");
  if (isJunk(topic) || isJunk(clip(fd.get("details"), 3000))) fail("/student/ask", "Your question does not look like real words. Write what you need help with.");
  const supabase = await supabaseServer();
  const { error } = await supabase.from("guide_request").insert({
    student_id: ctx.person_id, topic, details: clip(fd.get("details"), 3000) || null,
    guide_id: clip(fd.get("guide_id"), 64) || null,
  });
  if (error) fail("/student/ask", "Could not send your request.");
  revalidatePath("/student/ask");
}

export async function closeMyRequest(fd: FormData) {
  await studentContext();
  const supabase = await supabaseServer();
  await supabase.rpc("guide_request_close", { p_id: clip(fd.get("id"), 64) });
  revalidatePath("/student/ask");
}
