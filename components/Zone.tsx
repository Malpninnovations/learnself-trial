"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export type ZoneName = "home" | "academic" | "personal" | "mirror" | "arena" | "chat" | "guide" | "admin";

/** Which area of the app a path belongs to. Each area has its own light and motif. */
export function zoneFor(path: string): ZoneName {
  if (/^\/student\/(academic|subject|topic)/.test(path)) return "academic";
  if (/^\/student\/mirror/.test(path)) return "mirror";
  if (/^\/(student\/)?arena/.test(path)) return "arena";
  if (/^\/student\/(personal|projects|portfolio|ask)/.test(path)) return "personal";
  if (/^\/chat/.test(path)) return "chat";
  if (/^\/guide/.test(path)) return "guide";
  if (/^\/admin/.test(path)) return "admin";
  return "home";
}

const hexPts = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

/** Faint line drawings tied to each area's subject. Purely decorative. */
function Sigil({ zone }: { zone: ZoneName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1, strokeLinecap: "round" as const };
  let art: ReactNode;
  switch (zone) {
    case "academic": { // fused aromatic rings: chemistry for a pharmacy college
      const r = 52, w = r * Math.sqrt(3);
      const rings: [number, number][] = [[200, 160], [200 + w, 160], [200 + w / 2, 160 + r * 1.5], [200 + w * 1.5, 160 + r * 1.5], [200 + w, 160 + r * 3]];
      art = <g {...common}>
        {rings.map(([x, y], i) => <g key={i} opacity={1 - i * 0.14}><polygon points={hexPts(x, y, r)} /><circle cx={x} cy={y} r={r * 0.55} strokeDasharray="3 5" /></g>)}
        <path d={`M${200 + w * 1.5 + r * 0.87} ${160 + r * 1.5 - r / 2} l48 -28 M${200 - r * 0.87} ${160 - r / 2} l-44 -26`} />
        <circle cx={200 + w * 1.5 + r * 0.87 + 52} cy={160 + r * 1.5 - r / 2 - 30} r="5" />
      </g>;
      break;
    }
    case "personal": { // a constellation: builds joined into projects
      const n: [number, number][] = [[80, 220], [170, 120], [260, 190], [360, 90], [430, 210], [320, 300], [200, 330], [480, 330]];
      const e = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [4, 7], [5, 4]];
      art = <g {...common}>
        {e.map(([a, b], i) => <line key={i} x1={n[a][0]} y1={n[a][1]} x2={n[b][0]} y2={n[b][1]} opacity=".7" />)}
        {n.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={i % 3 === 0 ? 7 : 4} fill="currentColor" fillOpacity=".25" /><circle cx={x} cy={y} r={i % 3 === 0 ? 15 : 9} opacity=".35" /></g>)}
      </g>;
      break;
    }
    case "mirror": // a surface and its reflection
      art = <g {...common}>
        {[40, 80, 120, 160].map((r, i) => <path key={r} d={`M${280 - r} 220 A${r} ${r} 0 0 1 ${280 + r} 220`} opacity={1 - i * .18} />)}
        {[40, 80, 120, 160].map((r, i) => <path key={`m${r}`} d={`M${280 - r} 232 A${r} ${r * 0.55} 0 0 0 ${280 + r} 232`} strokeDasharray="2 6" opacity={.6 - i * .12} />)}
        <line x1="60" y1="226" x2="500" y2="226" opacity=".8" />
        <circle cx="280" cy="220" r="6" fill="currentColor" fillOpacity=".4" />
      </g>;
      break;
    case "arena": // trajectories climbing to a mark
      art = <g {...common}>
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M${40 + i * 30} 380 C ${180 + i * 20} ${360 - i * 30}, ${260 + i * 10} ${200 - i * 20}, 460 ${70 + i * 18}`} opacity={1 - i * .2} strokeDasharray={i % 2 ? "4 6" : undefined} />)}
        <path d="M460 40v70M460 40h46l-10 12 10 12h-46" />
        {[[140, 330], [250, 250], [340, 170]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="currentColor" fillOpacity=".35" />)}
      </g>;
      break;
    case "chat":
      art = <g {...common}>
        <rect x="120" y="90" width="230" height="130" rx="60" opacity=".8" />
        <rect x="250" y="170" width="230" height="130" rx="60" opacity=".55" strokeDasharray="3 6" />
        <path d="M170 220l-20 40 52-34" opacity=".8" />
      </g>;
      break;
    case "guide": // a compass rose on a grid
      art = <g {...common}>
        {Array.from({ length: 7 }, (_, i) => <line key={`v${i}`} x1={100 + i * 60} y1="40" x2={100 + i * 60} y2="400" opacity=".18" />)}
        {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1="60" y1={40 + i * 60} x2="520" y2={40 + i * 60} opacity=".18" />)}
        <circle cx="280" cy="220" r="120" /><circle cx="280" cy="220" r="84" strokeDasharray="2 7" />
        {Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, l = i % 6 === 0 ? 18 : 8;
          const f = (v: number) => v.toFixed(1);
          return <line key={i} x1={f(280 + 120 * Math.cos(a))} y1={f(220 + 120 * Math.sin(a))} x2={f(280 + (120 - l) * Math.cos(a))} y2={f(220 + (120 - l) * Math.sin(a))} />; })}
        <path d="M280 120l18 100-18 100-18-100z" fill="currentColor" fillOpacity=".15" />
      </g>;
      break;
    case "admin": // a site plan of the campus
      art = <g {...common}>
        <rect x="90" y="80" width="140" height="90" rx="6" /><rect x="260" y="60" width="110" height="150" rx="6" opacity=".8" />
        <rect x="400" y="100" width="90" height="90" rx="6" opacity=".6" /><rect x="140" y="220" width="200" height="70" rx="6" opacity=".7" />
        <circle cx="430" cy="270" r="40" strokeDasharray="3 6" />
        <path d="M60 200h480M245 30v360" opacity=".35" strokeDasharray="6 8" />
      </g>;
      break;
    default: // home: a horizon at first light
      art = <g {...common}>
        {[60, 110, 160, 210, 260].map((r, i) => <path key={r} d={`M${300 - r} 300 A${r} ${r} 0 0 1 ${300 + r} 300`} opacity={1 - i * .17} strokeDasharray={i % 2 ? "2 7" : undefined} />)}
        <line x1="20" y1="300" x2="580" y2="300" opacity=".6" />
        <circle cx="300" cy="300" r="10" fill="currentColor" fillOpacity=".35" />
      </g>;
  }
  return <svg className="sigil" viewBox="0 0 580 420" aria-hidden="true" focusable="false">{art}</svg>;
}

/** Wraps the whole app: sets the area's light and draws its atmosphere behind the content. */
export default function Zone({ children }: { children: ReactNode }) {
  const zone = zoneFor(usePathname() ?? "/");
  const showSigil = !/^\/login/.test(usePathname() ?? "");
  return (
    <div className={`app zone-${zone}`}>
      <div className="atmos" aria-hidden="true">{showSigil && <Sigil zone={zone} />}</div>
      {children}
    </div>
  );
}
