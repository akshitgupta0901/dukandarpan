"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ThemeToggle from "../ThemeToggle";
import { MOBILE_NAV_MAX_WIDTH, isOutsideMenu } from "../../lib/landing-nav.mjs";
import { nextFocusIndex, FOCUSABLE_SELECTOR } from "../../lib/focus-trap.mjs";

/**
 * The header menu under 760px: a button (three lines turning into an X) that opens a panel with the section links,
 * the theme switch and the dashboard button. It closes on a link, Escape, or a tap outside, locks the page scroll
 * while open, keeps Tab inside the button and the panel, and gives focus back to the button. The panel slides in,
 * or just appears for reduced motion (CSS).
 */
export default function MobileMenu({ links }) {
  const [open, setOpen] = useState(false);
  const button = useRef(null);
  const panel = useRef(null);

  const close = useCallback(({ returnFocus = true } = {}) => {
    setOpen(false);
    if (!returnFocus) return;
    // A tap or a link click moves focus itself once this handler is done (to the page, or away from the now
    // inert panel), so hand it back to the button after the event, and once more after a touch's mouse events.
    const refocus = () => {
      const active = document.activeElement;
      if (!active || active === document.body || panel.current?.contains(active)) button.current?.focus({ preventScroll: true });
    };
    button.current?.focus({ preventScroll: true });
    setTimeout(refocus, 0);
    setTimeout(refocus, 400);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = "hidden";

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      // Tab cycles through the menu button and the panel, never into the locked page behind it.
      const items = [button.current, ...(panel.current?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [])].filter(Boolean);
      const next = nextFocusIndex(items.length, items.indexOf(document.activeElement), e.shiftKey);
      if (next === -1) return;
      e.preventDefault();
      items[next].focus();
    };
    const onPointer = (e) => {
      if (isOutsideMenu(e.target, panel.current, button.current)) close();
    };
    const wide = window.matchMedia(`(min-width: ${MOBILE_NAV_MAX_WIDTH + 1}px)`);
    const onWide = () => wide.matches && close({ returnFocus: false });

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    wide.addEventListener("change", onWide);
    panel.current?.querySelector("a[href]")?.focus({ preventScroll: true });

    return () => {
      body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      wide.removeEventListener("change", onWide);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="lp-menu-btn"
        aria-expanded={open}
        aria-controls="lp-menu-panel"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="lp-menu-icon" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      <div className="lp-menu-scrim" data-open={open || undefined} aria-hidden="true" />
      <div id="lp-menu-panel" ref={panel} className="lp-menu-panel" data-open={open || undefined} inert={!open}>
        <nav aria-label="Sections">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => close()}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lp-menu-foot">
          <span className="lp-menu-theme">
            <ThemeToggle />
            Theme
          </span>
          <Link href="/dashboard" className="lp-btn lp-btn-primary" onClick={() => close({ returnFocus: false })}>
            Open dashboard
          </Link>
        </div>
      </div>
    </>
  );
}
