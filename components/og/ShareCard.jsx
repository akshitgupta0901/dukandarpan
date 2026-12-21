import { SITE_NAME, SITE_TAGLINE, SITE_LINE, PRODUCTION_URL, SHARE_COLORS as C } from "../../lib/site-meta.mjs";

/** The brand mark (components/landing/SiteHeader.jsx) with fixed colours, for generated images. */
export function BrandMarkSvg({ size, ink = C.ink }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none">
      <ellipse cx="12" cy="12" rx="6.6" ry="9.6" stroke={ink} strokeWidth="1.6" />
      <path d="M9.2 8.6c.9-1.5 2.4-2.3 3.9-2.3" stroke={C.clay} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** The 1200 x 630 link preview, drawn by next/og with its built-in font, so it needs no network. */
export default function ShareCard() {
  // "A mirror for" in ink, "your shop" in clay, as in the hero
  const accent = "your shop";
  const lead = SITE_TAGLINE.endsWith(accent) ? SITE_TAGLINE.slice(0, -accent.length).trim() : SITE_TAGLINE;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 84px", background: C.page, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <BrandMarkSvg size={64} />
        <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1 }}>{SITE_NAME}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 92, lineHeight: 1.04, letterSpacing: -3, display: "flex", flexWrap: "wrap" }}>
          <span>{lead}&nbsp;</span>
          {lead !== SITE_TAGLINE && <span style={{ color: C.clay }}>{accent}</span>}
        </div>
        <div style={{ marginTop: 28, fontSize: 36, color: C.muted }}>{SITE_LINE}</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: C.muted }}>
        <div style={{ width: 48, height: 4, background: C.clay, borderRadius: 2 }} />
        {new URL(PRODUCTION_URL).host}
      </div>
    </div>
  );
}
