import Link from "next/link";
import { Reveal } from "./Motion";
import { Magnetic } from "./Effects";
import HeroPhoto from "./HeroPhoto";

/** The headline rises in word by word (pure CSS, so it works before any script runs; see .lp-word in landing.css). */
function Words({ text, start = 0, className }) {
  const words = text.split(" ");
  return words.map((word, i) => (
    <span key={i} className={`lp-word${className ? ` ${className}` : ""}`} style={{ "--i": start + i }}>
      {i < words.length - 1 ? `${word} ` : word}
    </span>
  ));
}

export default function Hero({ demo }) {
  return (
    <section className="lp-hero" aria-labelledby="lp-title">
      <HeroPhoto
        card={
          demo && {
            businessName: demo.businessName,
            queryText: demo.queryText,
            currentRank: demo.currentRank,
            placesGained: demo.placesGained,
            days: demo.days,
          }
        }
      />
      <div className="lp-hero-copy">
        <Reveal as="p" className="lp-eyebrow" y={10}>
          Local search rank tracking for small businesses
        </Reveal>
        <h1 className="lp-title" id="lp-title">
          <Words text="A mirror for" />{" "}
          <em className="lp-title-accent">
            <Words text="your shop" start={3} />
            <svg className="lp-swash" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M4 17 C 70 6, 150 4, 296 12" pathLength="1" />
            </svg>
          </em>
          <span className="lp-word" style={{ "--i": 5 }}>
            .
          </span>
        </h1>
        <Reveal as="p" delay={0.5} className="lp-lede">
          See where it shows up on Google Maps, who is beating it, and what to fix.
        </Reveal>
        <Reveal delay={0.6} className="lp-actions">
          <Magnetic>
            <Link href="/dashboard" className="lp-btn lp-btn-primary lp-btn-shine">
              Open the dashboard
              <span aria-hidden="true" className="lp-arrow">
                →
              </span>
            </Link>
          </Magnetic>
          <a href="#how" className="lp-btn lp-btn-ghost">
            See how it works
          </a>
        </Reveal>
        <Reveal as="p" delay={0.7} className="lp-fineprint" y={10}>
          No sign-up needed. The Demo tab opens a sample cafe with 30 days of history.
        </Reveal>
      </div>
    </section>
  );
}
