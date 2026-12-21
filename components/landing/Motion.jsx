"use client";

import { useEffect, useState } from "react";
import { LazyMotion, MotionConfig, domAnimation, m } from "framer-motion";

/**
 * Motion helpers for the landing page. LazyMotion + the small "m" components keep the animation code light.
 * MotionConfig reducedMotion="user" switches off movement for visitors who ask for reduced motion, without
 * changing the first render, so the server and browser markup always match.
 */
export function MotionRoot({ children }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

/**
 * Whether the visitor prefers reduced motion. It is false on the server and on the first browser render
 * (so the markup matches), and corrects itself right after, before any scroll-triggered animation starts.
 */
export function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduce;
}

/**
 * Counts up from 0 to `target` once, the first time `active` becomes true, and shows the final number straight
 * away for reduced motion. `initial` is what the server and the first render show (so the markup matches): 0 by
 * default, or the real number where a 0 must never be seen, for example without JavaScript.
 */
export function useCountUp(target, active, { duration = 900, initial = 0 } = {}) {
  const reduce = usePrefersReducedMotion();
  const [value, setValue] = useState(initial);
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

const TAGS = { div: m.div, section: m.section, h1: m.h1, h2: m.h2, p: m.p, li: m.li, article: m.article, tr: m.tr };

/** Fades and slides its content in the first time it scrolls into view. */
export function Reveal({ as = "div", children, delay = 0, y = 22, blur = as === "h2", className, ...rest }) {
  const Tag = TAGS[as] ?? m.div;
  // Headings also come into focus, from a soft blur.
  const from = blur ? { opacity: 0, y, filter: "blur(10px)" } : { opacity: 0, y };
  const to = blur ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 1, y: 0 };
  return (
    <Tag
      className={className}
      initial={from}
      whileInView={to}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export { m };
