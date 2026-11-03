"use client";

import { useEffect } from "react";
import { THEME_STORAGE_KEY, normalizePref, resolveTheme } from "../lib/theme.mjs";

/**
 * A safety net for the theme. The inline script in app/layout.js sets <html data-theme> before first paint;
 * if anything later removes it (React re-rendering the page after an error, say), this puts it back
 * instead of letting the page fall to the light theme. Renders nothing.
 */
export default function ThemeSync() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-theme")) return;
    let stored = null;
    try {
      stored = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      // storage blocked: fall back to the device setting
    }
    const pref = normalizePref(stored);
    root.setAttribute("data-theme", resolveTheme(pref, window.matchMedia("(prefers-color-scheme: dark)").matches));
    root.setAttribute("data-theme-pref", pref);
  }, []);
  return null;
}
