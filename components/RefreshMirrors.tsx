import { refreshMirrors } from "@/lib/engine";

const MSG: Record<string, [string, string]> = {
  ok: ["okmsg", "Started. Mirrors and class results update in about a minute."],
  off: ["note", "The refresh button is not switched on yet. Mirrors still update every 30 minutes."],
  err: ["err", "Could not start the refresh. Mirrors still update every 30 minutes."],
};

/** Lets guides update mirrors right after marking, instead of waiting for the 30-minute run. */
export default function RefreshMirrors({ back, status }: { back: string; status?: string }) {
  const m = status ? MSG[status] : undefined;
  return (
    <div className="panel">
      <h3>Mirrors</h3>
      <p className="note">Mirrors update by themselves every 30 minutes. Just marked some records? Refresh now.</p>
      <form action={refreshMirrors}>
        <input type="hidden" name="back" value={back} />
        <button className="ghost" type="submit">Refresh mirrors now</button>
      </form>
      {m && <p className={m[0]}>{m[1]}</p>}
    </div>
  );
}
