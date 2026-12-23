"use client";

import { buildShareText, pickTopCompetitor, whatsAppUrl } from "../lib/share-text.mjs";
import { useToast } from "./Toaster";

/**
 * "Share on WhatsApp" for the selected business. A plain wa.me link with the summary
 * in the URL (see lib/share-text.mjs), so there is no backend: the owner chooses the
 * chat and taps Send inside WhatsApp.
 */
export default function WhatsAppShare({ business, competitors, insight }) {
  const toast = useToast();
  const text = buildShareText({
    businessName: business.name,
    queryText: business.queryText,
    found: business.found,
    position: business.position,
    trend: business.trend,
    trendChange: business.trendChange,
    topCompetitor: pickTopCompetitor(competitors?.competitors),
    insight,
    isDemo: business.isDemo,
  });

  return (
    <a
      className="btn"
      href={whatsAppUrl(text)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => toast({ message: "WhatsApp opened in a new tab with the summary. Pick a chat and tap Send.", tone: "success" })}
    >
      Share on WhatsApp
    </a>
  );
}
