"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState } from "react";
import HeroArt from "./HeroArt";
import { chooseHeroMode } from "../../lib/hero-mode.mjs";
import { useResolvedTheme } from "../useResolvedTheme";

// The 3D code (three.js and the scene) is only downloaded when this actually renders, never on the server.
const MirrorScene = dynamic(() => import("../three/MirrorScene"), { ssr: false, loading: () => null });

let webglSupport = null;
function webglAvailable() {
  if (webglSupport === null) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

/** If the 3D scene throws (a driver problem, say), fall back to the static picture instead of breaking the page. */
class SceneBoundary extends Component {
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
 * The hero picture. Always starts as the static illustration (no layout shift, nothing to wait for), and
 * upgrades to the 3D mirror when lib/hero-mode.mjs says the device can run it. The 3D scene pauses when the
 * tab is hidden or the hero is scrolled out of view.
 */
export default function HeroVisual() {
  const [mode, setMode] = useState("static");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const wrapRef = useRef(null);
  const theme = useResolvedTheme();

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () =>
      setMode(chooseHeroMode({ width: window.innerWidth, reduceMotion: motion.matches, webgl: webglAvailable() }));
    decide();
    window.addEventListener("resize", decide);
    motion.addEventListener("change", decide);
    return () => {
      window.removeEventListener("resize", decide);
      motion.removeEventListener("change", decide);
    };
  }, []);

  useEffect(() => {
    if (mode !== "3d") setReady(false);
  }, [mode]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onChange = () => setTabVisible(document.visibilityState !== "hidden");
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const show3d = mode === "3d" && !failed;

  return (
    <div className="lp-hero-visual" ref={wrapRef} data-mode={show3d ? "3d" : "static"}>
      <div className={`lp-hero-art${show3d && ready ? " is-hidden" : ""}`}>
        <HeroArt />
      </div>
      {show3d && (
        <div className={`lp-hero-canvas${ready ? " is-ready" : ""}`} aria-hidden="true">
          <SceneBoundary onError={() => setFailed(true)}>
            <MirrorScene theme={theme} active={inView && tabVisible} onReady={() => setReady(true)} />
          </SceneBoundary>
        </div>
      )}
      {show3d && ready && (
        <p className="lp-hero-hint" aria-hidden="true">
          Move over the mirror, or click it
        </p>
      )}
    </div>
  );
}
