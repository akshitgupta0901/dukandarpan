/**
 * The static hero illustration, matching the 3D scene: a tall arched mirror in a brass frame floating over a
 * softly drawn street map, with map pins in front of it (the clay one is "you", the rest are the competition).
 * The glass shows the room and your pin with its rank badge. Used on phones, when the visitor asks for reduced
 * motion, when WebGL is missing, and as the picture shown until the 3D scene is ready, so it has to look finished
 * on its own. The slow float is switched off for reduced motion in landing.css.
 */
const PIN_PATH = "M0 -36 C-21 -36 -32 -21 -32 -6 C-32 15 -5 38 0 46 C5 38 32 15 32 -6 C32 -21 21 -36 0 -36Z";

const PINS = [
  { x: 128, y: 436, c: "#d97757", dot: "#faf9f5", s: 1.45, d: 0 },
  { x: 428, y: 452, c: "#ebe4d3", dot: "#141413", s: 0.9, d: 1.1 },
  { x: 474, y: 384, c: "#4b4944", dot: "#faf9f5", s: 0.72, d: 2.2 },
  { x: 74, y: 352, c: "#6a9bcc", dot: "#faf9f5", s: 0.66, d: 3.0 },
  { x: 262, y: 504, c: "#788c5d", dot: "#faf9f5", s: 0.6, d: 2.7 },
];

const GLASS = "M190 430 L190 172 A90 90 0 0 1 370 172 L370 430 Z";
const FRAME = "M174 446 L174 172 A106 106 0 0 1 386 172 L386 446 Z";

function Pin({ x, y, c, dot, s }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={PIN_PATH} fill={c} />
      <path d="M-22 -24 C-14 -32 -2 -33 6 -31" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
      <circle cx="0" cy="-10" r="9" fill={dot} />
    </g>
  );
}

export default function HeroArt() {
  return (
    <svg className="lp-art" viewBox="0 0 520 560" role="img" aria-label="A mirror over a street map, reflecting an orange map pin ranked number one" focusable="false">
      <defs>
        <linearGradient id="lp-room" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--lp-room-a)" />
          <stop offset="0.62" stopColor="var(--lp-room-b)" />
          <stop offset="0.62" stopColor="var(--lp-floor)" />
          <stop offset="1" stopColor="var(--lp-floor)" />
        </linearGradient>
        <linearGradient id="lp-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3e2bd" />
          <stop offset="0.4" stopColor="#b89660" />
          <stop offset="0.7" stopColor="#e6cc96" />
          <stop offset="1" stopColor="#9c7d4c" />
        </linearGradient>
        <linearGradient id="lp-sheen" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lp-floor-fade" cx="0.5" cy="0.45" r="0.5">
          <stop offset="0.35" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="lp-floor-mask">
          <rect x="0" y="300" width="520" height="260" fill="url(#lp-floor-fade)" />
        </mask>
        <clipPath id="lp-glass-clip">
          <path d={GLASS} />
        </clipPath>
        <radialGradient id="lp-shadow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#140f0a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#140f0a" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* the map */}
      <g mask="url(#lp-floor-mask)">
        <rect x="0" y="300" width="520" height="260" fill="var(--lp-floor)" />
        <g stroke="var(--lp-floor-line)" strokeWidth="5" strokeLinecap="round">
          {[-260, -170, -80, 10, 100, 190, 280].map((x) => (
            <path key={`v${x}`} d={`M${270 + x * 0.55} 330 L${270 + x * 1.5} 560`} />
          ))}
          {[352, 384, 426, 480, 546].map((y) => (
            <path key={`h${y}`} d={`M0 ${y} L520 ${y - 26}`} />
          ))}
          <path d="M20 540 L520 360" strokeWidth="9" />
        </g>
        <ellipse cx="128" cy="482" rx="58" ry="17" fill="none" stroke="var(--clay)" strokeOpacity="0.45" strokeWidth="2" />
        <ellipse cx="128" cy="482" rx="92" ry="27" fill="none" stroke="var(--clay)" strokeOpacity="0.2" strokeWidth="2" />
      </g>

      <g className="lp-art-float">
        <ellipse cx="282" cy="470" rx="126" ry="16" fill="url(#lp-shadow)" />
        <path d={FRAME} fill="url(#lp-frame)" />
        <path d={GLASS} fill="url(#lp-room)" />
        <g clipPath="url(#lp-glass-clip)">
          {/* the window behind you, and the map continuing in the glass */}
          <rect x="300" y="128" width="46" height="96" rx="23" fill="var(--lp-room-a)" opacity="0.9" />
          <g stroke="var(--lp-floor-line)" strokeWidth="3" opacity="0.8">
            <path d="M190 360 L370 346 M190 392 L370 372 M240 330 L214 430 M300 330 L306 430 M352 330 L372 410" />
          </g>
          {/* your pin, and the rank only the mirror shows */}
          <g transform="translate(262 368) scale(0.82)">
            <path d={PIN_PATH} fill="#d97757" opacity="0.92" />
            <circle cx="0" cy="-10" r="9" fill="#faf9f5" />
          </g>
          <rect x="240" y="292" width="44" height="22" rx="11" fill="#d97757" />
          <text x="262" y="308" textAnchor="middle" fontFamily="var(--font-display)" fontSize="15" fill="#faf9f5">
            #1
          </text>
          <rect x="130" y="80" width="60" height="420" fill="url(#lp-sheen)" transform="rotate(24 280 290)" />
          <path d={GLASS} fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" />
        </g>
        <circle cx="280" cy="74" r="6" fill="#d97757" />
      </g>

      {PINS.map((p, i) => (
        <g key={i}>
          <ellipse cx={p.x} cy={p.y + 46 * p.s + 6} rx={24 * p.s} ry={6 * p.s} fill="url(#lp-shadow)" />
          <g className="lp-art-float" style={{ animationDelay: `${p.d}s` }}>
            <Pin {...p} />
          </g>
        </g>
      ))}
    </svg>
  );
}
