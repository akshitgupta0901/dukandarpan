"use client";

import { useEffect, useState } from "react";

/**
 * The theme currently shown, "light" or "dark", read from <html data-theme> (see lib/theme.mjs).
 * It updates when the visitor switches theme, so things that can't use CSS variables (the chart colours,
 * the 3D scene) stay in step with the page. Starts as "light" so the server and browser markup match.
 */
export function useResolvedTheme() {
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}
