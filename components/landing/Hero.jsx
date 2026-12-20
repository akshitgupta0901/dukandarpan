import { Reveal } from "./Motion";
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
        <Reveal delay={0.6}>
          {/* A plain GET form, so it works before (or without) any script. The dashboard pre-fills its Add Query form from it. */}
          <form className="lp-track" action="/dashboard" method="get" aria-labelledby="lp-track-title">
            <p className="lp-track-title" id="lp-track-title">
              Check your shop
            </p>
            <div className="lp-track-fields">
              <label className="lp-track-field">
                <span>Shop name</span>
                <input name="business" type="text" required pattern=".*\S.*" maxLength={120} placeholder="e.g. Sharma Sweets" autoComplete="organization" />
              </label>
              <label className="lp-track-field">
                <span>Search</span>
                <input name="query" type="text" required pattern=".*\S.*" maxLength={120} placeholder="e.g. sweet shop in Rohtak" />
              </label>
              <button type="submit" className="lp-btn lp-btn-primary lp-btn-shine lp-track-btn">
                Track my shop
                <span aria-hidden="true" className="lp-arrow">
                  →
                </span>
              </button>
            </div>
          </form>
          <a href="#how" className="lp-textlink">
            See how it works <span aria-hidden="true">↓</span>
          </a>
        </Reveal>
        <Reveal as="p" delay={0.7} className="lp-fineprint" y={10}>
          No sign-up, and nothing is searched until you add it on the dashboard. The Demo tab has a sample cafe to explore.
        </Reveal>
      </div>
    </section>
  );
}
