import Link from "next/link";
import ThemeToggle from "../ThemeToggle";
import { ScrollProgress } from "./Effects";
import MobileMenu from "./MobileMenu";
import { LANDING_NAV } from "../../lib/landing-nav.mjs";

export function BrandMark({ size = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.6" ry="9.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9.2 8.6c.9-1.5 2.4-2.3 3.9-2.3" stroke="var(--clay)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function SiteHeader() {
  return (
    <header className="lp-header">
      <div className="lp-header-inner">
        <Link href="/" className="lp-brand">
          <BrandMark />
          DukanDarpan
        </Link>
        <nav className="lp-nav" aria-label="Sections">
          {LANDING_NAV.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="lp-header-actions">
          <ThemeToggle />
          <Link href="/dashboard" className="lp-btn lp-btn-primary lp-btn-sm">
            <span className="lp-cta-long">Open dashboard</span>
            <span className="lp-cta-short">Dashboard</span>
          </Link>
        </div>
        <MobileMenu links={LANDING_NAV} />
      </div>
      <ScrollProgress />
    </header>
  );
}
