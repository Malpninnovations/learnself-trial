"use client";
import { useEffect, useRef, type CSSProperties } from "react";

/**
 * A small glass campus drawn with CSS 3D transforms (no WebGL, no images).
 * Buildings rise once on load; the scene leans gently toward the pointer.
 * Nothing loops except the mirror orb's slow float, and all motion stops with reduced motion.
 */
type B = { x: number; y: number; w: number; d: number; h: number; c: string; dl: number; label: string };

const BUILDINGS: B[] = [
  { x: 300, y: 160, w: 110, d: 56, h: 58, c: "120,140,255", dl: 0.05, label: "Admin block" },
  { x: 168, y: 238, w: 124, d: 74, h: 74, c: "61,123,255", dl: 0.15, label: "Lecture halls" },
  { x: 430, y: 196, w: 74, d: 150, h: 112, c: "82,229,242", dl: 0.25, label: "Pharmacy labs" },
  { x: 318, y: 296, w: 84, d: 84, h: 190, c: "154,123,255", dl: 0.0, label: "Library tower" },
  { x: 192, y: 372, w: 74, d: 116, h: 92, c: "61,123,255", dl: 0.35, label: "Hostel" },
  { x: 446, y: 400, w: 62, d: 62, h: 40, c: "255,184,103", dl: 0.45, label: "Pavilion" },
];
const TOWER = BUILDINGS[3];

export default function CampusScene() {
  const plane = useRef<HTMLDivElement>(null);
  const tower = useRef<HTMLElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = plane.current, top = tower.current, o = orb.current;
    if (!el || !top || !o) return;
    // The orb lives in 2D (so its glow is never clipped by the 3D layer) and follows the tower's roof.
    const pin = () => {
      const box = (o.offsetParent as HTMLElement | null)?.getBoundingClientRect();
      const r = top.getBoundingClientRect();
      if (!box) return;
      o.style.left = `${r.left + r.width / 2 - box.left}px`;
      o.style.top = `${r.top - box.top}px`;
      o.style.opacity = "1";
    };
    let follow = 0; const until = performance.now() + 1700;
    const track = () => { pin(); if (performance.now() < until) follow = requestAnimationFrame(track); };
    follow = requestAnimationFrame(track);
    window.addEventListener("resize", pin);
    const cleanup = () => { cancelAnimationFrame(follow); window.removeEventListener("resize", pin); };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return cleanup;
    let frame = 0, tx = 0, ty = 0;
    const apply = () => {
      frame = 0; el.style.setProperty("--tx", `${tx.toFixed(2)}deg`); el.style.setProperty("--ty", `${ty.toFixed(2)}deg`);
      cancelAnimationFrame(follow); const end = performance.now() + 950; // follow the plane's eased transition
      const go = () => { pin(); if (performance.now() < end) follow = requestAnimationFrame(go); };
      follow = requestAnimationFrame(go);
    };
    const onMove = (e: PointerEvent) => {
      tx = ((e.clientX / window.innerWidth) - 0.5) * 10;  // ±5deg turn
      ty = ((e.clientY / window.innerHeight) - 0.5) * -6; // ±3deg tilt
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { cleanup(); window.removeEventListener("pointermove", onMove); if (frame) cancelAnimationFrame(frame); };
  }, []);

  return (
    <div className="campus" aria-hidden="true">
      <div className="sky" />
      <div className="plane" ref={plane}>
        <div className="ground" />
        <div className="path" style={{ left: 90, top: 360, width: 540 }} />
        <div className="path" style={{ left: 90, top: 360, width: 540, transform: "rotate(90deg)" }} />
        <div className="pool" style={{ left: 300, top: 420, width: 120, height: 64 }} />
        {BUILDINGS.map((b) => (
          <div key={b.label} className="blk" title={b.label}
            style={{ "--x": `${b.x}px`, "--y": `${b.y}px`, "--w": `${b.w}px`, "--d": `${b.d}px`, "--h": `${b.h}px`, "--c": b.c, "--dl": `${b.dl}s` } as CSSProperties}>
            <i className="n" /><i className="w" /><i className="e" /><i className="s" /><i className="t" ref={b === TOWER ? tower : undefined} />
          </div>
        ))}
      </div>
      <div className="orb-pin" ref={orb}>
        <div className="orb-float"><span className="orb-ring r2" /><span className="orb-ring" /><span className="orb" /><span className="beam" /></div>
      </div>
    </div>
  );
}
