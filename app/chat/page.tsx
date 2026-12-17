import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { directory, myTeams } from "@/lib/personal";
import { answerChat, inviteToChat, openTeamChat } from "./actions";

export const dynamic = "force-dynamic";

type Chat = { thread_id: string; kind: string; title: string; other_id: string | null; project_id: string | null; my_status: string; other_status: string | null; last_message_at: string; last_text: string | null; unread: boolean };

export default async function ChatHome({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("student", "teacher");
  const supabase = await supabaseServer();
  const [{ data }, people, college, teams] = await Promise.all([
    supabase.rpc("my_chats"),
    directory(),
    collegeName(),
    me.role === "student" ? myTeams(me.id) : Promise.resolve({ owned: [], joined: [], invites: [] }),
  ]);
  const chats = (data ?? []) as Chat[];
  const invites = chats.filter((c) => c.kind === "direct" && c.my_status === "invited");
  const open = chats.filter((c) => !(c.kind === "direct" && c.my_status === "invited"));
  const withChat = new Set(chats.map((c) => c.other_id).filter(Boolean));
  const teamThreads = new Set(chats.filter((c) => c.kind === "team").map((c) => c.project_id));
  const teamsWithout = [...teams.owned, ...teams.joined].filter((p) => !teamThreads.has(p.id));
  const candidates = [...people.values()].filter((p) => p.person_id !== me.id && (p.role === "student" || p.role === "teacher") && !withChat.has(p.person_id));
  const status = (c: Chat) =>
    c.kind === "team" ? "Team chat" :
    c.my_status === "blocked" || c.other_status === "blocked" ? "Blocked" :
    c.other_status === "invited" ? "Invite sent, waiting" : people.get(c.other_id ?? "")?.role === "teacher" ? "Guide" : "Classmate";

  return (
    <Shell me={me} college={college}>
      <h1>Chat</h1>
      <p className="lede">Chats open only after the other person accepts your invite. Only the people in a chat can read it.</p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="stack">
          {invites.length > 0 && (
            <div className="panel">
              <h3>Invites</h3>
              {invites.map((c) => (
                <div key={c.thread_id} className="row">
                  <span><b>{c.title}</b> wants to chat</span>
                  <span className="inline">
                    <form action={answerChat}><input type="hidden" name="thread_id" value={c.thread_id} /><button name="answer" value="accept" type="submit">Accept</button></form>
                    <form action={answerChat}><input type="hidden" name="thread_id" value={c.thread_id} /><button className="ghost" name="answer" value="decline" type="submit">Decline</button></form>
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="panel">
            <h3>My chats</h3>
            {open.length === 0 ? <p className="note">No chats yet.</p> : (
              <div className="list">{open.map((c) => (
                <a key={c.thread_id} className="row" href={`/chat/${c.thread_id}`}>
                  <span><b>{c.title}</b> {c.unread && <span className="badge">new</span>}<br />
                    <span className="note">{status(c)}{c.last_text ? ` · ${c.last_text}` : ""}</span></span>
                  <span>›</span>
                </a>
              ))}</div>
            )}
          </div>
        </div>
        <div className="stack">
          <div className="panel">
            <h3>Start a chat</h3>
            <form className="f" action={inviteToChat}>
              <label>Invite a classmate or guide
                <select name="person_id" required defaultValue="">
                  <option value="" disabled>Choose…</option>
                  {candidates.map((p) => <option key={p.person_id} value={p.person_id}>{p.full_name}{p.role === "teacher" ? " · guide" : p.section ? ` · ${p.section}` : ""}</option>)}
                </select>
              </label>
              <button type="submit">Send invite</button>
            </form>
            <p className="note">Text and links only. If someone bothers you, block the chat or report it to the LearnSelf team.</p>
          </div>
          {teamsWithout.length > 0 && (
            <div className="panel">
              <h3>Team chats</h3>
              {teamsWithout.map((p) => (
                <form key={p.id} action={openTeamChat} className="row">
                  <input type="hidden" name="project_id" value={p.id} />
                  <span>{p.title}</span><button className="ghost" type="submit">Open team chat</button>
                </form>
              ))}
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
