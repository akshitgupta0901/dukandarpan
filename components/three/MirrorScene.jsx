"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PMREMGenerator,
  Path,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/**
 * The landing page's 3D hero: a tall arched mirror ("darpan") floating over a softly drawn street map, with
 * map pins standing in front of it. The pin in clay orange is your shop; the others are the competition.
 *
 * What makes it read as a real mirror:
 *  - it is a true planar reflection (three's Reflector), so the map, the pins and the light in the room all
 *    appear in it, from the right angle, and move correctly as the camera drifts with the mouse;
 *  - the glass has a bevelled edge that bends the reflection and catches the light, a slow sheen that sweeps
 *    across it, and a faint darkening towards the frame, like silvered glass;
 *  - the room behind the viewer (a window, warm walls) and the rank badges above each pin exist only in the
 *    reflection: the mirror shows the ranking, the real scene does not.
 *  - it behaves like liquid glass: moving the mouse over it bends the reflection like a lens and leaves
 *    ripples, and clicking sends a bigger ripple across it. Clicking a pin makes it hop.
 *
 * Loaded lazily by components/landing/HeroVisual.jsx, only on devices that can run it. It draws nothing while
 * `active` is false (tab hidden or hero scrolled away). No tone mapping, so brand colours stay exact.
 */

const FOV = 30;
const CAMERA = [0, 1.6, 11.4];
const LOOK = new Vector3(0.2, 0.35, 0);

const FLOOR_Y = -1.6;
const FLOOR_SIZE = 22;
const FLOOR_CENTER = [0.2, 1.2]; // x, z of the middle of the map

const GLASS_W = 1.1; // half-width of the glass
const GLASS_R0 = 2.05; // height of the straight part; a half circle of radius GLASS_W sits on top
const FRAME = 0.15;
const MIRROR_AT = [0.55, FLOOR_Y + FRAME + 0.12, -0.6];
const MIRROR_YAW = -0.34;
const MIRROR_LEAN = -0.05;

const CLAY = "#d97757";
const IVORY = "#ebe4d3";
const CHARCOAL = "#4b4944";
const SAGE = "#788c5d";
const BLUE = "#6a9bcc";

// Floor position, colour, size, rank (shown only in the reflection), drop-in delay and float phase.
const PINS = [
  { x: -1.3, z: 1.25, c: CLAY, dot: "#faf9f5", s: 1.2, rank: 1, delay: 1.45, ph: 0.3, you: true },
  { x: 1.45, z: 1.45, c: IVORY, dot: "#141413", s: 0.8, rank: 2, delay: 0.85, ph: 1.7 },
  { x: -2.05, z: -0.5, c: BLUE, dot: "#faf9f5", s: 0.7, rank: 3, delay: 1.05, ph: 4.4 },
  { x: 2.15, z: 0.15, c: CHARCOAL, dot: "#faf9f5", s: 0.72, rank: 4, delay: 0.7, ph: 3.1 },
  { x: -0.15, z: 2.35, c: SAGE, dot: "#faf9f5", s: 0.58, rank: 6, delay: 1.2, ph: 2.4 },
];
const YOU = PINS[0];

