"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PCFSoftShadowMap,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  Shape,
  SRGBColorSpace,
  Vector3,
} from "three";
import { toneColor } from "../../lib/geo-terrain.mjs";
import { teardropGeometry } from "./pinGeometry";

/**
 * The Local grid as a small 3D terrain: one pillar per scanned point, taller where the business ranks better,
 * coloured with the same rank tones as the flat heatmap, standing on a plate with faint streets. A clay pin
 * floats over the tracked location in the middle. Drag to turn it; click a pillar to select that point.
 *
 * Everything the user can learn here is also in the flat view and the detail panel next to it (which is where
 * screen readers and keyboard users get it), so this canvas is decorative to assistive technology.
 * It renders on demand: it animates while something is moving or for a short while after the last
 * interaction, then stops drawing until the pointer comes back. Loaded lazily by components/GeoGridCard.jsx.
 */

const SPACING = 1;
const PILLAR = 0.74; // width of a pillar
const IDLE_AFTER_S = 14; // stop animating this long after the last interaction

const PALETTE = {
  light: { plate: "#efeadf", plateEdge: "#e2dccd", street: "#faf8f2", label: "#141413", labelBg: "rgba(250,249,245,0.92)", envRoom: "#9c9486", hemiSky: "#fffaf2", hemiGround: "#cbbfa8", hemi: 1.25, key: 1.45 },
  dark: { plate: "#24231f", plateEdge: "#1b1a18", street: "#302e2a", label: "#faf9f5", labelBg: "rgba(30,29,27,0.9)", envRoom: "#2b2926", hemiSky: "#efe2d2", hemiGround: "#2e2924", hemi: 0.8, key: 1.4 },
};

const CLAY = "#d97757";

function easeOutBack(x) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundedRect(width, depth, radius) {
  const w = width / 2;
  const d = depth / 2;
  const s = new Shape();
  s.moveTo(-w + radius, -d);
  s.lineTo(w - radius, -d);
  s.quadraticCurveTo(w, -d, w, -d + radius);
  s.lineTo(w, d - radius);
  s.quadraticCurveTo(w, d, w - radius, d);
  s.lineTo(-w + radius, d);
  s.quadraticCurveTo(-w, d, -w, d - radius);
  s.lineTo(-w, -d + radius);
  s.quadraticCurveTo(-w, -d, -w + radius, -d);
  return s;
}

