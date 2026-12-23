import Link from "next/link";
import { Reveal } from "./Motion";
import { Magnetic, SpotlightList } from "./Effects";
import Backdrop from "./Backdrop";
import LivePhoto from "./LivePhoto";
import Icon from "../Icon";

function FeatureIcon({ children }) {
  return (
    <svg className="lp-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

// No real competitor names or prices: the left column describes the typical agency tool in general terms.
// Every DukanDarpan line is true per STATUS.md (no login, English/Hinglish teardown, Telegram alerts, WhatsApp summary).
const COMPARISON = [
  { row: "Who it's for", agency: "Agencies juggling many clients", us: "A shop owner and the shops around them" },
  { row: "Setup", agency: "An account, projects and keyword lists", us: "No sign-up: type your shop and a search" },
  { row: "Language", agency: "SEO terms, in English", us: "Plain advice in English or Hinglish" },
  { row: "Alerts", agency: "Email reports, often weekly", us: "Telegram when you drop or a rival passes you" },
  { row: "What you get", agency: "Keyword tables and exports", us: "Your rank, who beats you, and what to fix first" },
];

function Mark({ yes }) {
  return (
    <svg className={`lp-mark ${yes ? "lp-mark-yes" : "lp-mark-no"}`} viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={yes ? "Included" : "Not included"}>
      {yes ? <path d="m4.5 10.5 3.6 3.4 7.4-8" /> : <path d="m5.5 5.5 9 9m0-9-9 9" />}
    </svg>
  );
}

function Comparison() {
  return (
    <div className="lp-compare-wrap">
      <table className="lp-compare">
        <caption className="lp-compare-caption">A typical agency rank tracker next to DukanDarpan</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">Typical agency rank tracker</th>
            <th scope="col" className="lp-compare-us">
              DukanDarpan
            </th>
          </tr>
        </thead>
        <tbody>
          {COMPARISON.map((r, i) => (
            <Reveal as="tr" key={r.row} delay={i * 0.07} y={12}>
              <th scope="row">{r.row}</th>
              <td data-label="Typical agency tracker">
                <Mark yes={false} />
                <span>{r.agency}</span>
              </td>
              <td data-label="DukanDarpan" className="lp-compare-us">
                <Mark yes />
                <span>{r.us}</span>
              </td>
            </Reveal>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProblemSection() {
  return (
    <section className="lp-section" aria-labelledby="lp-problem">
      <div className="lp-container">
        <Reveal as="p" className="lp-kicker" y={10}>
          The problem
        </Reveal>
        <Reveal as="h2" className="lp-h2" id="lp-problem">
          Whoever shows up first gets the walk-ins.
        </Reveal>
        <Reveal as="p" delay={0.08} className="lp-body">
          Customers search for “cafe near me” or “salon in Katpadi” and pick from the first few places Google shows. A shop
          owner usually cannot see where they stand, whether they are slipping, or why a competitor is ahead. Rank
          trackers exist, but they are priced and built for agencies, not for a shop owner.
        </Reveal>
        <div className="lp-questions">
          {["Where do I stand?", "Am I slipping?", "Why is that shop ahead of me?"].map((q, i) => (
            <Reveal key={q} delay={0.12 + i * 0.07} className="lp-question">
              {q}
            </Reveal>
          ))}
        </div>
        <Comparison />
      </div>
    </section>
  );
}

const STEPS = [
  { n: "01", title: "Track", text: "Add a search like “salon in Katpadi” and the shops you care about. DukanDarpan checks Google Maps for you every day." },
  { n: "02", title: "Compare", text: "See your rank over time, who ranks above you, and how many reviews they gained this week, all from results already stored." },
  { n: "03", title: "Act", text: "Get plain-language advice on what to fix first, alerts on Telegram when something changes, and a one-tap WhatsApp summary." },
];

export function HowItWorks() {
  return (
    <section className="lp-section" id="how" aria-labelledby="lp-how">
      <div className="lp-container">
        <Reveal as="p" className="lp-kicker" y={10}>
          How it works
        </Reveal>
        <Reveal as="h2" className="lp-h2" id="lp-how">
          From “where am I?” to “what do I do?”
        </Reveal>
        <SpotlightList as="ol" className="lp-steps">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.n} delay={i * 0.09} className="lp-card-cell">
              <div className="lp-step lp-spot">
                <span className="lp-step-n" aria-hidden="true">
                  {step.n}
                </span>
                <h3 className="lp-h3">{step.title}</h3>
                <p className="lp-body-sm">{step.text}</p>
              </div>
            </Reveal>
          ))}
        </SpotlightList>
      </div>
    </section>
  );
}

const FEATURES = [
  { title: "Rank over time", text: "Every check is stored, so a chart shows your rank, a trend arrow and the size of each move.", icon: <path d="M3 18 9 11l4 3 8-9M3 21h18" /> },
  { title: "Who is beating you", text: "The listings ranked above you, with their reviews, ratings and how many reviews they gained this week.", icon: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20M16 11.5a2.6 2.6 0 1 0 0-5.2M21 19v-1a3.5 3.5 0 0 0-3-3.4" /></> },
  { title: "Overtake alerts", text: "Told by name when a rival passes you, plus alerts for a drop of three places or falling out of the top 20.", icon: <path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7ZM10 20a2 2 0 0 0 4 0" /> },
  { title: "Local grid", text: "Your rank from a grid of points around the area, as a heatmap. Strong at your door, invisible a kilometre away? You will see it.", icon: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /> },
  { title: "Share of voice", text: "Your map rank next to your rank in regular Google results, with a plain note when you are strong on one and missing on the other.", icon: <path d="M3 12h4l3-8 4 16 3-8h4" /> },
  { title: "Competitor teardown", text: "Two plain sentences on what your listing is missing compared with the top three, with the exact numbers and the one thing to fix first.", icon: <><circle cx="11" cy="11" r="6.5" /><path d="m21 21-5-5" /></> },
  { title: "Telegram and WhatsApp", text: "Rank alerts land in your Telegram chat, and a one-tap WhatsApp summary is ready to send, with no extra account.", icon: <path d="M21 3 10 14M21 3l-7 18-4-8-8-4 19-6Z" /> },
  { title: "Any country, any language", text: "Each search has its own country and result language, and advice is available in English and Hinglish.", icon: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></> },
];

export function FeatureGrid() {
  return (
    <section className="lp-section" id="features" aria-labelledby="lp-features">
      <div className="lp-container">
        <Reveal as="p" className="lp-kicker" y={10}>
          Features
        </Reveal>
        <Reveal as="h2" className="lp-h2" id="lp-features">
          Built for the shop owner, not the agency.
        </Reveal>
        <SpotlightList className="lp-features">
          {FEATURES.map((f, i) => (
            <Reveal as="li" key={f.title} delay={(i % 4) * 0.07} className="lp-card-cell">
              <div className="lp-feature lp-spot">
                <FeatureIcon>{f.icon}</FeatureIcon>
                <h3 className="lp-h3">{f.title}</h3>
                <p className="lp-body-sm">{f.text}</p>
              </div>
            </Reveal>
          ))}
        </SpotlightList>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="lp-section lp-final" aria-labelledby="lp-final">
      <div className="lp-container">
        <Reveal className="lp-final-card lp-glow-border">
          <Backdrop variant="card" />
          <div className="lp-final-copy">
            <h2 className="lp-h2" id="lp-final">
              Ready to see your shop in the <em className="lp-title-accent">mirror</em>?
            </h2>
            <p className="lp-body">Open the dashboard and look at the sample cafe, or add your own search and track your first shop.</p>
            <div className="lp-actions">
              <Magnetic>
                <Link href="/dashboard" className="lp-btn lp-btn-primary lp-btn-shine">
                  Open the dashboard
                  <Icon name="arrow-right" size={16} className="lp-arrow" />
                </Link>
              </Magnetic>
            </div>
          </div>
          <LivePhoto
            className="lp-final-photo"
            src="/img/grid-iso-1200.webp"
            srcSet="/img/grid-iso-600.webp 600w, /img/grid-iso-1200.webp 1200w"
            sizes="(max-width: 860px) 90vw, 480px"
            alt="A model of a local grid: square pillars on a plate, tallest in the middle, with an orange pin marked number one above"
            depth="/img/grid-iso-depth.webp"
            size={[1200, 896]}
            anchor={[0.5, 0.45]}
            strength={0.045}
          />
        </Reveal>
      </div>
    </section>
  );
}

const SEARCHES = [
  "cafe near me",
  "salon in Katpadi",
  "bakery in Brooklyn",
  "pharmacy open now",
  "tailor in Rohtak",
  "florist in Lisbon",
  "dentist in Austin",
  "biryani near me",
  "bike repair in Berlin",
  "bookshop in Melbourne",
  "plumber in Nairobi",
  "ramen in Osaka",
];

/** A slow ribbon of the kind of searches people make every day, in any city. Decorative; paused for reduced motion. */
export function SearchMarquee() {
  const row = SEARCHES.map((q) => (
    <span key={q} className="lp-marquee-item">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.2-4.2" />
      </svg>
      {q}
    </span>
  ));
  return (
    <section className="lp-marquee" aria-label="Examples of local searches">
      <p className="lp-marquee-label">Every day, someone nearby searches</p>
      <div className="lp-marquee-viewport">
        <div className="lp-marquee-track">
          <div className="lp-marquee-row">{row}</div>
          <div className="lp-marquee-row" aria-hidden="true">
            {row}
          </div>
        </div>
      </div>
    </section>
  );
}