const PALETTE = {
  light: {
    block: "#ebe6d8",
    building: "#e3ddcd",
    street: "#fbf9f4",
    edge: "#d9d2c1",
    water: "#d3dfe8",
    park: "#dce2cd",
    roomTop: "#fdfaf3",
    roomMid: "#efe9dc",
    roomLow: "#e6e0d1",
    window: "#fffdf7",
    windowGlow: "rgba(255, 238, 214, 0.75)",
    tint: "#e9e6e0",
    sheen: "#fff4e6",
    bevel: "#fff3e2",
    veil: "#d9d3c6",
    motes: "#9b7a52",
    moteOpacity: 0.55,
    moteBlend: NormalBlending,
    shadow: 0.34,
    envRoom: "#a39a8c",
    hemiSky: "#fff8ee",
    hemiGround: "#bfb39d",
    hemi: 1.15,
    key: 1.5,
    beam: 0,
  },
  dark: {
    block: "#1d1c1a",
    building: "#232220",
    street: "#2f2d29",
    edge: "#161513",
    water: "#1a242c",
    park: "#20271c",
    roomTop: "#2b2723",
    roomMid: "#1f1d1a",
    roomLow: "#1b1a18",
    window: "#86735d",
    windowGlow: "rgba(217, 119, 87, 0.4)",
    tint: "#d6d3cd",
    sheen: "#ffe2c8",
    bevel: "#ffe6cc",
    veil: "#0e0d0c",
    motes: "#f3d4ae",
    moteOpacity: 0.9,
    moteBlend: AdditiveBlending,
    shadow: 0.55,
    envRoom: "#2b2926",
    hemiSky: "#f3e6d6",
    hemiGround: "#3a332b",
    hemi: 0.7,
    key: 1.35,
    beam: 0.075,
  },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function easeOutBounce(x) {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")];
}

function srgbTexture(canvas) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ the map */

/** A quiet street map, drawn once: blocks, buildings, a river, two parks, a roundabout around your shop and the faint dots of a local grid. */
function drawMap(theme) {
  const pal = PALETTE[theme];
  const size = 2048;
  const px = size / FLOOR_SIZE;
  const x0 = FLOOR_CENTER[0] - FLOOR_SIZE / 2;
  const z0 = FLOOR_CENTER[1] - FLOOR_SIZE / 2;
  const X = (x) => (x - x0) * px;
  const Z = (z) => (z - z0) * px;
  const [canvas, ctx] = makeCanvas(size);
  const rnd = mulberry32(11);

  ctx.fillStyle = pal.block;
  ctx.fillRect(0, 0, size, size);

  // buildings: lots of small footprints; the streets drawn later cut them into blocks
  ctx.fillStyle = pal.building;
  for (let i = 0; i < 2600; i++) {
    const w = (0.12 + rnd() * 0.3) * px;
    const h = (0.12 + rnd() * 0.3) * px;
    ctx.fillRect(rnd() * size, rnd() * size, w, h);
  }

  // parks
  ctx.fillStyle = pal.park;
  ctx.beginPath();
  ctx.roundRect(X(-4.2), Z(-2.9), 2.2 * px, 1.5 * px, 0.25 * px);
  ctx.roundRect(X(2.0), Z(3.1), 1.9 * px, 1.4 * px, 0.25 * px);
  ctx.fill();

  // the river, behind the mirror
  ctx.strokeStyle = pal.water;
  ctx.lineWidth = 0.55 * px;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(X(-11), Z(-3.4));
  ctx.bezierCurveTo(X(-5), Z(-1.6), X(-1), Z(-4.4), X(3), Z(-3.1));
  ctx.bezierCurveTo(X(6), Z(-2.2), X(8), Z(-3.9), X(11.5), Z(-3.0));
  ctx.stroke();

  const road = (draw, width) => {
    ctx.lineCap = "round";
    ctx.strokeStyle = pal.edge;
    ctx.lineWidth = width * px + 3;
    ctx.beginPath();
    draw();
    ctx.stroke();
    ctx.strokeStyle = pal.street;
    ctx.lineWidth = width * px;
    ctx.beginPath();
    draw();
    ctx.stroke();
  };

  // a street grid, turned a little so it does not line up with the mirror
  ctx.save();
  ctx.translate(X(YOU.x), Z(YOU.z));
  ctx.rotate(0.21);
  const span = FLOOR_SIZE * px;
  for (let i = -12; i <= 12; i++) {
    const major = i % 3 === 0;
    const offA = (i * 1.12 + (rnd() - 0.5) * 0.18) * px;
    const offB = (i * 1.02 + (rnd() - 0.5) * 0.18) * px;
    road(() => {
      ctx.moveTo(offA, -span);
      ctx.lineTo(offA, span);
    }, major ? 0.13 : 0.06);
    road(() => {
      ctx.moveTo(-span, offB);
      ctx.lineTo(span, offB);
    }, major ? 0.13 : 0.06);
  }
  ctx.restore();

  // two avenues crossing at your shop, and a roundabout around it
  road(() => {
    ctx.moveTo(X(YOU.x - 9), Z(YOU.z - 6.5));
    ctx.lineTo(X(YOU.x + 9), Z(YOU.z + 6.5));
  }, 0.19);
  road(() => {
    ctx.moveTo(X(YOU.x - 8), Z(YOU.z + 7.5));
    ctx.lineTo(X(YOU.x + 9), Z(YOU.z - 8.5));
  }, 0.16);
  road(() => ctx.arc(X(YOU.x), Z(YOU.z), 0.62 * px, 0, Math.PI * 2), 0.13);
  ctx.fillStyle = pal.park;
  ctx.beginPath();
  ctx.arc(X(YOU.x), Z(YOU.z), 0.5 * px, 0, Math.PI * 2);
  ctx.fill();

  // the local grid: rank checks around your shop, strongest close in
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const d = Math.hypot(gx, gz);
      if (d < 0.5) continue;
      ctx.fillStyle = `rgba(217, 119, 87, ${Math.max(0.12, 0.8 - d * 0.17).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(X(YOU.x + gx * 0.62), Z(YOU.z + gz * 0.62), 0.045 * px, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // fade out at the edges, so the map dissolves into the page
  ctx.globalCompositeOperation = "destination-in";
  const fade = ctx.createRadialGradient(X(0.4), Z(1.3), size * 0.08, X(0.4), Z(1.3), size * 0.43);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.55, "rgba(0,0,0,0.75)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}

function Floor({ theme }) {
  const { gl } = useThree();
  const texture = useMemo(() => {
    const t = srgbTexture(drawMap(theme));
    t.anisotropy = gl.capabilities.getMaxAnisotropy();
    return t;
  }, [theme, gl]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[FLOOR_CENTER[0], FLOOR_Y, FLOOR_CENTER[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-2}>
      <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/* ------------------------------------------------------- reflection-only room */

/**
 * The room behind the viewer: warm walls, a tall window and a soft glow. It is only switched on while the
 * mirror renders its reflection, so it fills the glass without ever covering the page.
 */
function roomCanvas(theme) {
  const pal = PALETTE[theme];
  const [canvas, ctx] = makeCanvas(2048, 1024);
  const g = ctx.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, pal.roomTop);
  g.addColorStop(0.5, pal.roomMid);
  g.addColorStop(1, pal.roomLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2048, 1024);

  // The mirror looks back towards u ~ 0.16 of the sphere; put the window and its glow there.
  const cx = 0.155 * 2048;
  const glow = ctx.createRadialGradient(cx, 330, 10, cx, 330, 420);
  glow.addColorStop(0, pal.windowGlow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 2048, 1024);

  const ww = 130;
  const wh = 270;
  const wx = cx - ww / 2;
  const wy = 200;
  ctx.fillStyle = pal.window;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, [ww / 2, ww / 2, 6, 6]);
  ctx.fill();
  ctx.strokeStyle = pal.roomMid;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, wy + 4);
  ctx.lineTo(cx, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.5);
  ctx.lineTo(wx + ww, wy + wh * 0.5);
  ctx.stroke();

  // a second, softer light further round, so the glass is never flat
  const strip = ctx.createLinearGradient(0.07 * 2048, 0, 0.1 * 2048, 0);
  strip.addColorStop(0, "rgba(255,248,236,0)");
  strip.addColorStop(0.5, theme === "dark" ? "rgba(255,226,196,0.16)" : "rgba(255,255,255,0.6)");
  strip.addColorStop(1, "rgba(255,248,236,0)");
  ctx.fillStyle = strip;
  ctx.fillRect(0.07 * 2048, 120, 0.03 * 2048, 520);
  return canvas;
}

function badgeCanvas(spec) {
  const [canvas, ctx] = makeCanvas(256, 128);
  // Drawn back to front, because the mirror flips it again.
  ctx.translate(256, 0);
  ctx.scale(-1, 1);
  const you = spec.you;
  ctx.fillStyle = you ? CLAY : "rgba(250, 249, 245, 0.94)";
  ctx.beginPath();
  ctx.roundRect(18, 22, 220, 84, 42);
  ctx.fill();
  ctx.strokeStyle = you ? "rgba(255,255,255,0.35)" : "rgba(20,20,19,0.14)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = you ? "#faf9f5" : "#141413";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${you ? 56 : 50}px "Newsreader Variable", Georgia, serif`;
  ctx.fillText(`#${spec.rank}`, 128, 66);
  return canvas;
}

function ReflectionOnly({ theme, world }) {
  const group = useRef(null);
  const roomTexture = useMemo(() => srgbTexture(roomCanvas(theme)), [theme]);
  const badges = useMemo(() => PINS.map((spec) => srgbTexture(badgeCanvas(spec))), []);
  const sprites = useRef([]);

  useEffect(() => {
    world.reflectionOnly = group.current;
    if (group.current) group.current.visible = false;
    return () => {
      world.reflectionOnly = null;
    };
  }, [world]);

  // Redraw the badges once the display font has loaded, so they match the page.
  useEffect(() => {
    let cancelled = false;
    document.fonts?.load?.('500 56px "Newsreader Variable"').then(() => {
      if (cancelled) return;
      PINS.forEach((spec, i) => {
        badges[i].image = badgeCanvas(spec);
        badges[i].needsUpdate = true;
      });
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [badges]);

  useEffect(() => () => roomTexture.dispose(), [roomTexture]);
  useEffect(() => () => badges.forEach((b) => b.dispose()), [badges]);

  useFrame((state) => {
    const t = state.clock.elapsedTime - world.t0;
    PINS.forEach((spec, i) => {
      const sprite = sprites.current[i];
      const pin = world.pins[i];
      if (!sprite || !pin?.group) return;
      const p = pin.group.position;
      sprite.position.set(p.x, p.y + 1.02 * spec.s + 0.16, p.z);
      const show = clamp01((t - spec.delay - 0.55) / 0.5);
      sprite.material.opacity = show;
      const k = (spec.you ? 0.8 : 0.52) * (0.85 + 0.15 * show);
      sprite.scale.set(k, k / 2, 1);
    });
  });

  return (
    <group ref={group} visible={false}>
      <mesh>
        <sphereGeometry args={[40, 64, 32]} />
        <meshBasicMaterial map={roomTexture} side={BackSide} toneMapped={false} depthWrite={false} />
      </mesh>
      {PINS.map((spec, i) => (
        <sprite key={spec.rank} ref={(el) => (sprites.current[i] = el)}>
          <spriteMaterial map={badges[i]} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------- the mirror */

const GlassShader = {
  name: "DarpanGlass",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uRipples: { value: [] },
    uHover: { value: new Vector2(0, -5) },
    uHoverAmt: { value: 0 },
    uW: { value: GLASS_W },
    uR0: { value: GLASS_R0 },
    uSheen: { value: new Color() },
    uBevel: { value: new Color() },
    uVeil: { value: new Color() },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocal;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vLocal = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uReveal;
    uniform vec4 uRipples[8];
    uniform vec2 uHover;
    uniform float uHoverAmt;
    uniform float uW;
    uniform float uR0;
    uniform vec3 uSheen;
    uniform vec3 uBevel;
    uniform vec3 uVeil;
    varying vec4 vUv;
    varying vec2 vLocal;
    #include <logdepthbuf_pars_fragment>

    // Signed distance to the arch outline (negative inside).
    float arch(vec2 p) {
      if (p.y > uR0) return length(p - vec2(0.0, uR0)) - uW;
      return max(abs(p.x) - uW, -p.y);
    }

    vec3 reflection(vec2 off) {
      return texture2DProj(tDiffuse, vec4(vUv.xy + off * vUv.w, vUv.zw)).rgb;
    }

    void main() {
      #include <logdepthbuf_fragment>
      vec2 p = vLocal;
      float edge = -arch(p);

      // ripples: rings that travel outward from where the glass was touched
      vec2 disp = vec2(0.0);
      float crest = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 r = uRipples[i];
        float age = uTime - r.z;
        if (r.w > 0.0 && age > 0.0 && age < 4.0) {
          vec2 d = p - r.xy;
          float dist = length(d);
          float x = dist - age * 0.85;
          float env = exp(-x * x * 9.0) * exp(-age * 1.15) * r.w * smoothstep(0.0, 0.2, age);
          float w = sin(x * 22.0) * env;
          disp += (d / (dist + 0.0001)) * w;
          crest += w;
        }
      }

      // the cursor works like a soft lens
      vec2 h = p - uHover;
      disp -= h * exp(-dot(h, h) * 5.0) * uHoverAmt * 0.9;

      // the bevelled edge bends the reflection and splits it a little, like cut glass
      vec2 e = vec2(0.003, 0.0);
      vec2 grad = vec2(arch(p + e.xy) - arch(p - e.xy), arch(p + e.yx) - arch(p - e.yx)) / 0.006;
      float bevel = 1.0 - smoothstep(0.0, 0.085, edge);
      disp += grad * bevel * 1.6;

      vec2 off = disp * 0.014;
      float split = 0.25 + bevel * 0.9;
      vec3 col;
      col.r = reflection(off * (1.0 + split * 0.14)).r;
      col.g = reflection(off).g;
      col.b = reflection(off * (1.0 - split * 0.14)).b;
      col *= color;

      // silvered glass darkens slightly towards the frame
      col *= mix(0.8, 1.0, smoothstep(0.0, 0.55, edge));

      // light on the bevel, strongest on the upper-left facets, plus a glint on ripple crests
      float facing = clamp(dot(normalize(grad + 1e-5), normalize(vec2(-0.55, 0.85))), 0.0, 1.0);
      col += uBevel * bevel * (0.05 + 0.34 * pow(facing, 3.0));
      col += uSheen * max(crest, 0.0) * 0.08;

      // a slow sheen that sweeps across the glass every few seconds
      float cycle = fract(uTime / 9.0);
      float s = p.x * 0.5 + p.y * 0.86;
      float pos = mix(-2.2, 5.4, cycle);
      float band = exp(-pow((s - pos) * 2.6, 2.0)) * 0.09 + exp(-pow((s - pos - 0.42) * 10.0, 2.0)) * 0.06;
      col += uSheen * band * smoothstep(0.0, 0.2, edge);

      // intro: the silvering spreads up the glass from the bottom, with a bright line at its front
      float line = uReveal * (uR0 + uW + 0.6) - 0.3;
      float veil = smoothstep(line - 0.2, line + 0.02, p.y);
      col = mix(col, uVeil, veil);
      col += uSheen * exp(-pow((p.y - line) * 12.0, 2.0)) * 0.9 * (1.0 - uReveal);

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

function archShape(halfWidth, straight, bottom) {
  const shape = new Shape();
  shape.moveTo(-halfWidth, bottom);
  shape.lineTo(halfWidth, bottom);
  shape.lineTo(halfWidth, straight);
  shape.absarc(0, straight, halfWidth, 0, Math.PI, false);
  shape.lineTo(-halfWidth, bottom);
  return shape;
}

function archPath(halfWidth, straight) {
  const path = new Path();
  path.moveTo(-halfWidth, 0);
  path.lineTo(halfWidth, 0);
  path.lineTo(halfWidth, straight);
  path.absarc(0, straight, halfWidth, 0, Math.PI, false);
  path.lineTo(-halfWidth, 0);
  return path;
}

function Mirror({ theme, world }) {
  const group = useRef(null);
  const pal = PALETTE[theme];

  const { frameGeometry, glassGeometry } = useMemo(() => {
    const outer = archShape(GLASS_W + FRAME, GLASS_R0, -FRAME);
    outer.holes.push(archPath(GLASS_W, GLASS_R0));
    const frame = new ExtrudeGeometry(outer, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.045,
      bevelSegments: 10,
      curveSegments: 72,
    });
    frame.translate(0, 0, -0.08);
    return { frameGeometry: frame, glassGeometry: new ShapeGeometry(archShape(GLASS_W + 0.03, GLASS_R0, -0.03), 72) };
  }, []);

  const reflector = useMemo(() => {
    const r = new Reflector(glassGeometry, {
      textureWidth: 1024,
      textureHeight: 1280,
      clipBias: 0.003,
      color: new Color("#ffffff"),
      shader: GlassShader,
    });
    r.material.uniforms.uRipples.value = Array.from({ length: 8 }, () => new Vector4(0, 0, -10, 0));
    // While the reflection renders, switch on what only the mirror should show (the room, the rank badges).
    const render = r.onBeforeRender;
    r.onBeforeRender = function (renderer, scene, camera) {
      const only = world.reflectionOnly;
      if (only) only.visible = true;
      render.call(this, renderer, scene, camera);
      if (only) only.visible = false;
    };
    return r;
  }, [glassGeometry, world]);

  useEffect(() => {
    const u = reflector.material.uniforms;
    u.color.value.set(pal.tint);
    u.uSheen.value.set(pal.sheen);
    u.uBevel.value.set(pal.bevel);
    u.uVeil.value.set(pal.veil);
  }, [reflector, pal]);

  useEffect(() => {
    world.glass = reflector;
    return () => {
      world.glass = null;
      reflector.dispose();
    };
  }, [reflector, world]);

  useEffect(
    () => () => {
      frameGeometry.dispose();
      glassGeometry.dispose();
    },
    [frameGeometry, glassGeometry]
  );

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = MIRROR_AT[1] + Math.sin(t * 0.7) * 0.05;
    g.rotation.y = MIRROR_YAW + Math.sin(t * 0.23) * 0.045 + world.yawNudge;
    const u = reflector.material.uniforms;
    u.uTime.value = t;
    u.uReveal.value = clamp01((t - world.t0 - 0.15) / 1.5);
  });

  const euler = useMemo(() => new Euler(MIRROR_LEAN, MIRROR_YAW, 0, "YXZ"), []);

  return (
    <group ref={group} position={MIRROR_AT} rotation={euler}>
      <mesh geometry={frameGeometry}>
        <meshPhysicalMaterial color={theme === "dark" ? "#d2b98c" : "#e0c690"} metalness={1} roughness={0.24} clearcoat={0.35} clearcoatRoughness={0.2} envMapIntensity={1.1} />
      </mesh>
      {/* a small clay ornament at the crown of the arch */}
      <mesh position={[0, GLASS_R0 + GLASS_W + FRAME * 0.5, 0.07]}>
        <sphereGeometry args={[0.065, 32, 16]} />
        <meshPhysicalMaterial color={CLAY} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
      </mesh>
      <primitive object={reflector} />
    </group>
  );
}

/* ------------------------------------------------------------------- pins */

/** A smooth teardrop, point down, as a surface of revolution. Its tip is at y = 0. */
function teardropGeometry(radius = 0.2, height = 0.38, steps = 64) {
  const profile = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI;
    const x = radius * 1.2 * Math.sin(t) * Math.pow(Math.sin(t / 2), 1.5);
    profile.push(new Vector2(Math.max(x, 0.0001), height - height * Math.cos(t)));
  }
  return new LatheGeometry(profile, 72);
}

function shadowTexture() {
  const [canvas, ctx] = makeCanvas(256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(20,16,12,1)");
  g.addColorStop(0.45, "rgba(20,16,12,0.45)");
  g.addColorStop(1, "rgba(20,16,12,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

function hopOffset(age) {
  if (age < 0 || age > 0.7) return 0;
  return Math.sin((age / 0.7) * Math.PI) * 0.75;
}

function Pin({ spec, index, world, geometry, shadowMap, pal }) {
  const group = useRef(null);
  const body = useRef(null);
  const shadow = useRef(null);

  useEffect(() => {
    world.pins[index] = { spec, group: group.current, body: body.current, landed: false, hovered: false, lift: 0, hopAt: -10 };
    if (body.current) body.current.userData.pinIndex = index;
  }, [world, index, spec]);

  useFrame((state) => {
    const g = group.current;
    const pin = world.pins[index];
    if (!g || !pin) return;
    const t = state.clock.elapsedTime - world.t0;
    const k = clamp01((t - spec.delay) / 0.85);
    const drop = 3.8 * (1 - easeOutBounce(k));
    if (!pin.landed && k > 0.37) {
      pin.landed = true;
      world.ring(spec.x, spec.z, spec.c, spec.s);
    }
    pin.lift = MathUtils.lerp(pin.lift, pin.hovered ? 1 : 0, 0.12);
    const age = state.clock.elapsedTime - pin.hopAt;
    const float = 0.1 + Math.sin(t * 0.9 + spec.ph) * 0.045;
    const y = FLOOR_Y + float + drop + hopOffset(age) + pin.lift * 0.14;
    g.visible = t >= spec.delay;
    g.position.set(spec.x, y, spec.z);
    const spin = age > 0 && age < 0.7 ? (age / 0.7) * Math.PI * 2 : 0;
    g.rotation.y = Math.sin(t * 0.45 + spec.ph) * 0.55 + spin + pin.lift * 0.4;
    // a landing squash
    const squash = k >= 1 ? 0 : Math.max(0, Math.sin(k * 14)) * (1 - k) * 0.12;
    g.scale.set(spec.s * (1 + squash), spec.s * (1 - squash), spec.s * (1 + squash));

    const s = shadow.current;
    if (s) {
      const height = y - FLOOR_Y;
      const spread = 1 + height * 0.35;
      s.scale.set(spec.s * 0.95 * spread, spec.s * 0.95 * spread, 1);
      s.material.opacity = g.visible ? pal.shadow * clamp01(1.25 - height * 0.42) : 0;
    }
  });

  return (
    <>
      <group ref={group} position={[spec.x, FLOOR_Y, spec.z]} scale={spec.s} visible={false}>
        <mesh ref={body} geometry={geometry}>
          <meshPhysicalMaterial color={spec.c} roughness={0.32} metalness={0} clearcoat={1} clearcoatRoughness={0.14} envMapIntensity={0.9} />
        </mesh>
        <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.43, 32]} />
          <meshStandardMaterial color={spec.dot} roughness={0.5} />
        </mesh>
      </group>
      <mesh ref={shadow} position={[spec.x, FLOOR_Y + 0.004, spec.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowMap} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Rings that spread across the map when a pin lands, and a steady "ping" from your shop. */
function Rings({ world }) {
  const meshes = useRef([]);
  const slots = useMemo(() => Array.from({ length: 10 }, () => ({ start: -10, size: 1 })), []);
  const geometry = useMemo(() => new RingGeometry(0.9, 1, 96), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    let next = 0;
    world.ring = (x, z, color, size) => {
      const mesh = meshes.current[next];
      const slot = slots[next];
      next = (next + 1) % slots.length;
      if (!mesh) return;
      slot.start = world.now;
      slot.size = size;
      mesh.position.set(x, FLOOR_Y + 0.006, z);
      mesh.material.color.set(color);
    };
    return () => {
      world.ring = () => {};
    };
  }, [world, slots]);

  useFrame(() => {
    slots.forEach((slot, i) => {
      const mesh = meshes.current[i];
      if (!mesh) return;
      const age = world.now - slot.start;
      const life = 2.2;
      if (age < 0 || age > life) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      const k = age / life;
      const r = slot.size * (0.35 + k * 1.9);
      mesh.scale.set(r, r, 1);
      mesh.material.opacity = Math.pow(1 - k, 2) * 0.75;
    });
  });

  return slots.map((_, i) => (
    <mesh key={i} ref={(el) => (meshes.current[i] = el)} geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={-1}>
      <meshBasicMaterial transparent opacity={0} depthWrite={false} toneMapped={false} side={DoubleSide} />
    </mesh>
  ));
}

/* ------------------------------------------------------------ atmosphere */

const MOTES = 170;

function Motes({ theme }) {
  const pal = PALETTE[theme];
  const { gl } = useThree();
  const geometry = useMemo(() => {
    const rnd = mulberry32(5);
    const positions = new Float32Array(MOTES * 3);
    const seeds = new Float32Array(MOTES * 4);
    for (let i = 0; i < MOTES; i++) {
      positions[i * 3] = -3.4 + rnd() * 6.6;
      positions[i * 3 + 1] = rnd() * 4.2;
      positions[i * 3 + 2] = -0.4 + rnd() * 4.4;
      seeds.set([rnd(), 0.5 + rnd(), 1 + rnd() * 2.2, rnd()], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    g.setAttribute("aSeed", new BufferAttribute(seeds, 4));
    return g;
  }, []);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uColor: { value: new Color(pal.motes) }, uOpacity: { value: pal.moteOpacity }, uScale: { value: gl.getPixelRatio() } }),
    [pal, gl]
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        key={theme}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={pal.moteBlend}
        vertexShader={
          /* glsl */ `
          attribute vec4 aSeed;
          uniform float uTime;
          uniform float uScale;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            float t = uTime * aSeed.y;
            p.y = ${FLOOR_Y.toFixed(2)} + mod(p.y + uTime * 0.06 * aSeed.y, 4.2);
            p.x += sin(t * 0.6 + aSeed.x * 6.283) * 0.22;
            p.z += cos(t * 0.45 + aSeed.x * 3.1) * 0.16;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aSeed.z * uScale * (16.0 / -mv.z);
            float twinkle = 0.45 + 0.55 * sin(uTime * (0.8 + aSeed.w * 1.6) + aSeed.x * 40.0);
            float y = p.y - ${FLOOR_Y.toFixed(2)};
            vAlpha = twinkle * smoothstep(0.0, 0.6, y) * (1.0 - smoothstep(3.4, 4.2, y));
          }
        `
        }
        fragmentShader={
          /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(uColor, a * a * vAlpha * uOpacity);
            #include <colorspace_fragment>
          }
        `
        }
      />
    </points>
  );
}

/** A faint shaft of light from the upper left (dark theme only), which the motes drift through. */
function Beam({ theme }) {
  const pal = PALETTE[theme];
  const texture = useMemo(() => {
    const [canvas, ctx] = makeCanvas(256, 512);
    const across = ctx.createLinearGradient(0, 0, 256, 0);
    across.addColorStop(0, "rgba(255,226,190,0)");
    across.addColorStop(0.5, "rgba(255,226,190,1)");
    across.addColorStop(1, "rgba(255,226,190,0)");
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 256, 512);
    ctx.globalCompositeOperation = "destination-in";
    const along = ctx.createLinearGradient(0, 0, 0, 512);
    along.addColorStop(0, "rgba(0,0,0,0.9)");
    along.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = along;
    ctx.fillRect(0, 0, 256, 512);
    return srgbTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  if (!pal.beam) return null;
  return (
    <mesh position={[-1.3, 1.4, 1.2]} rotation={[0, 0, 0.42]}>
      <planeGeometry args={[2.4, 8]} />
      <meshBasicMaterial map={texture} transparent opacity={pal.beam} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** A soft shadow under the floating mirror. */
function MirrorShadow({ map, pal }) {
  const ref = useRef(null);
  useFrame((state) => {
    const s = 1 + Math.sin(state.clock.elapsedTime * 0.7) * 0.04;
    if (ref.current) ref.current.scale.set(3.1 * s, 0.75 * s, 1);
  });
  return (
    <mesh ref={ref} position={[MIRROR_AT[0], FLOOR_Y + 0.003, MIRROR_AT[2] + 0.05]} rotation={[-Math.PI / 2, 0, -MIRROR_YAW]} renderOrder={-1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} transparent opacity={pal.shadow * 1.1} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * Image-based lighting with nothing to download: a room with a few soft light boxes, turned into an
 * environment map. The dark gaps between the boxes are what make the brass read as metal.
 */
function Studio({ theme }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pal = PALETTE[theme];
    const room = new Scene();
    room.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color(pal.envRoom), side: BackSide })));
    const softBox = (width, height, position, intensity, color = "#fff6ea") => {
      const material = new MeshBasicMaterial({ color: new Color(color), side: DoubleSide });
      material.color.multiplyScalar(intensity);
      const mesh = new Mesh(new PlaneGeometry(width, height), material);
      mesh.position.set(...position);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    softBox(9, 5, [-6, 6, 6], 3.2);
    softBox(8, 5, [1, 9, 2], 2.2);
    softBox(2.2, 11, [8, 1, 4], 2.4, "#ffe3c4");
    softBox(14, 1.6, [0, -6.5, 5], 0.7);
    softBox(8, 8, [0, 5, -9], 1.4, "#e2ebff");
    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(room, 0.03);
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      room.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    };
  }, [gl, scene, theme]);
  return null;
}

/* ------------------------------------------------------------- interaction */

/** Tracks the pointer over the canvas from the window, so the canvas itself never blocks clicks on the page. */
function usePointer(element) {
  const ref = useRef({ x: 0, y: 0, inside: false, moves: 0, clicks: [] });
  useEffect(() => {
    if (!element) return undefined;
    const locate = (e) => {
      const r = element.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      const p = ref.current;
      p.x = x;
      p.y = y;
      p.inside = Math.abs(x) <= 1 && Math.abs(y) <= 1;
      return p;
    };
    const onMove = (e) => {
      locate(e).moves++;
    };
    const onDown = (e) => {
      const p = locate(e);
      if (p.inside) p.clicks.push([p.x, p.y]);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [element]);
  return ref;
}

function Director({ world, onReady }) {
  const { gl, camera } = useThree();
  const pointer = usePointer(gl.domElement);
  const light = useRef(null);
  const tools = useMemo(
    () => ({
      raycaster: new Raycaster(),
      ndc: new Vector2(),
      local: new Vector3(),
      cursor: new Vector3(),
      smooth: new Vector2(),
      lastSpawn: new Vector2(99, 99),
      lastSpawnAt: 0,
      lastMoves: 0,
      lastInput: 0,
      lastDrop: 0,
      lastPing: 0,
      rippleSlot: 0,
      frames: 0,
      hoverAmt: 0,
    }),
    []
  );

  useFrame((state, delta) => {
    const now = state.clock.elapsedTime;
    if (world.t0 < 0) world.t0 = now;
    world.now = now;
    const t = now - world.t0;
    const p = pointer.current;
    const k = 1 - Math.pow(0.002, Math.min(delta, 0.1));

    // camera: drifts with the pointer (which is what makes the reflection shift) and rises as the page scrolls
    tools.smooth.x = MathUtils.lerp(tools.smooth.x, MathUtils.clamp(p.x, -1.3, 1.3), k);
    tools.smooth.y = MathUtils.lerp(tools.smooth.y, MathUtils.clamp(p.y, -1.3, 1.3), k);
    const scroll = clamp01((typeof window !== "undefined" ? window.scrollY : 0) / 700);
    camera.position.set(
      CAMERA[0] + tools.smooth.x * 0.55 + Math.sin(t * 0.21) * 0.12,
      CAMERA[1] + tools.smooth.y * 0.32 + scroll * 1.3,
      CAMERA[2] - scroll * 0.6
    );
    camera.lookAt(LOOK.x, LOOK.y - scroll * 0.5, LOOK.z);
    world.yawNudge = MathUtils.lerp(world.yawNudge, tools.smooth.x * 0.06 + scroll * 0.22, k);

    // a warm light follows the cursor through the scene
    tools.cursor.set(tools.smooth.x, tools.smooth.y, 0.5).unproject(camera);
    tools.cursor.sub(camera.position).normalize().multiplyScalar(6.5).add(camera.position);
    if (light.current) {
      light.current.position.copy(tools.cursor);
      light.current.intensity = MathUtils.lerp(light.current.intensity, p.inside ? 5 : 1.5, k * 0.5);
    }

    const glass = world.glass;
    const moved = p.moves !== tools.lastMoves;
    tools.lastMoves = p.moves;
    if (moved || p.clicks.length) tools.lastInput = now;

    const spawn = (x, y, strength) => {
      if (!glass) return;
      const slot = glass.material.uniforms.uRipples.value[tools.rippleSlot];
      tools.rippleSlot = (tools.rippleSlot + 1) % 8;
      slot.set(x, y, now, strength);
    };

    let hoveringGlass = false;
    if (p.inside && (moved || p.clicks.length)) {
      tools.ndc.set(p.x, p.y);
      tools.raycaster.setFromCamera(tools.ndc, camera);
      const bodies = world.pins.map((pin) => pin?.body).filter(Boolean);
      const pinHit = tools.raycaster.intersectObjects(bodies, false)[0];
      world.pins.forEach((pin) => pin && (pin.hovered = false));
      if (pinHit) world.pins[pinHit.object.userData.pinIndex].hovered = true;
      const glassHit = glass ? tools.raycaster.intersectObject(glass, false)[0] : null;
      if (glassHit) {
        hoveringGlass = true;
        glass.worldToLocal(tools.local.copy(glassHit.point));
        glass.material.uniforms.uHover.value.set(tools.local.x, tools.local.y);
        if (tools.local.distanceTo(new Vector3(tools.lastSpawn.x, tools.lastSpawn.y, 0)) > 0.22 && now - tools.lastSpawnAt > 0.08) {
          spawn(tools.local.x, tools.local.y, 0.45);
          tools.lastSpawn.set(tools.local.x, tools.local.y);
          tools.lastSpawnAt = now;
        }
      }
      for (let c = 0; c < p.clicks.length; c++) {
        if (pinHit) {
          const pin = world.pins[pinHit.object.userData.pinIndex];
          if (now - pin.hopAt > 0.7) {
            pin.hopAt = now;
            world.ring(pin.spec.x, pin.spec.z, pin.spec.c, pin.spec.s);
          }
        } else if (glassHit) {
          spawn(tools.local.x, tools.local.y, 1.6);
        }
      }
      p.clicks.length = 0;
      world.overGlass = hoveringGlass;
    } else if (!p.inside) {
      world.overGlass = false;
      world.pins.forEach((pin) => pin && (pin.hovered = false));
      p.clicks.length = 0;
    }

    if (glass) {
      tools.hoverAmt = MathUtils.lerp(tools.hoverAmt, world.overGlass ? 1 : 0, k * 0.6);
      glass.material.uniforms.uHoverAmt.value = tools.hoverAmt;
    }

    // left alone, the glass still gets the odd drop, so it always feels like liquid
    if (glass && t > 2.6 && now - tools.lastInput > 3.5 && now - tools.lastDrop > 5.2) {
      tools.lastDrop = now;
      const a = Math.random() * Math.PI * 2;
      spawn(Math.cos(a) * GLASS_W * 0.45, GLASS_R0 * 0.55 + Math.sin(a) * 0.6, 0.55);
    }

    // your shop keeps pinging once it has landed
    if (world.pins[0]?.landed && now - tools.lastPing > 2.8) {
      tools.lastPing = now;
      world.ring(YOU.x, YOU.z, CLAY, YOU.s * 0.9);
    }

    tools.frames++;
    if (tools.frames === 3) onReady?.();
  });

  return <pointLight ref={light} color="#ffd8ae" intensity={1.5} distance={9} decay={1.6} />;
}

/* ------------------------------------------------------------------ scene */

function Stage({ theme, onReady }) {
  const pal = PALETTE[theme];
  const world = useMemo(
    () => ({ t0: -1, now: 0, pins: [], glass: null, reflectionOnly: null, ring: () => {}, yawNudge: 0, overGlass: false }),
    []
  );
  const pinGeometry = useMemo(() => teardropGeometry(), []);
  const shadowMap = useMemo(() => shadowTexture(), []);
  useEffect(
    () => () => {
      pinGeometry.dispose();
      shadowMap.dispose();
    },
    [pinGeometry, shadowMap]
  );

  return (
    <>
      <Studio theme={theme} />
      <hemisphereLight args={[pal.hemiSky, pal.hemiGround, pal.hemi]} />
      <directionalLight position={[-4, 7, 6]} intensity={pal.key} color="#fff2e2" />
      <Director world={world} onReady={onReady} />
      <ReflectionOnly theme={theme} world={world} />
      <Floor theme={theme} />
      <Rings world={world} />
      <MirrorShadow map={shadowMap} pal={pal} />
      <Mirror theme={theme} world={world} />
      {PINS.map((spec, i) => (
        <Pin key={spec.rank} spec={spec} index={i} world={world} geometry={pinGeometry} shadowMap={shadowMap} pal={pal} />
      ))}
      <Beam theme={theme} />
      <Motes theme={theme} />
    </>
  );
}

export default function MirrorScene({ theme = "light", active = true, onReady }) {
  return (
    <Canvas
      flat
      dpr={[1, 1.5]}
      camera={{ position: CAMERA, fov: FOV, near: 0.1, far: 120 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      frameloop={active ? "always" : "never"}
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <Stage theme={theme} onReady={onReady} />
    </Canvas>
  );
}
