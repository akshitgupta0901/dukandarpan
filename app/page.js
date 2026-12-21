import "./landing.css";
import { MotionRoot } from "../components/landing/Motion";
import SiteHeader from "../components/landing/SiteHeader";
import Hero from "../components/landing/Hero";
import { ProblemSection, HowItWorks, FeatureGrid, FinalCta, SearchMarquee } from "../components/landing/Sections";
import DemoStrip from "../components/landing/DemoStrip";
import AlertsSection from "../components/landing/AlertsSection";
import LandingFooter from "../components/landing/LandingFooter";
import FaqSection from "../components/landing/FaqSection";
import { buildLandingDemo } from "../lib/landing-data.mjs";
import { homeMetadata } from "../lib/site-meta.mjs";
import { loadLandingStats } from "../lib/landing-stats.mjs";
import LiveStats from "../components/landing/LiveStats";

export const metadata = homeMetadata();

// The live numbers are read from the database at most once an hour; the rest of the page is static.
export const revalidate = 3600;

export default async function Home() {
  const demo = buildLandingDemo();
  const stats = await loadLandingStats();
  return (
    <div className="lp">
      {/* Scroll reveals start hidden and only JavaScript brings them in, so without it show everything as it is. */}
      <noscript dangerouslySetInnerHTML={{ __html: `<style>.lp [style*="opacity:0"]{opacity:1!important;transform:none!important;filter:none!important}</style>` }} />
      <SiteHeader />
      <MotionRoot>
        <main>
          <Hero demo={demo} />
          <SearchMarquee />
          {stats && <LiveStats stats={stats} />}
          <ProblemSection />
          <HowItWorks />
          <FeatureGrid />
          <AlertsSection alerts={demo.alerts} />
          <DemoStrip demo={demo} />
          <FaqSection />
          <FinalCta />
        </main>
      </MotionRoot>
      <LandingFooter />
    </div>
  );
}
