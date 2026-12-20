import { ImageResponse } from "next/og";
import ShareCard from "../components/og/ShareCard";
import { SITE_NAME, SITE_TAGLINE, SHARE_SIZE } from "../lib/site-meta.mjs";

export const alt = `${SITE_NAME}: ${SITE_TAGLINE}`;
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(<ShareCard />, size);
}
