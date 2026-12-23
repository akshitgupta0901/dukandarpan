"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AlertIcon from "./AlertIcon";
import { ListSkeleton } from "./Skeleton";
import { useToast } from "./Toaster";
import { fetchJson } from "../lib/fetch-json.mjs";
import { formatFullDate } from "../lib/format-date.mjs";
import { FIRST_PAGE, MORE_PAGE, groupByDay, formatTime, feedResetKey } from "../lib/alerts-feed.mjs";

const TYPE_LABELS = { fell_out: "Fell out", overtaken: "Overtaken", rank_drop: "Rank drop" };

const FILTERS = [
  { value: "business", label: "This business" },
  { value: "category", label: "This category" },
  { value: "all", label: "All" },
];

/** The /api/alerts query for a filter, or null when the filter has nothing to filter by yet. */
function filterQuery(filter, business, category) {
  if (filter === "business") return business ? `businessId=${business.id}` : null;
  if (filter === "category") return category ? `category=${encodeURIComponent(category)}` : null;
  return "";
}

/**
 * The alerts that fired: the newest 5 for the chosen filter ("This category" by default), "See more" for 10 more
 * at a time, "Show less" back to 5. Filtering and paging happen on the server (lib/alerts-feed.mjs), so a quiet
 * shop's older alerts are reachable too. Rows sit under day headings and show only the time. Each alert is a
 * button: `onSelectAlert(alert)` jumps to that business and highlights the check on its rank chart.
 * `refreshKey` changes after a check, so the list reloads.
 */
