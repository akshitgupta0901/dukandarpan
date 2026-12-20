"use client";

import { useEffect, useRef } from "react";
import {
  ClampToEdgeWrapping,
  LinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";

/**
 * A still render that behaves like a 3D scene. Each pixel has a depth (from a depth map), so when the mouse moves
 * or the page scrolls, near things shift more than far things and the picture opens up in depth.
 *
 * On top of that:
 *  - a light follows the cursor and falls on the surfaces it faces (normals worked out from the depth map);
 *  - the window light breathes slowly, and specks of dust drift through the bright areas;
 *  - when `mirror` describes a glass outline in the image, the reflection moves as if it were behind the glass,
 *    a sheen sweeps across it, the cursor bends it like a lens, clicks send ripples through it, and a glow pulses
 *    on `mirror.glow` (the rank badge);
 *  - the picture builds up from the far wall to the front when it first appears.
 *
 * The image is fitted like CSS `object-fit: cover` with `object-position: anchor`, so it lines up exactly with the
 * static <img> shown before it loads (and instead of it on phones). Rendering stops while `active` is false.
 */

const VERTEX = /* glsl */ `
  varying vec2 vScreen;
  void main() {
    vScreen = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uColor;
  uniform sampler2D uDepth;
  uniform vec2 uResolution;   // canvas size in px
  uniform vec2 uImage;        // image size in px
  uniform vec2 uAnchor;       // object-position, 0..1
  uniform vec2 uPointer;      // smoothed, -1..1
  uniform vec2 uCursor;       // cursor in screen uv (0..1, y up)
  uniform float uCursorOn;
  uniform float uScroll;      // 0..1
  uniform float uTime;
  uniform float uReveal;      // 0..1
  uniform float uStrength;
  uniform float uDark;        // 0 light theme, 1 dark theme
  uniform float uHasMirror;
  uniform vec4 uMirror;       // glass: x left at bottom, x right at bottom, y bottom, y spring line (image uv, y down)
  uniform vec4 uMirror2;      // x left at spring, x right at spring, y apex, unused
  uniform vec3 uGlow;         // badge centre (uv) and radius
  uniform vec4 uRipples[6];   // x, y (image uv), start time, strength
  uniform vec2 uLens;         // cursor in image uv
  uniform float uLensOn;
  varying vec2 vScreen;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }

  // screen uv (y up) -> image uv (y down), like object-fit: cover
  vec2 toImage(vec2 s, float zoom) {
    float sa = uResolution.x / uResolution.y, ia = uImage.x / uImage.y;
    vec2 scale = sa > ia ? vec2(1.0, ia / sa) : vec2(sa / ia, 1.0);
    scale /= zoom;
    vec2 p = vec2(s.x, 1.0 - s.y);
    return (p - 0.5) * scale + 0.5 + (uAnchor - 0.5) * (1.0 - scale);
  }

  // signed distance-ish to the arched glass outline in image uv (negative inside); px units are not needed
  float glass(vec2 p) {
    float t = clamp((p.y - uMirror.w) / (uMirror.z - uMirror.w), 0.0, 1.0); // 0 at spring line, 1 at bottom
    float xl = mix(uMirror2.x, uMirror.x, t);
    float xr = mix(uMirror2.y, uMirror.y, t);
    float cx = 0.5 * (xl + xr), hw = 0.5 * (xr - xl);
    float aspect = uImage.x / uImage.y;
    if (p.y < uMirror.w) {
      float ry = uMirror.w - uMirror2.z;
      vec2 q = vec2((p.x - cx) / hw, (p.y - uMirror.w) / ry);
      return (length(q) - 1.0) * min(hw * aspect, ry);
    }
    return max(max(xl - p.x, p.x - xr) * aspect, p.y - uMirror.z);
  }

  void main() {
    float zoom = 1.0 + 0.05 * (1.0 - uReveal) + 0.06 * uScroll;
    vec2 base = toImage(vScreen, zoom);
    base.y -= uScroll * 0.05;

    // depth parallax: a few steps, so edges of near objects carry the pixels behind them
    vec2 shift = (uPointer + vec2(0.0, uScroll * 1.6)) * uStrength * vec2(1.0, 0.6);
    vec2 uv = base;
    float d = 0.0;
    for (int i = 0; i < 4; i++) {
      d = texture2D(uDepth, uv).r;
      uv = base + shift * (d - 0.45);
    }
    uv = clamp(uv, vec2(0.001), vec2(0.999));

    vec3 col = texture2D(uColor, uv).rgb;
    float inGlass = 0.0;

    if (uHasMirror > 0.5) {
      float g = glass(uv);
      inGlass = 1.0 - smoothstep(-0.002, 0.0015, g);
      if (inGlass > 0.0) {
        float edge = smoothstep(0.0, 0.03, -g);  // 0 at the frame, 1 inside
        // a reflection lies behind the glass: it moves the other way from the frame, and bends with ripples
        vec2 disp = -shift * 0.9;
        for (int i = 0; i < 6; i++) {
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (r.w > 0.0 && age > 0.0 && age < 3.5) {
            vec2 dv = (uv - r.xy) * vec2(uImage.x / uImage.y, 1.0);
            float dist = length(dv);
            float x = dist - age * 0.16;
            float w = sin(x * 110.0) * exp(-x * x * 900.0) * exp(-age * 1.3) * r.w;
            disp += normalize(dv + 1e-5) * w * 0.012;
          }
        }
        vec2 lv = (uv - uLens) * vec2(uImage.x / uImage.y, 1.0);
        disp -= lv * exp(-dot(lv, lv) * 260.0) * 0.35 * uLensOn;
        vec2 ruv = uv + disp * edge;
        vec3 refl;
        refl.r = texture2D(uColor, ruv + disp * 0.05).r;
        refl.g = texture2D(uColor, ruv).g;
        refl.b = texture2D(uColor, ruv - disp * 0.05).b;
        col = mix(col, refl, inGlass * edge);

        // sheen sweeping diagonally across the glass every few seconds
        float cyc = fract(uTime / 7.0);
        float s = uv.x * 2.2 + uv.y * 1.2;
        float pos = mix(1.4, 4.2, cyc);
        float band = exp(-pow((s - pos) * 9.0, 2.0)) * 0.22 + exp(-pow((s - pos - 0.12) * 30.0, 2.0)) * 0.12;
        col += vec3(1.0, 0.96, 0.9) * band * inGlass;

        // the rank badge glows and breathes
        vec2 gv = (uv - uGlow.xy) * vec2(uImage.x / uImage.y, 1.0);
        float gd = length(gv) / uGlow.z;
        float pulse = 0.65 + 0.35 * sin(uTime * 2.2);
        col += vec3(0.98, 0.55, 0.38) * exp(-gd * gd * 1.6) * 0.28 * pulse * inGlass;
      }
    }

    // window light breathing, and soft moving leaf shadows on the far surfaces
    float far = 1.0 - smoothstep(0.25, 0.6, d);
    float leaf = fbm(uv * vec2(4.0, 6.0) + vec2(uTime * 0.025, sin(uTime * 0.2) * 0.08));
    col *= 1.0 + (leaf - 0.5) * 0.12 * far * (1.0 - inGlass);
    col *= 1.0 + 0.03 * sin(uTime * 0.35);

    // relight from the cursor: surfaces facing the light brighten, with warm falloff
    vec2 px = 1.0 / uImage * 2.0;
    float dx = texture2D(uDepth, uv + vec2(px.x, 0.0)).r - texture2D(uDepth, uv - vec2(px.x, 0.0)).r;
    float dy = texture2D(uDepth, uv + vec2(0.0, px.y)).r - texture2D(uDepth, uv - vec2(0.0, px.y)).r;
    vec3 n = normalize(vec3(-dx * 18.0, dy * 18.0, 1.0));
    vec2 toLight = (uCursor - vScreen) * vec2(uResolution.x / uResolution.y, 1.0);
    vec3 L = normalize(vec3(toLight * 2.0, 0.55));
    float fall = exp(-dot(toLight, toLight) * 4.5) * uCursorOn;
    float lit = max(dot(n, L), 0.0);
    col += vec3(1.0, 0.78, 0.55) * lit * fall * (0.14 + 0.26 * uDark) * (0.4 + d);

    // dust drifting through the bright parts of the picture
    float lum = dot(texture2D(uColor, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
    float dust = 0.0;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      vec2 q = vScreen * uResolution / (34.0 + fk * 22.0) + vec2(sin(uTime * 0.1 + fk) * 3.0, -uTime * (0.25 + fk * 0.1));
      vec2 cell = floor(q);
      vec2 f = fract(q) - 0.5;
      float h = hash(cell + fk * 7.0);
      if (h > 0.86) {
        vec2 o = vec2(hash(cell + 3.1), hash(cell + 5.7)) - 0.5;
        float r = length(f - o * 0.6);
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + h * 2.0) + h * 20.0);
        dust += smoothstep(0.09, 0.0, r) * tw;
      }
    }
    col += vec3(1.0, 0.92, 0.8) * dust * smoothstep(0.55, 0.9, lum) * 0.35 * (1.0 - inGlass);

    // dark theme: the same scene at dusk (matches the CSS filter on the static image)
    if (uDark > 0.5) {
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 0.96) * 0.8;
    }

    // build up from the far wall to the front
    float t = uReveal * 1.2;
    float vis = smoothstep(d - 0.2, d, t);
    gl_FragColor = vec4(col, vis);
  }
`;

function loadTexture(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (t) => {
        // raw sRGB values: the shader works on them directly, like the CSS filter on the static picture
        t.colorSpace = NoColorSpace;
        t.minFilter = LinearFilter;
        t.magFilter = LinearFilter;
        t.generateMipmaps = false;
        t.flipY = false; // the shader counts image rows from the top, like the picture itself
        t.wrapS = ClampToEdgeWrapping;
        t.wrapT = ClampToEdgeWrapping;
        resolve(t);
      },
      undefined,
      reject
    );
  });
}

