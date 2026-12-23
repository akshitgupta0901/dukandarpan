"use client";

import { describeGrowth } from "../lib/review-growth.mjs";
import { reviewGap, describeReviewGap, formatSharePercent } from "../lib/review-gap.mjs";
import ViewRawButton from "./ViewRawButton";

const fmt = (n) => n.toLocaleString();

/**
 * Who ranks above the business. Each competitor shows its name and rating, its review count with a thin bar for
 * your reviews as a share of theirs, how far apart the two of you are ("you are behind by 513", or ahead), and its
 * one-week growth: aligned columns on a wide screen, stacked on a phone. If either review count is missing, the
 * gap is simply not shown.
 */
export default function CompetitorPanel({ data, business = null }) {
  if (!data) return <p className="empty-state">Select a business to see who's ranking above it.</p>;

  const { myPosition, competitors, note, myReviews = null } = data;

  return (
    <div>
      {note && <p className="note">{note}</p>}
      {competitors.length === 0 ? (
        <p className="empty-state">
          {data.checked === false
            ? "Waiting for the first check. The listings above this business show up after it."
            : myPosition === 1
              ? "Nothing ranks above this business right now: it is #1."
              : "No listings above this business are stored for this search yet."}
        </p>
      ) : (
        <>
          {/* Column names for the desktop layout; on a phone each value reads on its own, so they are hidden. */}
          <div className="competitor-head" aria-hidden="true">
            <span />
            <span>Competitor</span>
            <span>Reviews</span>
            <span>Gap</span>
            <span>This week</span>
          </div>
          <ul className="competitor-list">
            {competitors.map((c, i) => {
              const growth = describeGrowth({ reviewsGained: c.reviewsGained, ratingChange: c.ratingChange, days: c.growthDays });
              const gap = reviewGap(myReviews, c.reviews);
              const phrase = describeReviewGap(gap, fmt);
              const percent = formatSharePercent(gap, myReviews);
              // A sliver of bar for "some reviews, tiny share", so it never looks like zero.
              const barWidth = gap.share === null ? 0 : Math.max(gap.share * 100, myReviews > 0 ? 2 : 0);

              return (
                <li key={`${c.position}-${i}`} className="competitor-row">
                  <span className="competitor-position">#{c.position}</span>

                  <span className="competitor-who">
                    <span className="competitor-name">{c.title}</span>
                    {c.rating != null && <span className="competitor-meta">Rated {c.rating.toFixed(1)}</span>}
                  </span>

                  <span className="competitor-reviews">
                    {c.reviews != null && <span className="competitor-meta">{fmt(c.reviews)} reviews</span>}
                    {gap.share !== null && (
                      <>
                        <span
                          className="gap-bar"
                          role="img"
                          aria-label={
                            gap.state === "behind"
                              ? `Your ${fmt(myReviews)} reviews are ${percent} of their ${fmt(c.reviews)}`
                              : `Your ${fmt(myReviews)} reviews are at least as many as their ${fmt(c.reviews)}`
                          }
                        >
                          <span className={`gap-bar-fill gap-bar-fill-${gap.state}`} style={{ width: `${barWidth}%` }} />
                        </span>
                        <span className="competitor-meta">
                          You: {fmt(myReviews)}
                          {gap.state === "behind" && ` · ${percent} of theirs`}
                        </span>
                      </>
                    )}
                  </span>

                  <span className="competitor-gap">{phrase && <span className={`gap-text gap-text-${gap.state}`}>{phrase}</span>}</span>

                  <span className="competitor-week competitor-meta">{growth.length > 0 ? growth.join(" · ") : null}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {business && (
        <div className="panel-footer">
          <a className="btn btn-subtle" href={`/api/businesses/${business.id}/competitors.csv`} download>
            Download CSV
          </a>
          <ViewRawButton business={business} />
        </div>
      )}
    </div>
  );
}
