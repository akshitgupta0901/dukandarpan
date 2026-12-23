import Link from "next/link";
import ThemeToggle from "../ThemeToggle";
import { ScrollProgress } from "./Effects";
import MobileMenu from "./MobileMenu";
import { LANDING_NAV } from "../../lib/landing-nav.mjs";
import BrandMark from "../BrandMark";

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
