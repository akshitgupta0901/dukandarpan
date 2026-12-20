"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useMemo, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { m, usePrefersReducedMotion } from "./Motion";
import DemoBadge from "../DemoBadge";
import { SPARK_WIDTH, SPARK_HEIGHT } from "../../lib/sparkline.mjs";
import { terrainLayout } from "../../lib/geo-terrain.mjs";
import { chooseHeroMode } from "../../lib/hero-mode.mjs";
import { useResolvedTheme } from "../useResolvedTheme";
import { webglAvailable } from "../webgl";

// The 3D grid (three.js) is only downloaded when it is about to scroll into view.
const GeoTerrain = dynamic(() => import("../three/GeoTerrain"), { ssr: false, loading: () => null });

class TerrainBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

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

// The same clay strengths as the flat cells (.lp-cell-* in landing.css), as solid colours for the 3D pillars.
const CLAY_SHADES = {
  light: { top: "#d97757", mid: "#e9ae96", low: "#f2d9cb", none: "#e4e0d6" },
  dark: { top: "#d97757", mid: "#8f5641", low: "#4d342a", none: "#2e2c29" },
};

function clayColors(theme) {
  const shades = CLAY_SHADES[theme === "dark" ? "dark" : "light"];
  return Object.fromEntries(Object.entries(CELL_BAND).map(([tone, band]) => [tone, shades[band]]));
}

/**
 * The demo's local grid. Starts as the flat grid (so the page is complete without any script), and on screens
 * that can run it, becomes a small 3D terrain you can turn and click once it is about to scroll into view.
 */
/**
 * Whether an element is on (or near) the screen and the tab is visible. Starts as true, so nothing waits on the
 * first report: if the browser never reports (a jump to #demo can skip it), the 3D grid still runs.
 */
function useOnScreen(ref, margin = "200px") {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    let near = true;
    let visible = document.visibilityState !== "hidden";
    const update = () => setOnScreen(near && visible);
    const onVisibility = () => {
      visible = document.visibilityState !== "hidden";
      update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    let observer = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        ([entry]) => {
          near = entry.isIntersecting;
          update();
        },
        { rootMargin: margin }
      );
      observer.observe(el);
    }
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref, margin]);
  return onScreen;
}

/**
 * True once the section has come into view. Normally that is reported by `observed` (an IntersectionObserver);
 * as a backup, the section's position is also checked on scroll and on page load, so the chart still draws
 * if that report never arrives.
 */
function useRevealed(ref, observed) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (observed || seen) return undefined;
    const check = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight - 80 && r.bottom > 80) setSeen(true);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("hashchange", check);
    const timer = setInterval(check, 1000);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("hashchange", check);
      clearInterval(timer);
    };
  }, [ref, observed, seen]);
  return observed || seen;
}

function DemoGrid({ grid, inView, reduce }) {
  const stage = useRef(null);
  const onScreen = useOnScreen(stage);
  const theme = useResolvedTheme();
  const [mode, setMode] = useState("static");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const mid = Math.floor((grid.size - 1) / 2);
  const [selected, setSelected] = useState(`${mid}:${mid}`);
  const cells = useMemo(() => terrainLayout(grid.cells, grid.size), [grid]);
  const colors = useMemo(() => clayColors(theme), [theme]);
  const picked = cells.find((c) => c.key === selected);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () => setMode(chooseHeroMode({ width: window.innerWidth, reduceMotion: motion.matches, webgl: webglAvailable() }));
    decide();
    window.addEventListener("resize", decide);
    motion.addEventListener("change", decide);
    return () => {
      window.removeEventListener("resize", decide);
      motion.removeEventListener("change", decide);
    };
  }, []);

  const show3d = mode === "3d" && !failed;

  return (
    <>
      <div className={`lp-geo-stage${show3d && ready ? " is-3d" : ""}`} ref={stage}>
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
        {show3d && (
          <div className="lp-geo-3d" aria-hidden="true">
            <TerrainBoundary onError={() => setFailed(true)}>
              <GeoTerrain
                cells={cells}
                gridSize={grid.size}
                selectedKey={selected}
                onSelect={(row, col) => setSelected(`${row}:${col}`)}
                theme={theme}
                colors={colors}
                active={onScreen}
                reduceMotion={reduce}
                onReady={() => setReady(true)}
              />
            </TerrainBoundary>
          </div>
        )}
      </div>
      {show3d && ready && picked && (
        <p className="lp-demo-sub lp-geo-picked" aria-hidden="true">
          {picked.isCenter ? "At the cafe" : `Point ${picked.row + 1}, ${picked.col + 1}`}:{" "}
          <strong>{/^#/.test(picked.text) ? `rank ${picked.text}` : "not in the top 20"}</strong> · drag to turn, click a pillar
        </p>
      )}
    </>
  );
}

const TEARDOWN_LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hinglish", label: "Hinglish" },
];

/** "What to fix first": the demo cafe's competitor teardown, written by lib/teardown.mjs on the server. Display only. */
function TeardownCard({ teardown }) {
  const [language, setLanguage] = useState("en");
  const text = teardown[language];
  return (
    <div className="card lp-demo-card lp-teardown">
      <div className="lp-demo-head">
        <h3 className="lp-h3">What to fix first</h3>
        <div className="lp-teardown-actions">
          <div className="lang-toggle" role="group" aria-label="Language">
            {TEARDOWN_LANGUAGES.map((l) => (
              <button
                key={l.value}
                type="button"
                className={`lang-option ${language === l.value ? "active" : ""}`}
                aria-pressed={language === l.value}
                onClick={() => setLanguage(l.value)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <DemoBadge label="Sample data" />
        </div>
      </div>
      <p className="lp-demo-sub">The cafe&apos;s listing next to the top 3, from the same stored results. Written by fixed rules, so the same data always gives the same advice.</p>
      <ul className="lp-chips" aria-label="What it compares">
        {teardown.chips.map((c) => (
          <li key={c.key} className="lp-chip">
            <span className="lp-chip-label">{c.label}</span>
            <span className="lp-chip-you">{c.you}</span>
            <span className="lp-chip-top">{c.top}</span>
          </li>
        ))}
      </ul>
      <div className="lp-teardown-text" lang={language === "hinglish" ? "hi-Latn" : "en"} aria-live="polite">
        <p>{text.sentences[0]}</p>
        <p className="lp-fix-first">
          <span className="lp-fix-tag">Fix first</span>
          {text.sentences[1]}
        </p>
      </div>
    </div>
  );
}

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
  const observed = useInView(ref, { once: true, margin: "-80px" });
  const inView = useRevealed(ref, observed);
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
            <DemoGrid grid={grid} inView={inView} reduce={reduce} />
            <p className="lp-demo-sub lp-demo-foot">
              In the top 3 at {grid.summary.top3} of {grid.summary.measured} points, and in the top 20 almost everywhere. The stronger the colour
              (and the taller the pillar), the better the rank.
            </p>
          </div>

          {demo.teardown && <TeardownCard teardown={demo.teardown} />}
        </div>
      </div>
    </section>
  );
}
