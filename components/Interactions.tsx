"use client";
import { useEffect } from "react";

/**
 * Small, global interaction layer (renders nothing):
 * - cursor light on glass surfaces, mouse/pen only, off with reduced motion
 * - closes the profile menu on outside click or Escape
 * - marks the pressed submit button as busy until the page updates
 */
export default function Interactions() {
  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lit: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;

    const paint = () => {
      frame = 0;
      if (!last) return;
      const el = (last.target as Element | null)?.closest?.(".row, .item, .card, .panel") as HTMLElement | null;
      if (lit && lit !== el) lit.classList.remove("lit");
      if (el) {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${last.clientX - r.left}px`);
        el.style.setProperty("--my", `${last.clientY - r.top}px`);
        el.classList.add("lit");
      }
      lit = el;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => { lit?.classList.remove("lit"); lit = null; };

    const closeMenus = (except?: Element | null) =>
      document.querySelectorAll<HTMLDetailsElement>("details.me-menu[open]").forEach((d) => { if (d !== except) d.open = false; });
    const onClick = (e: MouseEvent) => closeMenus((e.target as Element | null)?.closest?.("details.me-menu"));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const open = document.querySelector<HTMLDetailsElement>("details.me-menu[open]");
      if (open) { open.open = false; open.querySelector("summary")?.focus(); }
    };

    // Busy state for the pressed button; cleared when the page content changes (server action finished).
    let observer: MutationObserver | null = null;
    let timer = 0;
    const clearBusy = () => {
      document.querySelectorAll(".busy").forEach((b) => { b.classList.remove("busy"); b.removeAttribute("aria-busy"); });
      observer?.disconnect(); observer = null; window.clearTimeout(timer);
    };
    const onSubmit = (e: SubmitEvent) => {
      const btn = e.submitter as HTMLElement | null;
      if (!btn || btn.closest(".me-pop")) return; // sign-out leaves the page anyway
      btn.classList.add("busy");
      btn.setAttribute("aria-busy", "true");
      window.clearTimeout(timer);
      timer = window.setTimeout(clearBusy, 12000);
      observer?.disconnect();
      window.setTimeout(() => {
        observer = new MutationObserver(clearBusy);
        observer.observe(document.body, { childList: true, subtree: true });
      }, 120);
    };

    if (fine && !calm) {
      document.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", clearBusy);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", clearBusy);
      if (frame) cancelAnimationFrame(frame);
      clearBusy();
    };
  }, []);
  return null;
}
