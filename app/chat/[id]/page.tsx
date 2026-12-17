import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import AutoRefresh from "@/components/AutoRefresh";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { directory } from "@/lib/personal";
import { blockChat, reportChat, sendMessage } from "../actions";

export const dynamic = "force-dynamic";

type Chat = { thread_id: string; kind: string; title: string; other_id: string | null; my_status: string; other_status: string | null };

export default async function ChatThread({ params, searchParams }:
  { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; reported?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireRole("student", "teacher");
  const supabase = await supabaseServer();
  const [{ data: chats }, { data: msgs }, people, college] = await Promise.all([
    supabase.rpc("my_chats"),
    supabase.from("chat_message").select("id, sender_id, body, created_at").eq("thread_id", id).order("created_at", { ascending: false }).limit(200),
    directory(),
    collegeName(),
  ]);
  const chat = ((chats ?? []) as Chat[]).find((c) => c.thread_id === id);
  if (!chat) notFound();
  await supabase.rpc("chat_mark_read", { p_thread: id });
  const blockedByMe = chat.my_status === "blocked";
  const blocked = blockedByMe || chat.other_status === "blocked";
  const waiting = chat.kind === "direct" && (chat.my_status === "invited" || chat.other_status === "invited");
  const canSend = !blocked && !waiting;
  const list = [...(msgs ?? [])].reverse();

  return (
    <Shell me={me} college={college}>
      <AutoRefresh />
      <p className="note"><a href="/chat">Chat</a></p>
      <h1>{chat.title}</h1>
      <p className="lede">{chat.kind === "team" ? "Team chat · everyone in this project team" : people.get(chat.other_id ?? "")?.role === "teacher" ? "Guide" : "Classmate"}</p>
      <Flash err={sp.err} />
      {sp.reported && <p className="okmsg">Sent to the LearnSelf team. Thank you.</p>}
      <div className="panel">
        <div className="msgs">
          {list.length === 0 ? <p className="note">{waiting ? "Waiting for the invite to be accepted." : "No messages yet. Say hello."}</p> : list.map((m) => (
            <div key={m.id} className={`msg${m.sender_id === me.id ? " me" : ""}`}>
              <small>{m.sender_id === me.id ? "You" : people.get(m.sender_id)?.full_name ?? "Someone"} · {Number.isNaN(Date.parse(m.created_at)) ? "" : new Date(m.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}</small>
              {m.body}
            </div>
          ))}
        </div>
        {canSend ? (
          <form className="f" action={sendMessage} style={{ marginTop: 12 }}>
            <input type="hidden" name="thread_id" value={id} />
            <textarea name="body" required maxLength={2000} placeholder="Write a message (text and links only)" />
            <div><button type="submit">Send</button></div>
          </form>
        ) : <p className="note" style={{ marginTop: 12 }}>{blocked ? "This chat is blocked." : "You can write once the invite is accepted."}</p>}
      </div>
      <div className="panel inline" style={{ marginTop: 16 }}>
        {chat.kind === "direct" && (chat.my_status === "active" || blockedByMe) && (
          <form action={blockChat}><input type="hidden" name="thread_id" value={id} />
            <input type="hidden" name="block" value={blockedByMe ? "0" : "1"} />
            <button className="ghost" type="submit">{blockedByMe ? "Unblock" : "Block this chat"}</button></form>
        )}
        <form action={reportChat} className="inline">
          <input type="hidden" name="thread_id" value={id} />
          <input name="reason" placeholder="What happened? (optional)" maxLength={1000} />
          <button className="ghost" type="submit">Report to LearnSelf team</button>
        </form>
      </div>
    </Shell>
  );
}
