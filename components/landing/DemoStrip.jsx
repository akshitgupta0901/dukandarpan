"use client";

import { useEffect, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { m, usePrefersReducedMotion } from "./Motion";
import DemoBadge from "../DemoBadge";
import { SPARK_WIDTH, SPARK_HEIGHT } from "../../lib/sparkline.mjs";

/** Counts up to `target` once, the first time `active` becomes true. Shows the final number straight away for reduced motion. */
function useCountUp(target, active, duration = 900) {
  const reduce = usePrefersReducedMotion();
  const [value, setValue] = useState(0); // 0 on the server and the first render, so the markup matches
  useEffect(() => {
    if (!active) return undefined;
    if (reduce) {
      setValue(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, reduce, duration]);
  return value;
}

// The landing page uses one hue (clay) in four strengths instead of the dashboard's rank colours: darker means a better rank.
const CELL_BAND = { gold: "top", green: "top", amber: "mid", neutral: "low", crimson: "none", muted: "none" };

const cellVariants = {
  hidden: { opacity: 0, scale: 0.8 },
  shown: { opacity: 1, scale: 1 },
};

/**
 * The landing page's "see it in action" strip. Everything here is the generated demo data (see
 * lib/landing-data.mjs), shown with the same colours and badges as the real dashboard. `demo` is plain data from the server.
 */
export default function DemoStrip({ demo }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduce = usePrefersReducedMotion();
  const placesGained = useCountUp(demo.placesGained ?? 0, inView);
  const { spark, grid } = demo;

  return (
    <section className="lp-section" id="demo" aria-labelledby="lp-demo" ref={ref}>
      <div className="lp-container">
        <p className="lp-kicker">See it in action</p>
        <h2 className="lp-h2" id="lp-demo">
          A cafe that climbed from #{demo.startRank} to #{demo.currentRank}.
        </h2>
        <p className="lp-body lp-demo-lede">
          This is the sample cafe from the dashboard&apos;s Demo tab. Everything below is generated, clearly fictional data.
        </p>

        <div className="lp-demo">
          <div className="card lp-demo-card">
            <div className="lp-demo-head">
              <h3 className="lp-h3">Rank over {demo.days} days</h3>
              <DemoBadge label="Sample data" />
            </div>
            <p className="lp-demo-sub">
              {demo.businessName} · &ldquo;{demo.queryText}&rdquo;
            </p>
            <div className="lp-demo-rank">
              <span className="lp-bignum">#{demo.currentRank}</span>
              <span className="lp-demo-gain">
                up <strong>{placesGained}</strong> places in {demo.days} days
              </span>
            </div>
            <svg className="lp-spark" viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`} role="img" aria-label={`Rank line: from #${demo.startRank} to #${demo.currentRank} over ${demo.days} days`}>
              <line x1="0" y1={SPARK_HEIGHT / 2} x2={SPARK_WIDTH} y2={SPARK_HEIGHT / 2} className="lp-spark-grid" />
              <text x="2" y="11" className="lp-spark-label">
                #1
              </text>
              <text x="2" y={SPARK_HEIGHT - 3} className="lp-spark-label">
                #20
              </text>
              <m.path
                d={spark.d}
                className="lp-spark-line"
                fill="none"
                initial={{ pathLength: 0 }}
                animate={inView ? { pathLength: 1 } : undefined}
                transition={{ duration: reduce ? 0 : 1.4, ease: "easeOut" }}
              />
              {spark.last && (
                <m.circle
                  cx={spark.last.x}
                  cy={spark.last.y}
                  r="4"
                  className="lp-spark-dot"
                  initial={{ opacity: 0, scale: 0 }}
                  animate={inView ? { opacity: 1, scale: 1 } : undefined}
                  transition={{ delay: reduce ? 0 : 1.3, duration: reduce ? 0 : 0.3 }}
                />
              )}
            </svg>
            <p className="lp-demo-axis">
              <span>{demo.days} days ago</span>
              <span>Today</span>
            </p>
          </div>

          <div className="card lp-demo-card">
            <div className="lp-demo-head">
              <h3 className="lp-h3">Local grid</h3>
              <DemoBadge label="Sample data" />
            </div>
            <p className="lp-demo-sub">Your rank at {grid.size * grid.size} points around the area. North is up.</p>
            <m.div
              className="lp-mini-grid"
              style={{ "--geo-size": grid.size }}
              initial="hidden"
              animate={inView ? "shown" : undefined}
              transition={{ staggerChildren: reduce ? 0 : 0.025, delayChildren: reduce ? 0 : 0.15 }}
              role="img"
              aria-label={`Local grid: in the top 3 at ${grid.summary.top3} of ${grid.summary.measured} points`}
            >
              {grid.cells.map((cell) => (
                <m.div key={`${cell.row}:${cell.col}`} className={`lp-cell lp-cell-${CELL_BAND[cell.tone] ?? "none"}`} variants={cellVariants}>
                  {cell.text}
                </m.div>
              ))}
            </m.div>
            <p className="lp-demo-sub lp-demo-foot">
              In the top 3 at {grid.summary.top3} of {grid.summary.measured} points, and in the top 20 almost everywhere. The stronger the colour, the better the rank.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