/** A rounded square column one unit tall, standing on y = 0 (scaled in y to each pillar's height). */
function pillarGeometry() {
  const bevel = 0.035;
  const g = new ExtrudeGeometry(roundedRect(PILLAR - bevel * 2, PILLAR - bevel * 2, 0.1), {
    depth: 1 - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 8,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

function plateGeometry(size) {
  const g = new ExtrudeGeometry(roundedRect(size, size, 0.32), {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 4,
    curveSegments: 12,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.2, 0);
  return g;
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")];
}

function srgb(canvas) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Faint streets running between the points, and a few that cut across, so the plate reads as a neighbourhood. */
function streetsTexture(gridSize, theme) {
  const pal = PALETTE[theme];
  const px = 1024;
  const [canvas, ctx] = makeCanvas(px, px);
  const unit = px / (gridSize + 0.5);
  const offset = px / 2;
  ctx.strokeStyle = pal.street;
  ctx.lineCap = "round";
  ctx.lineWidth = unit * 0.13;
  ctx.beginPath();
  for (let i = 0; i <= gridSize; i++) {
    const v = offset + (i - gridSize / 2) * unit;
    ctx.moveTo(v, unit * 0.15);
    ctx.lineTo(v, px - unit * 0.15);
    ctx.moveTo(unit * 0.15, v);
    ctx.lineTo(px - unit * 0.15, v);
  }
  ctx.stroke();
  ctx.lineWidth = unit * 0.09;
  ctx.beginPath();
  ctx.moveTo(unit * 0.3, px * 0.18);
  ctx.lineTo(px - unit * 0.3, px * 0.86);
  ctx.moveTo(px * 0.12, px - unit * 0.3);
  ctx.lineTo(px * 0.7, unit * 0.3);
  ctx.stroke();
  return srgb(canvas);
}

function labelCanvas(text, { selected, theme }) {
  const pal = PALETTE[theme];
  const [canvas, ctx] = makeCanvas(160, 80);
  ctx.fillStyle = selected ? CLAY : pal.labelBg;
  ctx.beginPath();
  ctx.roundRect(8, 10, 144, 60, 30);
  ctx.fill();
  if (!selected) {
    ctx.strokeStyle = theme === "dark" ? "rgba(250,249,245,0.16)" : "rgba(20,20,19,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = selected ? "#faf9f5" : pal.label;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 40px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillText(text, 80, 42);
  return canvas;
}

/** Image-based lighting with nothing to download (same approach as the landing page's mirror). */
function Studio({ theme }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const room = new Scene();
    room.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color(PALETTE[theme].envRoom), side: BackSide })));
    const softBox = (w, h, position, intensity) => {
      const material = new MeshBasicMaterial({ color: new Color("#fff6ea"), side: DoubleSide });
      material.color.multiplyScalar(intensity);
      const mesh = new Mesh(new PlaneGeometry(w, h), material);
      mesh.position.set(...position);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    softBox(10, 6, [-6, 8, 5], 2.6);
    softBox(4, 10, [8, 3, 3], 1.6);
    softBox(10, 4, [0, 6, -8], 1.2);
    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(room, 0.04);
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

function Pillar({ cell, geometry, theme, selected, motion, onSelect, labelled, colors }) {
  const mesh = useRef(null);
  const label = useRef(null);
  const outline = useRef(null);
  const hovered = useRef(false);
  const color = useMemo(() => new Color(colors?.[cell.tone] ?? toneColor(cell.tone, theme)), [cell.tone, theme, colors]);
  const texture = useMemo(() => srgb(labelCanvas(cell.text, { selected, theme })), [cell.text, selected, theme]);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const t = motion.clock - cell.ring * 0.085;
    const k = motion.reduce ? 1 : MathUtils.clamp(t / 0.75, 0, 1);
    const h = Math.max(0.001, cell.height * (k <= 0 ? 0 : easeOutBack(k)));
    m.scale.y = h;
    const glow = hovered.current ? 0.12 : selected ? 0.06 : 0;
    m.material.emissiveIntensity = MathUtils.lerp(m.material.emissiveIntensity, glow, 0.2);
    if (label.current) {
      label.current.position.y = h + (selected ? 0.36 : 0.27);
      const show = selected || hovered.current || labelled;
      const target = show ? MathUtils.clamp((k - 0.6) / 0.4, 0, 1) * (selected ? 1 : 0.95) : 0;
      label.current.material.opacity = MathUtils.lerp(label.current.material.opacity, target, 0.25);
      const s = selected ? 0.66 : 0.5;
      label.current.scale.set(s, s / 2, 1);
    }
    if (outline.current) outline.current.material.opacity = selected ? 0.95 : 0;
  });

  return (
    <group position={[cell.x, 0, cell.z]}>
      <mesh
        ref={mesh}
        geometry={geometry}
        castShadow
        receiveShadow
        scale={[1, 0.001, 1]}
        onPointerOver={(e) => {
          e.stopPropagation();
          hovered.current = true;
          motion.poke();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          hovered.current = false;
          motion.poke();
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return; // that was a drag, not a click
          onSelect(cell.row, cell.col);
        }}
      >
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0} roughness={0.42} clearcoat={0.35} clearcoatRoughness={0.3} envMapIntensity={0.8} />
      </mesh>
      {/* a clay outline on the plate around the selected point */}
      <mesh ref={outline} position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[PILLAR * 0.6, PILLAR * 0.68, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={CLAY} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <sprite ref={label} position={[0, 0.3, 0]} renderOrder={2}>
        <spriteMaterial map={texture} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** The tracked location: a clay pin floating above the middle pillar. */
function CenterPin({ cell, motion }) {
  const ref = useRef(null);
  const geometry = useMemo(() => teardropGeometry(0.2, 0.38), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((state) => {
    const g = ref.current;
    if (!g || !cell) return;
    const t = state.clock.elapsedTime;
    const k = motion.reduce ? 1 : MathUtils.clamp((motion.clock - 0.5) / 0.6, 0, 1);
    g.visible = k > 0;
    g.position.y = cell.height + 0.58 + (motion.reduce ? 0 : Math.sin(t * 1.6) * 0.06) + (1 - easeOutBack(k)) * 1.5;
    g.rotation.y = motion.reduce ? 0.4 : t * 0.7;
  });
  if (!cell) return null;
  return (
    <group ref={ref} position={[cell.x, cell.height + 0.6, cell.z]} scale={0.85}>
      <mesh geometry={geometry} castShadow>
        <meshPhysicalMaterial color={CLAY} roughness={0.3} clearcoat={1} clearcoatRoughness={0.12} />
      </mesh>
      <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.43, 24]} />
        <meshStandardMaterial color="#faf9f5" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** Turns the camera around the terrain: dragging sets the target, and it eases there. */
function Rig({ gridSize, motion, view }) {
  const { camera } = useThree();
  const target = useMemo(() => new Vector3(0, 0.15, 0.35), []);
  const radius = gridSize * 2.05 + 4.6;
  useFrame((state, delta) => {
    const k = 1 - Math.pow(0.0005, Math.min(delta, 0.1));
    const sway = motion.reduce ? 0 : Math.sin(state.clock.elapsedTime * 0.22) * 0.1;
    view.yaw = MathUtils.lerp(view.yaw, view.targetYaw + (view.dragging ? 0 : sway), k);
    view.pitch = MathUtils.lerp(view.pitch, view.targetPitch, k);
    const r = radius;
    camera.position.set(
      target.x + r * Math.cos(view.pitch) * Math.sin(view.yaw),
      target.y + r * Math.sin(view.pitch),
      target.z + r * Math.cos(view.pitch) * Math.cos(view.yaw)
    );
    camera.lookAt(target);
  });
  return null;
}

/** Keeps the scene drawing while anything moves, then lets it rest (frameloop "demand"). */
function Clock({ motion, onReady }) {
  const frames = useRef(0);
  useFrame((state, delta) => {
    motion.clock += Math.min(delta, 0.1);
    const idle = performance.now() / 1000 - motion.lastPoke;
    if (motion.active && (idle < IDLE_AFTER_S || motion.view.dragging)) state.invalidate();
    frames.current++;
    if (frames.current === 2) onReady?.();
  });
  return null;
}

function Plate({ gridSize, theme }) {
  const size = gridSize * SPACING + 0.75;
  const geometry = useMemo(() => plateGeometry(size), [size]);
  const streets = useMemo(() => streetsTexture(gridSize, theme), [gridSize, theme]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => streets.dispose(), [streets]);
  const pal = PALETTE[theme];
  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial color={pal.plate} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.0015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size - 0.1, size - 0.1]} />
        <meshStandardMaterial map={streets} transparent roughness={0.95} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Terrain({ cells, gridSize, selectedKey, onSelect, theme, motion, colors }) {
  const geometry = useMemo(() => pillarGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const pal = PALETTE[theme];
  const center = cells.find((c) => c.isCenter);
  const half = (gridSize * SPACING) / 2 + 1;
  return (
    <>
      <Studio theme={theme} />
      <hemisphereLight args={[pal.hemiSky, pal.hemiGround, pal.hemi]} />
      <directionalLight
        position={[-4, 8, 5]}
        intensity={pal.key}
        color="#fff2e2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
        shadow-radius={5}
        shadow-camera-left={-half - 1}
        shadow-camera-right={half + 1}
        shadow-camera-top={half + 1}
        shadow-camera-bottom={-half - 1}
        shadow-camera-near={1}
        shadow-camera-far={25}
      />
      <Plate gridSize={gridSize} theme={theme} />
      {cells.map((cell) => (
        <Pillar
          key={cell.key}
          cell={cell}
          geometry={geometry}
          theme={theme}
          selected={cell.key === selectedKey}
          motion={motion}
          onSelect={onSelect}
          colors={colors}
          // On the big 7 x 7 grid only the strongest points keep a label (hover shows the rest), so it stays readable.
          labelled={gridSize <= 5 || cell.tone === "gold" || cell.tone === "green"}
        />
      ))}
      <CenterPin cell={center} motion={motion} />
    </>
  );
}

/**
 * @param {{ cells: ReturnType<import("../../lib/geo-terrain.mjs").terrainLayout>, gridSize: number, selectedKey: string|null,
 *   onSelect: (row:number, col:number) => void, theme: "light"|"dark", active: boolean, reduceMotion: boolean, onReady?: () => void,
 *   colors?: Record<string, string> }} props  `colors` overrides the pillar colour per rank tone (the landing page uses clay shades).
 */
export default function GeoTerrain({ cells, gridSize, selectedKey, onSelect, theme = "light", active = true, reduceMotion = false, onReady, colors }) {
  const wrap = useRef(null);
  const invalidateRef = useRef(null);
  const motion = useMemo(() => {
    const view = { yaw: 0.62, pitch: 0.66, targetYaw: 0.52, targetPitch: 0.68, dragging: false };
    const m = {
      clock: 0,
      lastPoke: 0,
      active: true,
      reduce: false,
      view,
      poke: () => {
        m.lastPoke = performance.now() / 1000;
        invalidateRef.current?.();
      },
    };
    return m;
  }, []);
  motion.reduce = reduceMotion;
  motion.active = active;

  // Restart the rise-in whenever a different scan is shown.
  const scanKey = `${gridSize}:${cells.map((c) => c.text).join(",")}`;
  useEffect(() => {
    motion.clock = 0;
    motion.poke();
  }, [scanKey, motion]);

  useEffect(() => {
    if (active) motion.poke();
  }, [active, motion, selectedKey, theme]);

  // Drag anywhere on the canvas to turn the terrain.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    let last = null;
    const view = motion.view;
    const down = (e) => {
      last = { x: e.clientX, y: e.clientY };
      view.dragging = true;
      motion.poke();
    };
    const move = (e) => {
      motion.poke();
      if (!last || !view.dragging) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      view.targetYaw = MathUtils.clamp(view.targetYaw - dx * 0.008, -1.3, 1.3);
      view.targetPitch = MathUtils.clamp(view.targetPitch + dy * 0.006, 0.32, 1.25);
    };
    const up = () => {
      last = null;
      view.dragging = false;
      motion.poke();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.style.cursor = "";
    };
  }, [motion]);

  return (
    <div ref={wrap} className="geo-3d-canvas">
      <Canvas
        flat
        shadows={{ type: PCFSoftShadowMap }}
        dpr={[1, 1.75]}
        frameloop={active ? "demand" : "never"}
        camera={{ fov: 32, near: 0.1, far: 80, position: [5, 6, 8] }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl, invalidate }) => {
          gl.setClearColor(0x000000, 0);
          invalidateRef.current = invalidate;
          motion.poke();
        }}
      >
        <Clock motion={motion} onReady={onReady} />
        <Rig gridSize={gridSize} motion={motion} view={motion.view} />
        <Terrain cells={cells} gridSize={gridSize} selectedKey={selectedKey} onSelect={onSelect} theme={theme} motion={motion} colors={colors} />
      </Canvas>
    </div>
  );
}
