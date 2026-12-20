import "./landing.css";
import { MotionRoot } from "../components/landing/Motion";
import SiteHeader from "../components/landing/SiteHeader";
import Hero from "../components/landing/Hero";
import { ProblemSection, HowItWorks, FeatureGrid, FinalCta, SearchMarquee } from "../components/landing/Sections";
import DemoStrip from "../components/landing/DemoStrip";
import AlertsSection from "../components/landing/AlertsSection";
import { buildLandingDemo } from "../lib/landing-data.mjs";

export const metadata = {
  title: "DukanDarpan: a mirror for your shop",
  description: "See where your shop shows up on Google Maps, who is beating it, and what to fix.",
};

export default function Home() {
  const demo = buildLandingDemo();
  return (
    <div className="lp">
      <SiteHeader />
      <MotionRoot>
        <main>
          <Hero demo={demo} />
          <SearchMarquee />
          <ProblemSection />
          <HowItWorks />
          <FeatureGrid />
          <AlertsSection alerts={demo.alerts} />
          <DemoStrip demo={demo} />
          <FinalCta />
        </main>
      </MotionRoot>
    </div>
  );
}
