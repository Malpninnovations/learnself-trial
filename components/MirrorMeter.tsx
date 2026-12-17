import { OUTCOME_SHORT } from "@/lib/session";

const ORDER = ["demonstrated", "needs_practice", "conflicting", "insufficient"];

/**
 * The mirror as a ring: one arc per outcome, sized by how many topics have it.
 * The legend keeps the same words and counts the page showed before; hovering one lights its arc.
 */
export default function MirrorMeter({ counts }: { counts: Record<string, number> }) {
  const keys = [...ORDER.filter((k) => counts[k]), ...Object.keys(counts).filter((k) => !ORDER.includes(k) && counts[k])];
  const total = keys.reduce((n, k) => n + counts[k], 0);
  const R = 46, C = 2 * Math.PI * R;
  const gap = keys.length > 1 ? 7 : 0; // room for the round caps
  let start = 0;
  const arcs = keys.map((k) => {
    const full = (counts[k] / total) * C;
    const len = Math.max(full - gap, 0.5);
    const a = { k, len, off: -start };
    start += full;
    return a;
  });
  return (
    <div className="meter">
      <svg viewBox="0 0 116 116" role="img" aria-label={`${total} topics in your mirror: ${keys.map((k) => `${OUTCOME_SHORT[k] ?? k} ${counts[k]}`).join(", ")}`}>
        <g transform="rotate(-90 58 58)">
          <circle className="track" cx="58" cy="58" r={R} />
          {arcs.map((a) => (
            <circle key={a.k} className={`seg ${a.k}`} cx="58" cy="58" r={R}
              strokeDasharray={`${a.len.toFixed(2)} ${(C - a.len).toFixed(2)}`} strokeDashoffset={a.off.toFixed(2)} />
          ))}
        </g>
        <text className="n" x="58" y="60" textAnchor="middle">{total}</text>
        <text className="t" x="58" y="76" textAnchor="middle">{total === 1 ? "topic" : "topics"}</text>
      </svg>
      <ul>
        {keys.map((k) => <li key={k} data-k={k}><span className={`out ${k}`}>{OUTCOME_SHORT[k] ?? k} {counts[k]}</span></li>)}
      </ul>
    </div>
  );
}
