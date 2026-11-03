"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY, normalizePref, resolveTheme } from "../lib/theme.mjs";

const OPTIONS = [
  {
    pref: "system",
    label: "Use the device theme",
    icon: (
      <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h11A1.5 1.5 0 0 1 17 5.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 12.5v-7ZM7 17h6" />
    ),
  },
  {
    pref: "light",
    label: "Light theme",
    icon: (
      <>
        <circle cx="10" cy="10" r="3.2" />
        <path d="M10 2.8v1.7M10 15.5v1.7M2.8 10h1.7M15.5 10h1.7M4.9 4.9l1.2 1.2M13.9 13.9l1.2 1.2M4.9 15.1l1.2-1.2M13.9 6.1l1.2-1.2" />
      </>
    ),
  },
  {
    pref: "dark",
    label: "Dark theme",
    icon: <path d="M16.5 11.6A6.6 6.6 0 0 1 8.4 3.5a6.6 6.6 0 1 0 8.1 8.1Z" />,
  },
];

function apply(pref) {
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.setAttribute("data-theme", resolveTheme(pref, systemDark));
  root.setAttribute("data-theme-pref", pref);
}

/**
 * Three-way theme switch (device / light / dark). The first paint is handled by the inline script in
 * app/layout.js; this only changes the choice afterwards and remembers it. Nothing is marked as selected
 * until the component has mounted, so the server and browser markup match.
 */
export default function ThemeToggle() {
  const [pref, setPref] = useState(null);

  useEffect(() => {
    setPref(normalizePref(document.documentElement.getAttribute("data-theme-pref")));
  }, []);

  // While the choice is "device", follow the device when it switches between light and dark.
  useEffect(() => {
    if (pref !== "system") return undefined;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [pref]);

  function choose(next) {
    setPref(next);
    apply(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // storage can be blocked; the choice still applies until the page is closed
    }
  }

  return (
    <div className="theme-toggle" role="group" aria-label="Colour theme">
      {OPTIONS.map((option) => (
        <button
          key={option.pref}
          type="button"
          className="theme-toggle-btn"
          aria-pressed={pref === null ? undefined : pref === option.pref}
          aria-label={option.label}
          title={option.label}
          onClick={() => choose(option.pref)}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {option.icon}
          </svg>
        </button>
      ))}
    </div>
  );
}