/**
 * @param {{ color: string, depth: string, size: [number, number], anchor?: [number, number], strength?: number,
 *   mirror?: { bottom: [number, number, number], spring: [number, number, number], apex: number, glow: [number, number, number] },
 *   theme?: "light"|"dark", active?: boolean, onReady?: () => void, onError?: () => void, className?: string }} props
 *   All mirror numbers are image pixels: bottom = [x left, x right, y], spring = [x left, x right, y] where the arch
 *   starts, apex = y of the top of the arch, glow = [x, y, radius] of the rank badge.
 */
export default function DepthPhoto({ color, depth, size, anchor = [0.5, 0.5], strength = 0.03, mirror, theme = "light", active = true, onReady, onError, className }) {
  const canvasRef = useRef(null);
  const state = useRef({ active, theme });
  state.current.active = active;
  state.current.theme = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let renderer;
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
    } catch {
      onError?.();
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // full sharpness on retina screens
    renderer.setClearColor(0x000000, 0);

    const [W, H] = size;
    const uniforms = {
      uColor: { value: null },
      uDepth: { value: null },
      uResolution: { value: new Vector2(1, 1) },
      uImage: { value: new Vector2(W, H) },
      uAnchor: { value: new Vector2(anchor[0], anchor[1]) },
      uPointer: { value: new Vector2() },
      uCursor: { value: new Vector2(0.5, 0.5) },
      uCursorOn: { value: 0 },
      uScroll: { value: 0 },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uStrength: { value: strength },
      uDark: { value: 0 },
      uHasMirror: { value: mirror ? 1 : 0 },
      uMirror: { value: new Vector4() },
      uMirror2: { value: new Vector4() },
      uGlow: { value: new Vector3(0, 0, 1) },
      uRipples: { value: Array.from({ length: 6 }, () => new Vector4(0, 0, -10, 0)) },
      uLens: { value: new Vector2(-1, -1) },
      uLensOn: { value: 0 },
    };
    if (mirror) {
      uniforms.uMirror.value.set(mirror.bottom[0] / W, mirror.bottom[1] / W, mirror.bottom[2] / H, mirror.spring[2] / H);
      uniforms.uMirror2.value.set(mirror.spring[0] / W, mirror.spring[1] / W, mirror.apex / H, 0);
      uniforms.uGlow.value.set(mirror.glow[0] / W, mirror.glow[1] / H, mirror.glow[2] / H);
    }

    const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false });
    const geometry = new PlaneGeometry(2, 2);
    const scene = new Scene();
    scene.add(new Mesh(geometry, material));
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    let disposed = false;
    let frame = 0;
    let started = 0;
    let readyFired = false;
    const pointer = { x: 0, y: 0, cx: 0.5, cy: 0.5, inside: false };
    const smooth = { x: 0, y: 0, on: 0, lens: 0 };
    let rippleSlot = 0;
    let lastSpawn = { x: -1, y: -1, t: 0 };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      renderer.setSize(w, h, false);
      uniforms.uResolution.value.set(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // screen uv -> image uv, the same cover mapping as the shader (without parallax), for hit tests on the glass
    const toImage = (sx, sy) => {
      const { x: rw, y: rh } = uniforms.uResolution.value;
      const sa = rw / rh;
      const ia = W / H;
      let scx = 1;
      let scy = 1;
      if (sa > ia) scy = ia / sa;
      else scx = sa / ia;
      return {
        x: (sx - 0.5) * scx + 0.5 + (anchor[0] - 0.5) * (1 - scx),
        y: (1 - sy - 0.5) * scy + 0.5 + (anchor[1] - 0.5) * (1 - scy),
      };
    };
    const inGlass = (p) => {
      if (!mirror) return false;
      const [bl, br, by] = mirror.bottom.map((v, i) => v / (i === 2 ? H : W));
      const [sl, sr, sy] = mirror.spring.map((v, i) => v / (i === 2 ? H : W));
      const apex = mirror.apex / H;
      if (p.y > by || p.y < apex) return false;
      const t = Math.min(Math.max((p.y - sy) / (by - sy), 0), 1);
      const xl = sl + (bl - sl) * t;
      const xr = sr + (br - sr) * t;
      if (p.y >= sy) return p.x > xl && p.x < xr;
      const cx = (xl + xr) / 2;
      const hw = (xr - xl) / 2;
      return ((p.x - cx) / hw) ** 2 + ((p.y - sy) / (sy - apex)) ** 2 < 1;
    };
    const spawn = (p, s, now) => {
      uniforms.uRipples.value[rippleSlot].set(p.x, p.y, now, s);
      rippleSlot = (rippleSlot + 1) % 6;
    };

    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.cx = (e.clientX - r.left) / r.width;
      pointer.cy = 1 - (e.clientY - r.top) / r.height;
      pointer.inside = pointer.cx >= 0 && pointer.cx <= 1 && pointer.cy >= 0 && pointer.cy <= 1;
      pointer.x = pointer.cx * 2 - 1;
      pointer.y = pointer.cy * 2 - 1;
    };
    const onMove = (e) => {
      locate(e);
      if (!mirror || !pointer.inside) return;
      const p = toImage(pointer.cx, pointer.cy);
      const now = uniforms.uTime.value;
      uniforms.uLens.value.set(p.x, p.y);
      pointer.overGlass = inGlass(p);
      if (pointer.overGlass && Math.hypot(p.x - lastSpawn.x, p.y - lastSpawn.y) > 0.03 && now - lastSpawn.t > 0.12) {
        spawn(p, 0.35, now);
        lastSpawn = { x: p.x, y: p.y, t: now };
      }
    };
    const onDown = (e) => {
      locate(e);
      if (!mirror || !pointer.inside) return;
      const p = toImage(pointer.cx, pointer.cy);
      if (inGlass(p)) spawn(p, 1.4, uniforms.uTime.value);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });

    const loader = new TextureLoader();
    Promise.all([loadTexture(loader, color), loadTexture(loader, depth)])
      .then(([c, d]) => {
        if (disposed) {
          c.dispose();
          d.dispose();
          return;
        }
        uniforms.uColor.value = c;
        uniforms.uDepth.value = d;
        started = performance.now();
        loop();
      })
      .catch(() => onError?.());

    let last = performance.now();
    let lastDrop = 0;
    function loop() {
      if (disposed) return;
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!state.current.active) return;
      const t = (now - started) / 1000;
      const k = 1 - Math.pow(0.004, dt);
      uniforms.uTime.value = t;
      uniforms.uReveal.value = reduce ? 1 : Math.min(t / 1.8, 1);
      const idle = reduce ? 0 : 1;
      smooth.x += ((pointer.inside ? pointer.x : 0) + Math.sin(t * 0.25) * 0.15 * idle - smooth.x) * k;
      smooth.y += ((pointer.inside ? pointer.y : 0) + Math.cos(t * 0.2) * 0.1 * idle - smooth.y) * k;
      smooth.on += ((pointer.inside ? 1 : 0) - smooth.on) * k * 0.6;
      smooth.lens += ((pointer.overGlass ? 1 : 0) - smooth.lens) * k;
      uniforms.uPointer.value.set(reduce ? 0 : smooth.x, reduce ? 0 : smooth.y);
      uniforms.uCursor.value.set(pointer.cx, pointer.cy);
      uniforms.uCursorOn.value = smooth.on;
      uniforms.uLensOn.value = smooth.lens;
      const rect = canvas.getBoundingClientRect();
      uniforms.uScroll.value = reduce ? 0 : Math.min(Math.max(-rect.top / Math.max(rect.height, 1), 0), 1);
      uniforms.uDark.value = state.current.theme === "dark" ? 1 : 0;
      // left alone, the glass still gets an occasional drop
      if (mirror && !reduce && t > 2.2 && t - lastDrop > 4.5 && !pointer.overGlass) {
        lastDrop = t;
        const [bl, br, by] = [mirror.bottom[0] / W, mirror.bottom[1] / W, mirror.bottom[2] / H];
        const sy = mirror.spring[2] / H;
        spawn({ x: bl + (br - bl) * (0.3 + Math.random() * 0.4), y: sy + (by - sy) * (0.1 + Math.random() * 0.5) }, 0.6, t);
      }
      renderer.render(scene, camera);
      if (!readyFired && t > 0.05) {
        readyFired = true;
        onReady?.();
      }
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      uniforms.uColor.value?.dispose();
      uniforms.uDepth.value?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
    // The scene is set up once per image; theme and active are read from a ref each frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, depth]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
