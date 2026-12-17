import Shell from "@/components/Shell";
import Flash from "@/components/Flash";
import { requireRole } from "@/lib/session";
import { collegeName } from "@/lib/student";
import { supabaseServer } from "@/lib/supabase/server";
import { directory } from "@/lib/personal";
import { claimRequest, closeRequest, replyRequest } from "./actions";
import { reviewBuild } from "../actions";
import ReviewForm from "@/components/ReviewForm";

export const dynamic = "force-dynamic";

type Req = { id: string; student_id: string; guide_id: string | null; topic: string; details: string | null; reply: string | null; status: string; created_at: string };

export default async function GuideRequests({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("teacher");
  const supabase = await supabaseServer();
  const [{ data }, people, college, { data: rv }] = await Promise.all([
    supabase.from("guide_request").select("id, student_id, guide_id, topic, details, reply, status, created_at").neq("status", "closed").order("created_at"),
    directory(),
    collegeName(),
    supabase.from("build_review").select("build_id, student_id, requested_to, requested_at, note, verdict, comment, build:build_id(title, data, project:project_id(title))")
      .eq("reviewer_kind", "guide").not("requested_at", "is", null).order("requested_at"),
  ]);
  type Rv = { build_id: string; student_id: string; requested_to: string | null; requested_at: string; note: string | null;
    verdict: string | null; comment: string | null; build: { title: string; data: Record<string, string>; project: { title: string } | null } | null };
  const reviews = ((rv ?? []) as unknown as Rv[]).filter((r) => r.build && (!r.requested_to || r.requested_to === me.id))
    .sort((x, y) => Number(!!x.verdict) - Number(!!y.verdict));
  const reqs = (data ?? []) as Req[];
  const waiting = reqs.filter((r) => r.status === "open");
  const mine = reqs.filter((r) => r.status !== "open" && r.guide_id === me.id);
  const who = (r: Req) => { const p = people.get(r.student_id); return p ? `${p.full_name}${p.section ? ` · ${p.section}` : ""}` : "Student"; };

  return (
    <Shell me={me} college={college}>
      <h1>Student requests</h1>
      <p className="lede">Students you teach asking for help with builds, labs, projects or ideas.</p>
      <Flash err={sp.err} />
      <div className="grid2">
        <div className="panel">
          <h3>Waiting ({waiting.length})</h3>
          {waiting.length === 0 ? <p className="note">No open requests.</p> : waiting.map((r) => (
            <div key={r.id} className="item">
              <p><b>{r.topic}</b>{r.guide_id === me.id && <span className="chip" style={{ marginLeft: 6 }}>Asked you</span>}</p>
              <p className="note">{who(r)} · {r.created_at.slice(0, 10)}</p>
              {r.details && <p>{r.details}</p>}
              <form action={claimRequest}><input type="hidden" name="id" value={r.id} /><button type="submit">Pick this up</button></form>
            </div>
          ))}
        </div>
        <div className="panel">
          <h3>Picked up by me</h3>
          {mine.length === 0 ? <p className="note">Nothing yet.</p> : mine.map((r) => (
            <div key={r.id} className="item">
              <p><b>{r.topic}</b></p>
              <p className="note">{who(r)} · {r.created_at.slice(0, 10)}</p>
              {r.details && <p>{r.details}</p>}
              <form className="f" action={replyRequest}>
                <input type="hidden" name="id" value={r.id} />
                <label>Your reply<textarea name="reply" defaultValue={r.reply ?? ""} maxLength={3000} required /></label>
                <div className="inline"><button type="submit">{r.reply ? "Update reply" : "Send reply"}</button></div>
              </form>
              <form action={closeRequest} style={{ marginTop: 6 }}><input type="hidden" name="id" value={r.id} /><button className="ghost" type="submit">Close</button></form>
            </div>
          ))}
        </div>
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <h3>Build reviews asked for ({reviews.filter((r) => !r.verdict).length} waiting)</h3>
        <p className="note">Builds students made on their own in personal mode and asked a guide to review.</p>
        {reviews.length === 0 ? <p className="note">No review requests.</p> : reviews.map((r) => (
          <div key={r.build_id} className="item">
            <p><b>{r.build!.title}</b>{r.build!.project ? <span className="note"> · {r.build!.project.title}</span> : null}
              {r.requested_to === me.id && <span className="chip" style={{ marginLeft: 6 }}>Asked you</span>}</p>
            <p className="note">{who({ student_id: r.student_id } as Req)} · asked {r.requested_at.slice(0, 10)}</p>
            {r.note && <p><b>They want feedback on:</b> {r.note}</p>}
            {r.build!.data?.what && <p>{r.build!.data.what}</p>}
            {r.build!.data?.link && <p><a href={r.build!.data.link} target="_blank" rel="noreferrer">{r.build!.data.link}</a></p>}
            {r.build!.data?.reflection && <p className="note">What they learned: {r.build!.data.reflection}</p>}
            <ReviewForm action={reviewBuild} buildId={r.build_id} verdict={r.verdict} comment={r.comment} />
          </div>
        ))}
      </div>
    </Shell>
  );
}
