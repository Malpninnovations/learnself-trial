import Shell from "@/components/Shell";
import { requireRole, OUTCOME_SHORT } from "@/lib/session";
import { studentContext, collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, directory } from "@/lib/personal";
import MirrorMeter from "@/components/MirrorMeter";
import Icon from "@/components/Icon";
import { type MirrorCard, NEXT_BUTTON, nextHref, hasButton } from "@/lib/mirror";

export const dynamic = "force-dynamic";

type Post = { key: string; kind: string; at: string; title: string; body?: string | null; by?: string; href?: string; ext?: boolean };

export default async function StudentHome() {
  const me = await requireRole("student");
  const ctx = await studentContext();
  const supabase = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const [notices, arena, updates, shared, events, tasks, outcomes, chats, people, college, steps] = await Promise.all([
    supabase.from("notice").select("id, scope, title, body, posted_at, posted_by").order("posted_at", { ascending: false }).limit(15),
    supabase.from("arena_item").select("id, kind, title, summary, created_at").eq("status", "open")
      .or(`closes_on.is.null,closes_on.gte.${today}`).order("created_at", { ascending: false }).limit(10),
    supabase.from("domain_update").select("id, title, summary, source_url, published_on").order("published_on", { ascending: false }).limit(10),
    supabase.from("portfolio_item").select("id, student_id, title, description, created_at").eq("visibility", "college").neq("student_id", ctx.person_id).order("created_at", { ascending: false }).limit(10),
    supabase.from("college_event").select("id, title, starts_on, ends_on").gte("starts_on", today).order("starts_on").limit(5),
    supabase.from("class_task").select("id, title, due_on").eq("section_id", ctx.section_id).order("due_on").limit(5),
    supabase.from("topic_outcome").select("outcome").eq("student_id", ctx.person_id),
    supabase.rpc("my_chats"),
    directory(),
    collegeName(),
    supabase.from("topic_outcome").select("topic_id, outcome, detail, changed_at, updated_at, topic:topic_id(title)")
      .eq("student_id", ctx.person_id).neq("outcome", "demonstrated").not("detail", "is", null).limit(60),
  ]);
  // Your next steps: from the mirror. Recently changed first, then mixed signals, needs practice, not enough evidence.
  const ORDER: Record<string, number> = { conflicting: 0, needs_practice: 1, insufficient: 2 };
  type Step = { topic_id: string; outcome: string; detail: MirrorCard; changed_at: string | null; updated_at: string; topic: { title: string } };
  // Steps the student can act on come first; "waiting for marking" only fills spare places.
  const nextSteps = ((steps.data ?? []) as unknown as Step[]).filter((r) => r.detail?.next)
    .sort((a, b) => (b.changed_at ?? "").localeCompare(a.changed_at ?? "") || ORDER[a.outcome] - ORDER[b.outcome]
      || b.updated_at.localeCompare(a.updated_at))
    .sort((a, b) => Number(!hasButton(a.detail.next!.action)) - Number(!hasButton(b.detail.next!.action))).slice(0, 3);
  const name = (id?: string | null) => (id ? people.get(id)?.full_name : undefined);

  const feed: Post[] = [
    ...(notices.data ?? []).map((n) => ({ key: `n${n.id}`, kind: n.scope === "college" ? "College notice" : "Class notice", at: n.posted_at, title: n.title, body: n.body, by: name(n.posted_by) })),
    ...(arena.data ?? []).map((a) => ({ key: `a${a.id}`, kind: `Arena · ${KIND_LABEL[a.kind] ?? a.kind}`, at: a.created_at, title: a.title, body: a.summary, href: `/student/arena/${a.id}` })),
    ...(updates.data ?? []).map((u) => ({ key: `u${u.id}`, kind: "Pharmacy update", at: u.published_on, title: u.title, body: u.summary, href: u.source_url ?? undefined, ext: true })),
    ...(shared.data ?? []).map((s) => ({ key: `s${s.id}`, kind: "Shared by a classmate", at: s.created_at, title: s.title, body: s.description, by: name(s.student_id) })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, 30);

  const counts: Record<string, number> = {};
  (outcomes.data ?? []).forEach((o) => { counts[o.outcome] = (counts[o.outcome] ?? 0) + 1; });
  const myChats = (chats.data ?? []) as { my_status: string; unread: boolean }[];
  const invites = myChats.filter((c) => c.my_status === "invited").length;
  const unread = myChats.filter((c) => c.unread && c.my_status === "active").length;

  return (
    <Shell me={me} college={college}>
      <div className="hello">
        <div>
          <h1>Hi, {ctx.full_name.split(" ")[0]}</h1>
          <p className="lede">{ctx.learnself_id ? <span className="code">{ctx.learnself_id}</span> : <span className="note">LearnSelf ID not assigned yet (your college sets it)</span>} · Batch {ctx.batch} · Section {ctx.section} · Semester {ctx.semester}</p>
        </div>
      </div>
      <nav className="tabs mode portals" aria-label="Mode">
        <a href="/student/academic" className="p-academic"><span className="pi"><Icon name="academic" /></span><span className="pt"><b>Academic mode</b><small>Your subjects, lessons, labs and builds</small></span></a>
        <a href="/student/personal" className="p-personal"><span className="pi"><Icon name="personal" /></span><span className="pt"><b>Personal mode</b><small>Your projects, teams and the Arena</small></span></a>
      </nav>
      <div className="grid2">
        <div className="panel feed">
          <h3>Feed</h3>
          {notices.error && <p className="err">College and class notices could not be loaded. <a href="/student">Try again</a>. If this keeps happening, tell your guide.</p>}
          {feed.length === 0 ? <p className="note">Nothing new yet.</p> : feed.map((p) => (
            <div key={p.key} className="item">
              <span className="kind">{p.kind}</span>
              <b>{p.href ? <a href={p.href} {...(p.ext ? { target: "_blank", rel: "noreferrer" } : {})}>{p.title}</a> : p.title}</b>
              {p.body && <span className="note">{p.body.length > 240 ? p.body.slice(0, 240) + "…" : p.body}</span>}
              <span className="note">{p.by ? `${p.by} · ` : ""}{p.at.slice(0, 10)}</span>
            </div>
          ))}
        </div>
        <div className="stack">
          <div className="panel">
            <h3>Chat</h3>
            {invites + unread === 0 ? <p className="note">No new messages.</p> :
              <p>{invites > 0 && <><span className="badge">{invites}</span> chat invite{invites > 1 ? "s" : ""} </>}
                 {unread > 0 && <><span className="badge">{unread}</span> chat{unread > 1 ? "s" : ""} with new messages</>}</p>}
            <a href="/chat">Open chat</a>
          </div>
          <div className="panel">
            <h3>Coming up</h3>
            {(events.data ?? []).length === 0 ? <p className="note">No upcoming events.</p> :
              <ul>{(events.data ?? []).map((e) => <li key={e.id}>{e.title} · {e.starts_on}{e.ends_on && e.ends_on !== e.starts_on ? ` to ${e.ends_on}` : ""}</li>)}</ul>}
          </div>
          <div className="panel">
            <h3>Your next steps</h3>
            {nextSteps.length === 0 ? <p className="note">You&apos;re up to date. Keep going with your lessons, labs and builds.</p> :
              nextSteps.map((r) => (
                <div key={r.topic_id} className="item">
                  <p><b>{r.topic.title}</b> <span className={`out ${r.outcome}`}>{OUTCOME_SHORT[r.outcome]}</span></p>
                  <p className="note">{r.detail.next!.text}</p>
                  {hasButton(r.detail.next!.action) && <a href={nextHref(r.detail.next!.action, r.topic_id, r.topic.title, r.detail.next!.exp)}>{NEXT_BUTTON[r.detail.next!.action] ?? "Open"} →</a>}
                </div>
              ))}
            <p className="note" style={{ marginTop: 8 }}><a href="/student/mirror">See all in my mirror</a></p>
          </div>
          <div className="panel">
            <h3>Tasks from your guides</h3>
            {(tasks.data ?? []).length === 0 ? <p className="note">No tasks right now.</p> :
              <ul>{(tasks.data ?? []).map((t) => <li key={t.id}>{t.title}{t.due_on ? ` · due ${t.due_on}` : ""}</li>)}</ul>}
          </div>
          <div className="panel">
            <h3>My mirror so far</h3>
            {Object.keys(counts).length === 0 ? <p className="note">Your mirror fills in as you learn, do your labs and build. There are no extra quizzes.</p> :
              <MirrorMeter counts={counts} />}
            <a href="/student/mirror">Open my mirror</a>
          </div>
        </div>
      </div>
    </Shell>
  );
}
