/** A guide's quick build review: Shown / Partly / Not yet, plus a comment the student sees. */
export default function ReviewForm({ action, buildId, assignmentId, verdict, comment }:
  { action: (fd: FormData) => Promise<void>; buildId: string; assignmentId?: string; verdict: string | null; comment: string | null }) {
  return (
    <form className="f" action={action}>
      <input type="hidden" name="build_id" value={buildId} />
      {assignmentId && <input type="hidden" name="assignment_id" value={assignmentId} />}
      <div className="inline" role="radiogroup" aria-label="Review">
        {([["shown", "Shown"], ["partly", "Partly"], ["not_yet", "Not yet"]] as const).map(([v, l]) => (
          <label key={v} className="check"><input type="radio" name="verdict" value={v} defaultChecked={verdict === v} required /> {l}</label>
        ))}
      </div>
      <label>Comment for the student<input name="comment" defaultValue={comment ?? ""} maxLength={2000} placeholder="What works, and one thing to improve" /></label>
      <div className="inline"><button type="submit">{verdict ? "Update review" : "Save review"}</button></div>
    </form>
  );
}
