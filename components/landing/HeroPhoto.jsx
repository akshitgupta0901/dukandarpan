"use client";

import { useEffect, useRef } from "react";
import LivePhoto from "./LivePhoto";
import Icon from "../Icon";

// Where the glass of the mirror is in the render (image pixels), for the reflection effects. See DepthPhoto.jsx.
const MIRROR = {
  bottom: [710, 934, 640],
  spring: [725, 952, 185],
  apex: 70,
  glow: [840, 360, 38],
};

/**
 * The hero picture: the mirror diorama, live in 3D, with a small glass card floating over it that shows the sample
 * cafe's current rank. The card drifts a little with the mouse, at a different depth from the picture.
 */
export default function HeroPhoto({ card }) {
  const cardRef = useRef(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame = 0;
    const onMove = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = (e.clientX / window.innerWidth - 0.5) * -18;
        const y = (e.clientY / window.innerHeight - 0.5) * -12;
        el.style.setProperty("--dx", `${x.toFixed(1)}px`);
        el.style.setProperty("--dy", `${y.toFixed(1)}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <LivePhoto
      className="lp-hero-photo-stage"
      src="/img/hero-diorama-1376.webp"
      srcSet="/img/hero-diorama-800.webp 800w, /img/hero-diorama-1376.webp 1376w"
      sizes="(max-width: 860px) 100vw, 70vw"
      alt="A brass mirror standing on a model town, reflecting an orange map pin with a number one badge"
      depth="/img/hero-diorama-depth.webp"
      size={[1376, 768]}
      anchor={[0.8, 0.5]}
      strength={0.034}
      mirror={MIRROR}
      priority
    >
      {card && (
        <div className="lp-float-card" ref={cardRef} aria-hidden="true">
          <p className="lp-float-label">
            <span className="lp-float-dot" />
            Live reflection
          </p>
          <p className="lp-float-name">{card.businessName}</p>
          <p className="lp-float-query">&ldquo;{card.queryText}&rdquo;</p>
          <div className="lp-float-rank">
            <span className="lp-float-num">#{card.currentRank}</span>
            {card.placesGained > 0 && (
              <span className="lp-float-gain">
                <Icon name="arrow-up" size={12} />
                Up {card.placesGained} in {card.days} days
              </span>
            )}
          </div>
        </div>
      )}
    </LivePhoto>
  );
}