export default function AlertsPanel({ business, category, onSelectAlert, refreshKey = 0 }) {
  const [filter, setFilter] = useState("category");
  const [alerts, setAlerts] = useState([]);
  const [cursors, setCursors] = useState([]); // the cursor after each page, so "Show less" can go back to page 1
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [announce, setAnnounce] = useState("");
  const listRef = useRef(null);
  const cardRef = useRef(null);
  const focusId = useRef(null);
  const focusSeeMore = useRef(false);
  const seeMoreRef = useRef(null);
  const request = useRef(0);
  const toast = useToast();

  const query = filterQuery(filter, business, category);
  const resetKey = feedResetKey(filter, business?.id, category);

  const loadFirst = useCallback(async () => {
    const mine = ++request.current;
    if (query === null) {
      setAlerts([]);
      setHasMore(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson(`/api/alerts?limit=${FIRST_PAGE}${query ? `&${query}` : ""}`, undefined, "Couldn't load the alerts");
      if (mine !== request.current) return;
      setAlerts(json.alerts);
      setCursors([json.nextCursor]);
      setHasMore(json.hasMore);
    } catch (err) {
      if (mine !== request.current) return;
      setError(err.message);
      toast({ message: `Couldn't load the alerts: ${err.message}`, tone: "error" });
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, [query, toast]);

  function reload() {
    setAnnounce("");
    loadFirst();
  }

  // A new filter, category or business (or a finished check) starts again from the newest 5, under every filter.
  useEffect(() => {
    setAnnounce("");
    loadFirst();
  }, [loadFirst, refreshKey, resetKey]);

  async function seeMore() {
    const cursor = cursors[cursors.length - 1];
    if (!cursor) return;
    const mine = request.current;
    setLoadingMore(true);
    try {
      const json = await fetchJson(`/api/alerts?limit=${MORE_PAGE}&before=${encodeURIComponent(cursor)}${query ? `&${query}` : ""}`, undefined, "Couldn't load more alerts");
      if (mine !== request.current) return;
      focusId.current = json.alerts[0]?.id ?? null;
      setAlerts((list) => [...list, ...json.alerts]);
      setCursors((list) => [...list, json.nextCursor]);
      setHasMore(json.hasMore);
      setAnnounce(`${json.alerts.length} more alert${json.alerts.length === 1 ? "" : "s"} shown.`);
    } catch (err) {
      toast({ message: err.message, tone: "error" });
    } finally {
      setLoadingMore(false);
    }
  }

  function showLess() {
    request.current += 1; // a See more still on its way no longer applies
    setLoadingMore(false);
    focusSeeMore.current = true; // the Show less button goes away; keep keyboard focus on See more
    setAlerts((list) => list.slice(0, FIRST_PAGE));
    setCursors((list) => list.slice(0, 1));
    setHasMore(true);
    setAnnounce(`Showing the newest ${FIRST_PAGE} alerts.`);
    // keep the list in view: after it shrinks, the card's top may be above the screen
    const card = cardRef.current;
    if (card && card.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  // After "See more", keyboard focus moves to the first new alert; after "Show less", to "See more".
  useEffect(() => {
    if (focusSeeMore.current) {
      focusSeeMore.current = false;
      seeMoreRef.current?.focus({ preventScroll: true });
      return;
    }
    if (focusId.current === null) return;
    listRef.current?.querySelector(`[data-alert-id="${focusId.current}"]`)?.focus();
    focusId.current = null;
  }, [alerts]);

  const groups = groupByDay(alerts);
  const emptyText =
    query === null
      ? filter === "business"
        ? "Pick a business in the Overview to see its alerts."
        : "Pick a category in the Overview to see its alerts."
      : "No alerts here yet. One appears when a check finds a drop of 3 or more places, a business falling out of the top 20, or a competitor overtaking it.";

  return (
    <div className="card alerts-card" ref={cardRef}>
      <div className="alerts-header">
        <h3 className="card-title">Recent alerts</h3>
        <div className="card-actions">
          <div className="segmented" role="group" aria-label="Which alerts">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className="segmented-option"
                aria-pressed={filter === f.value}
                onClick={() => {
                  if (f.value === filter) return;
                  setLoading(true); // no frame of the old list under the new filter
                  setFilter(f.value);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-subtle" onClick={reload} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <ListSkeleton rows={FIRST_PAGE} label="Loading the alerts" />
      ) : alerts.length === 0 ? (
        !error && <p className="empty-state">{emptyText}</p>
      ) : (
        <div ref={listRef}>
          {groups.map((g) => (
            <section key={g.key} className="alert-day" aria-label={g.label}>
              <h4 className="alert-day-title">{g.label}</h4>
              <ul className="alert-list">
                {g.alerts.map((a) => (
                  <li key={a.id} className="alert-item">
                    <button type="button" className="alert-link" data-alert-id={a.id} onClick={() => onSelectAlert?.(a)}>
                      <AlertIcon type={a.alertType} />
                      <span className="alert-badge">{TYPE_LABELS[a.alertType] ?? "Alert"}</span>
                      <span className="alert-body">
                        <span className="alert-headline">
                          <span className="business-name">{a.businessName}</span>
                          {/* An overtake message starts with the competitor's name ("X just outranked you"), so set it off. */}
                          {a.alertType === "overtaken" ? " — " : " "}
                          {a.message}
                        </span>
                        <span className="alert-meta">
                          <span title={formatFullDate(a.createdAt)}>{formatTime(a.createdAt)}</span>
                          {" · "}&ldquo;{a.queryText}&rdquo; ({a.category})
                          {a.isDemo && " · Sample alert, nothing was sent"}
                          {!a.isDemo && !a.telegramSent && (
                            <>
                              {" · "}
                              <span className="alert-delivery-fail">Telegram not sent</span>
                            </>
                          )}
                          {" · "}
                          <span className="alert-hint">View on chart</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {!loading && alerts.length > 0 && (hasMore || alerts.length > FIRST_PAGE) && (
        <div className="alerts-more">
          {hasMore && (
            <button type="button" className="btn btn-subtle" ref={seeMoreRef} onClick={seeMore} disabled={loadingMore} aria-busy={loadingMore}>
              See more
            </button>
          )}
          {alerts.length > FIRST_PAGE && (
            <button type="button" className="btn btn-subtle" onClick={showLess} disabled={loadingMore}>
              Show less
            </button>
          )}
        </div>
      )}
    </div>
  );
}
