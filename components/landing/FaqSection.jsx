import { Reveal } from "./Motion";
import { FAQ, faqJsonLd, jsonLdScript } from "../../lib/faq.mjs";

/** Native <details>, so it opens by keyboard and without JavaScript. The text and the JSON-LD come from lib/faq.mjs. */
export default function FaqSection() {
  return (
    <section className="lp-section" id="faq" aria-labelledby="lp-faq">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd()) }} />
      <div className="lp-container lp-faq-wrap">
        <div>
          <Reveal as="p" className="lp-kicker" y={10}>
            FAQ
          </Reveal>
          <Reveal as="h2" className="lp-h2" id="lp-faq">
            Questions shop owners ask.
          </Reveal>
        </div>
        <div className="lp-faq">
          {FAQ.map((item) => (
            <details key={item.q} className="lp-faq-item">
              <summary>
                <span>{item.q}</span>
                <svg className="lp-faq-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className="lp-faq-answer">{item.a.join(" ")}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
