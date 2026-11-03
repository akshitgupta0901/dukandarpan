"use client";

import { useEffect, useRef } from "react";

/**
 * Small interaction effects for the landing page. Each one does nothing for visitors who ask for reduced
 * motion, and none of them change the server markup, so the first render always matches.
 */

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A thin clay line under the header that fills as the page is read. */
export function ScrollProgress() {
  const bar = useRef(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = bar.current;
      if (!el) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      el.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <span className="lp-progress" ref={bar} aria-hidden="true" />;
}

/**
 * A list whose cards light up under the cursor: a soft clay glow follows the pointer across each card and
 * its border, and the card tilts very slightly towards it.
 */
export function SpotlightList({ as: Tag = "ul", className, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const list = ref.current;
    if (!list) return undefined;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) return undefined;
    const onMove = (e) => {
      const card = e.target.closest?.(".lp-spot");
      if (!card || !list.contains(card)) return;
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      card.style.setProperty("--mx", `${x}px`);
      card.style.setProperty("--my", `${y}px`);
      if (!reducedMotion()) {
        card.style.setProperty("--rx", `${((y / r.height) - 0.5) * -4}deg`);
        card.style.setProperty("--ry", `${((x / r.width) - 0.5) * 5}deg`);
      }
    };
    const onLeave = (e) => {
      const card = e.target.closest?.(".lp-spot");
      if (!card) return;
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    };
    list.addEventListener("pointermove", onMove);
    list.addEventListener("pointerout", onLeave);
    return () => {
      list.removeEventListener("pointermove", onMove);
      list.removeEventListener("pointerout", onLeave);
    };
  }, []);
  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}

/** Pulls its child a few pixels towards the cursor, and lets it settle back when the cursor leaves. */
export function Magnetic({ children, strength = 0.22, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return undefined;
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * strength;
      const y = (e.clientY - (r.top + r.height / 2)) * strength;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    const onLeave = () => {
      el.style.transform = "";
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [strength]);
  return (
    <span ref={ref} className={`lp-magnetic ${className}`.trim()}>
      {children}
    </span>
  );
}
