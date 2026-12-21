"use client";

import { useRef } from "react";
import { useInView } from "framer-motion";
import { useCountUp } from "./Motion";

const nf = new Intl.NumberFormat("en-IN");

function Stat({ value, label, active }) {
  // Starts on the real number, so the strip never reads 0 without JavaScript; the count-up starts from 0 in view.
  const shown = useCountUp(value, active, { initial: value });
  return (
    <li className="lp-stat">
      <strong className="lp-stat-num">
        <span aria-hidden="true">{nf.format(shown)}</span>
        <span className="lp-visually-hidden">{nf.format(value)}</span>
      </strong>{" "}
      <span className="lp-stat-label">{label}</span>
    </li>
  );
}

/**
 * Live numbers from the database (lib/landing-stats.mjs), counted up the first time they scroll into view, or shown
 * at once for reduced motion. The page only renders this when the numbers loaded, so it never shows zeros.
 */
export default function LiveStats({ stats }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  return (
    <section className="lp-stats" aria-label="DukanDarpan in numbers" ref={ref}>
      <ul className="lp-container lp-stats-list">
        <Stat value={stats.searches} label={stats.searches === 1 ? "search tracked" : "searches tracked"} active={inView} />
        <Stat value={stats.checks} label={stats.checks === 1 ? "rank check stored" : "rank checks stored"} active={inView} />
        <Stat value={stats.shops} label={stats.shops === 1 ? "shop watched" : "shops watched"} active={inView} />
      </ul>
    </section>
  );
}
