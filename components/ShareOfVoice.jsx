"use client";

import { describeShareOfVoice } from "../lib/share-of-voice.mjs";
import { mapRankBadge, organicRankBadge } from "../lib/rank-badge.mjs";
import { formatDay, formatFullDate } from "../lib/format-date.mjs";
import RankNumber from "./RankNumber";

/**
 * "Google Maps: #2 | Google Search: #12" for the selected business, plus a short visibility-gap
 * sentence when the map rank is good and the regular-results rank is poor or missing.
 * Organic ranks come from the newest check that ran the organic search (the daily cron
 * is maps-only), so the date is shown.
 */
export default function ShareOfVoice({ business, action = null }) {
  const sov = describeShareOfVoice({
    found: business.found,
    position: business.position,
    organicChecked: business.organicChecked,
    organicPosition: business.organicPosition,
  });

  return (
    <div className="card">
      <div className="alerts-header">
        <h3 className="card-title">
          Share of voice — {business.name}
        </h3>
        {action}
      </div>
      <div className="sov-row" aria-label={`Google Maps: ${sov.mapText}. Google Search: ${sov.organicText}.`}>
        <div className="sov-stat">
          <span className="sov-label">Google Maps</span>
          <RankNumber size="lg" badge={mapRankBadge({ found: business.found, position: business.position })} />
        </div>
        <div className="sov-divider" aria-hidden="true" />
        <div className="sov-stat">
          <span className="sov-label">Google Search</span>
          <RankNumber
            size="lg"
            badge={organicRankBadge({ checked: business.organicChecked, position: business.organicPosition })}
          />
        </div>
      </div>
      {business.organicChecked && (
        <p className="note sov-note">Google Search results as of <span title={formatFullDate(business.organicCheckedAt)}>{formatDay(business.organicCheckedAt)}</span>.</p>
      )}
      {!business.organicChecked && (
        <p className="note sov-note">
          {business.organicEnabled
            ? 'Run a check to see where you rank in Google Search results.'
            : "This search tracks Google Maps only. Add it again with a place name to track Google Search results too."}
        </p>
      )}
      {sov.gap && <p className="sov-gap">{sov.gap}</p>}
    </div>
  );
}
