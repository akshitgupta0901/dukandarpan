"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState } from "react";
import { chooseHeroMode } from "../../lib/hero-mode.mjs";
import { useResolvedTheme } from "../useResolvedTheme";
import { webglAvailable } from "../webgl";

// three.js and the shader are only downloaded when the live version is about to be shown.
const DepthPhoto = dynamic(() => import("../three/DepthPhoto"), { ssr: false, loading: () => null });

class PhotoBoundary extends Component {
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

/**
 * A rendered picture that comes alive in 3D. The plain <img> is always there first (fast, and what phones and
 * reduced-motion visitors keep); on screens that can run it, the depth version (components/three/DepthPhoto.jsx)
 * fades in over it once loaded, and pauses while scrolled out of sight or the tab is hidden.
 *
 * @param {{ src: string, srcSet?: string, sizes?: string, alt: string, depth: string, size: [number, number],
 *   anchor?: [number, number], strength?: number, mirror?: object, priority?: boolean, className?: string,
 *   children?: React.ReactNode }} props  `anchor` is the object-position of both versions (0..1).
 */
export default function LivePhoto({ src, srcSet, sizes, alt, depth, size, anchor = [0.5, 0.5], strength, mirror, priority = false, className = "", children }) {
  const wrap = useRef(null);
  const theme = useResolvedTheme();
  const [mode, setMode] = useState("static");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [onScreen, setOnScreen] = useState(true);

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

  // Starts as "on screen", so nothing waits for the first report (see useOnScreen in DemoStrip.jsx).
  useEffect(() => {
    const el = wrap.current;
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
        { rootMargin: "100px" }
      );
      observer.observe(el);
    }
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const live = mode === "3d" && !failed;
  const objectPosition = `${anchor[0] * 100}% ${anchor[1] * 100}%`;

  return (
    <div className={`lp-live ${className}${live && ready ? " is-live" : ""}`} ref={wrap}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="lp-live-img"
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        style={{ objectPosition }}
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
      />
      {live && (
        <PhotoBoundary onError={() => setFailed(true)}>
          <DepthPhoto
            className="lp-live-canvas"
            color={src}
            depth={depth}
            size={size}
            anchor={anchor}
            strength={strength}
            mirror={mirror}
            theme={theme}
            active={onScreen}
            onReady={() => setReady(true)}
            onError={() => setFailed(true)}
          />
        </PhotoBoundary>
      )}
      {children}
    </div>
  );
}
