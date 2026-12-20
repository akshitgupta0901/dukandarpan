import Link from "next/link";
import { BrandMark } from "./SiteHeader";
import { LANDING_NAV } from "../../lib/landing-nav.mjs";

// The plan's Product column: the section links without the FAQ.
const PRODUCT = LANDING_NAV.filter((l) => l.href !== "#faq");

/** The landing page's footer. The dashboard keeps the small one from the root layout (components/SiteFooter.jsx). */
export default function LandingFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-container">
        <div className="lp-footer-top">
          <div className="lp-footer-brand">
            <Link href="/" className="lp-brand">
              <BrandMark />
              DukanDarpan
            </Link>
            <p className="lp-footer-tagline">A mirror for your shop</p>
          </div>
          <nav className="lp-footer-cols" aria-label="Footer">
            <div className="lp-footer-col">
              <h2 className="lp-footer-head">Product</h2>
              <ul>
                {PRODUCT.map((l) => (
                  <li key={l.href}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
                <li>
                  <Link href="/dashboard">Dashboard</Link>
                </li>
              </ul>
            </div>
            <div className="lp-footer-col">
              <h2 className="lp-footer-head">Project</h2>
              <ul>
                <li>
                  <a href="https://github.com/akshitgupta0901/dukandarpan" target="_blank" rel="noopener noreferrer">
                    GitHub
                  </a>
                </li>
                <li>
                  <a href="mailto:akshitgupta090106@gmail.com">Contact</a>
                </li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="lp-footer-bottom">
          <p>© 2026 DukanDarpan · Made in India</p>
          <p className="lp-footer-credit">
            Search data via{" "}
            <a href="https://serpapi.com" target="_blank" rel="noopener noreferrer">
              SerpApi
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
