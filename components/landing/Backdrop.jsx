/**
 * Ambient backgrounds for the landing page, drawn in code (no images or video to download).
 *
 * Light theme: warm window light falling across the page, with the soft, slowly swaying shadows of leaves.
 * Dark theme: the out-of-focus lights of a shop street at dusk, drifting very slowly.
 *
 * Everything is decorative (aria-hidden), positions are fixed numbers so the server and browser markup always
 * match, only `transform` and `opacity` animate (cheap for the browser), and all motion stops for visitors who
 * ask for reduced motion (see landing.css). The theme decides which layer shows.
 */

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n) => Math.round(n * 10) / 10;

/** A few curved branches with leaves along them, as one SVG path set (the shadow a tree casts through a window). */
function buildBranches(seed) {
  const rnd = seeded(seed);
  const stems = [];
  const leaves = [];
  const branches = [
    { x: -40, y: 40, angle: 0.42, length: 560 },
    { x: -60, y: 260, angle: 0.16, length: 480 },
    { x: 120, y: -40, angle: 1.05, length: 380 },
  ];
  for (const b of branches) {
    const steps = 14;
    let { x, y, angle } = b;
    let d = `M${round(x)} ${round(y)}`;
    for (let i = 1; i <= steps; i++) {
      angle += (rnd() - 0.5) * 0.22;
      const nx = x + Math.cos(angle) * (b.length / steps);
      const ny = y + Math.sin(angle) * (b.length / steps);
      d += ` Q${round((x + nx) / 2 + (rnd() - 0.5) * 12)} ${round((y + ny) / 2 + (rnd() - 0.5) * 12)} ${round(nx)} ${round(ny)}`;
      x = nx;
      y = ny;
      // a pair of leaves at most joints
      if (i > 1 && rnd() > 0.15) {
        for (const side of [-1, 1]) {
          if (rnd() < 0.25) continue;
          const la = angle + side * (0.7 + rnd() * 0.5);
          const len = 34 + rnd() * 30;
          leaves.push({
            cx: round(x + Math.cos(la) * len * 0.55),
            cy: round(y + Math.sin(la) * len * 0.55),
            rx: round(len * 0.5),
            ry: round(len * 0.2),
            rot: round((la * 180) / Math.PI),
          });
        }
      }
    }
    stems.push(d);
  }
  return { stems, leaves };
}

const BRANCHES = buildBranches(7);

/** Bokeh: soft discs of warm light. Position (% of the area), size (px), colour, drift duration and delay (s). */
const LIGHTS = (() => {
  const rnd = seeded(23);
  const colours = ["#d97757", "#e8a15f", "#f3d4ae", "#d97757", "#c46a4c", "#f0b977", "#6a9bcc"];
  return Array.from({ length: 16 }, (_, i) => ({
    x: round(rnd() * 100),
    y: round(8 + rnd() * 74),
    size: Math.round(40 + rnd() * 150),
    colour: colours[i % colours.length],
    alpha: round(0.18 + rnd() * 0.32),
    dur: Math.round(18 + rnd() * 22),
    delay: -Math.round(rnd() * 30),
    dx: Math.round((rnd() - 0.5) * 80),
    dy: Math.round((rnd() - 0.5) * 50),
  }));
})();

function Leaves() {
  return (
    <svg className="lp-bd-leaves" viewBox="0 0 700 520" preserveAspectRatio="xMinYMin slice" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round">
        {BRANCHES.stems.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <g fill="currentColor">
        {BRANCHES.leaves.map((l, i) => (
          <ellipse key={i} cx={l.cx} cy={l.cy} rx={l.rx} ry={l.ry} transform={`rotate(${l.rot} ${l.cx} ${l.cy})`} />
        ))}
      </g>
    </svg>
  );
}

/**
 * @param {{ variant?: "hero" | "card" }} props  "hero" fills the whole width of the page behind the hero;
 *   "card" fills its (positioned) parent, for the final call to action.
 */
export default function Backdrop({ variant = "hero" }) {
  const lights = variant === "card" ? LIGHTS.filter((_, i) => i % 2 === 0) : LIGHTS;
  return (
    <div className={`lp-bd lp-bd-${variant}`} aria-hidden="true">
      {/* light theme: window light and leaf shadows */}
      <div className="lp-bd-day">
        <div className="lp-bd-window" />
        <div className="lp-bd-sway">
          <Leaves />
        </div>
        <div className="lp-bd-sway lp-bd-sway-2">
          <Leaves />
        </div>
      </div>
      {/* dark theme: the lights of a shop street at dusk */}
      <div className="lp-bd-night">
        {lights.map((l, i) => (
          <span
            key={i}
            className="lp-bd-light"
            style={{
              left: `${l.x}%`,
              top: `${l.y}%`,
              width: l.size,
              height: l.size,
              "--c": l.colour,
              "--a": l.alpha,
              "--dur": `${l.dur}s`,
              "--delay": `${l.delay}s`,
              "--dx": `${l.dx}px`,
              "--dy": `${l.dy}px`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
