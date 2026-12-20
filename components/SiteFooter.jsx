"use client";

import { usePathname } from "next/navigation";

/** The small footer under the dashboard. The landing page (/) has its own, components/landing/LandingFooter.jsx. */
export default function SiteFooter() {
  if (usePathname() === "/") return null;
  return (
    <footer className="site-footer">
      Search data via{" "}
      <a href="https://serpapi.com" target="_blank" rel="noopener noreferrer">
        SerpApi
      </a>
    </footer>
  );
}
