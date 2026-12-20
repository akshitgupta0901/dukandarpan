"use client";

import { Reveal, usePrefersReducedMotion } from "./Motion";

/**
 * "On your phone": a Telegram chat with the demo cafe's alerts and a WhatsApp chat with its share summary,
 * drawn in CSS. Every message is written by the app's own code (see buildLandingAlerts in lib/landing-data.mjs);
 * this component only lays it out. Messages come in one by one as the phones scroll into view, or all at once
 * for visitors who prefer reduced motion.
 */

function Ticks() {
  return (
    <svg className="lp-chat-ticks" viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 6.5 4.2 9.5 10 2.5" />
      <path d="M7.6 8.6 8.6 9.5 14.4 2.5" />
    </svg>
  );
}

function Phone({ app, title, subtitle, avatar, children, label }) {
  return (
    <figure className={`lp-phone lp-phone-${app}`} aria-label={label}>
      <div className="lp-phone-screen">
        <div className="lp-chat-head">
          <span className="lp-chat-avatar" aria-hidden="true">
            {avatar}
          </span>
          <span className="lp-chat-who">
            <span className="lp-chat-name">{title}</span>
            <span className="lp-chat-sub">{subtitle}</span>
          </span>
        </div>
        <div className="lp-chat-body">{children}</div>
      </div>
    </figure>
  );
}

export default function AlertsSection({ alerts }) {
  const reduce = usePrefersReducedMotion();
  const step = reduce ? 0 : 0.45;
  const { telegram, whatsapp } = alerts;

  return (
    <section className="lp-section" id="alerts" aria-labelledby="lp-alerts">
      <div className="lp-container">
        <Reveal as="p" className="lp-kicker" y={10}>
          On your phone
        </Reveal>
        <Reveal as="h2" className="lp-h2" id="lp-alerts">
          Your phone tells you before your customers notice.
        </Reveal>
        <Reveal as="p" delay={0.08} className="lp-body">
          A rank drop or a rival moving ahead arrives on Telegram. A one-tap summary goes to WhatsApp for your partner or staff.
        </Reveal>

        <div className="lp-phones">
          <Phone app="tg" title="DukanDarpan alerts" subtitle="bot" avatar="D" label="Telegram chat with three sample alerts">
            {telegram.map((msg, i) => (
              <Reveal key={`${msg.date}-${msg.type}-${msg.competitorName ?? ""}`} className="lp-chat-msg lp-chat-in" y={12} delay={reduce ? 0 : 0.2 + i * step}>
                <span className="lp-chat-date">{msg.date}</span>
                <p className="lp-chat-text">
                  {msg.lines.map((runs, li) => (
                    <span key={li} className="lp-chat-line">
                      {runs.map((run, ri) => (run.bold ? <strong key={ri}>{run.text}</strong> : <span key={ri}>{run.text}</span>))}
                    </span>
                  ))}
                </p>
              </Reveal>
            ))}
          </Phone>

          <Phone app="wa" title="Shop partner" subtitle="WhatsApp" avatar="P" label="WhatsApp chat with the sample share summary">
            <Reveal className="lp-chat-msg lp-chat-out" y={12} delay={reduce ? 0 : 0.2 + telegram.length * step}>
              <span className="lp-chat-date">{whatsapp.date}</span>
              <p className="lp-chat-text lp-chat-pre">{whatsapp.text}</p>
              <Ticks />
            </Reveal>
          </Phone>
        </div>
        <p className="lp-phones-note">Sample messages for the demo cafe, written by the same code the app uses for real ones.</p>
      </div>
    </section>
  );
}
