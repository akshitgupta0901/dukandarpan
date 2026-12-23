"use client";

import { useEffect, useRef, useState } from "react";
import { DASHBOARD_SECTIONS, currentSection } from "../lib/dashboard-nav.mjs";

const GAP_BELOW_BARS = 40; // a heading this close under the sticky bars (sections land 16px under them) counts as current
const JUMP_EVENT = "dashboard:jump";
const JUMP_HOLD_MS = 1200; // longest a smooth jump keeps the clicked link lit if the browser never says the scroll ended

function reducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Jump to a dashboard section by id: scroll it under the sticky bars (scroll-margin in the CSS) and move focus to
 * it, so keyboard and screen-reader users land there too. The address bar is left alone, so the back button keeps
 * moving between views, not between scroll positions.
 */
export function goToSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  window.dispatchEvent(new CustomEvent(JUMP_EVENT, { detail: id }));
  el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
}

/** The sticky row of section links under the dashboard header. The section in view is marked aria-current. */
export default function SectionNav() {
  const [active, setActive] = useState(DASHBOARD_SECTIONS[0].id);
  const navRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    let frame = 0;
    // During a jump the page scrolls past other sections; keep the clicked link lit until the scroll ends.
    let holding = false;
    let holdTimer = 0;
    const release = () => {
      if (!holding) return;
      holding = false;
      clearTimeout(holdTimer);
      schedule();
    };
    const onJump = (e) => {
      setActive(e.detail);
      holding = true;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(release, JUMP_HOLD_MS);
    };
    const measure = () => {
      frame = 0;
      if (holding) return;
      const offset = (navRef.current?.getBoundingClientRect().bottom ?? 0) + GAP_BELOW_BARS;
      const sections = DASHBOARD_SECTIONS.map(({ id }) => {
        const el = document.getElementById(id);
        return { id, top: el ? el.getBoundingClientRect().top : NaN };
      });
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const id = currentSection(sections, offset, atBottom && window.scrollY > 0);
      if (id) setActive(id);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener(JUMP_EVENT, onJump);
    window.addEventListener("scrollend", release);
    // The visitor taking over (wheel, touch, keys) ends the hold straight away.
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchstart", release, { passive: true });
    window.addEventListener("keydown", release);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Cards load their data after the first paint and move the sections around.
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(holdTimer);
      window.removeEventListener(JUMP_EVENT, onJump);
      window.removeEventListener("scrollend", release);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
      window.removeEventListener("keydown", release);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, []);

  // On a narrow screen the links scroll sideways: keep the highlighted one in view.
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector(`a[href="#${active}"]`);
    if (!list || !link || list.scrollWidth <= list.clientWidth) return;
    const left = link.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + link.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: Math.max(0, left - 12), behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [active]);

  function handleClick(e, id) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goToSection(id);
  }

  return (
    <nav className="dash-nav" aria-label="Dashboard sections" ref={navRef}>
      <ul className="dash-nav-list" ref={listRef}>
        {DASHBOARD_SECTIONS.map(({ id, label }) => (
          <li key={id}>
            <a href={`#${id}`} className="dash-nav-link" aria-current={active === id ? "true" : undefined} onClick={(e) => handleClick(e, id)}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
