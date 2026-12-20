import { ImageResponse } from "next/og";
import { BrandMarkSvg } from "../components/og/ShareCard";
import { SHARE_COLORS } from "../lib/site-meta.mjs";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The brand mark on paper, for the iOS home screen (which rounds the corners itself). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SHARE_COLORS.page }}>
        <BrandMarkSvg size={140} />
      </div>
    ),
    size
  );
}
