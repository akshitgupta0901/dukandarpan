"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY, normalizePref } from "../lib/theme.mjs";

function systemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function apply(theme, pref) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-theme-pref", pref);
}

/**
 * One button that flips between light and dark: it shows a sun in the dark theme (press for light) and a moon in
 * the light theme (press for dark). Until it is pressed the page follows the device's setting (the inline script in
 * app/layout.js handles the first paint); after that the choice is remembered.
 *
 * Both icons are always in the markup and the CSS shows the right one from <html data-theme>, so the server and
 * browser markup match and the icon is right from the first paint. aria-pressed is only set once mounted.
 */
export default function ThemeToggle() {
  const [dark, setDark] = useState(null);

  useEffect(() => {
    const root = document.documentElement;
    setDark(root.getAttribute("data-theme") === "dark");
    // Another switch on the page (the landing page's mobile menu has its own) can change the theme: keep in step.
    const observer = new MutationObserver(() => setDark(root.getAttribute("data-theme") === "dark"));
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    // While nothing has been chosen, follow the device when it switches between light and dark.
    if (normalizePref(root.getAttribute("data-theme-pref")) !== "system") return () => observer.disconnect();
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (root.getAttribute("data-theme-pref") !== "system") return;
      apply(systemDark() ? "dark" : "light", "system");
      setDark(systemDark());
    };
    query.addEventListener("change", onChange);
    return () => {
      observer.disconnect();
      query.removeEventListener("change", onChange);
    };
  }, []);

  function toggle() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(next, next);
    setDark(next === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // storage can be blocked; the choice still applies until the page is closed
    }
  }

  return (
    <button
      type="button"
      className="theme-switch"
      aria-label="Dark theme"
      aria-pressed={dark === null ? undefined : dark}
      title="Switch between light and dark"
      onClick={toggle}
    >
      <svg className="theme-switch-moon" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16.5 11.6A6.6 6.6 0 0 1 8.4 3.5a6.6 6.6 0 1 0 8.1 8.1Z" />
      </svg>
      <svg className="theme-switch-sun" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="10" cy="10" r="3.2" />
        <path d="M10 2.8v1.7M10 15.5v1.7M2.8 10h1.7M15.5 10h1.7M4.9 4.9l1.2 1.2M13.9 13.9l1.2 1.2M4.9 15.1l1.2-1.2M13.9 6.1l1.2-1.2" />
      </svg>
    </button>
  );
}
