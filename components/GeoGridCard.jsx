"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchJson } from "../lib/fetch-json.mjs";
import { gridCredits } from "../lib/geo-grid.mjs";
import { formatScanWait } from "../lib/scan-wait.mjs";
import {
  heatmapCell,
  cellAriaLabel,
  listingsAtPoint,
  describeCell,
  formatRadius,
  formatCoords,
  RADIUS_CHOICES,
} from "../lib/geo-grid-view.mjs";
import DemoBadge from "./DemoBadge";

const LEGEND = [
  { tone: "gold", text: "#1" },
  { tone: "green", text: "#2 to #3" },
  { tone: "amber", text: "#4 to #10" },
  { tone: "neutral", text: "#11 to #20" },
  { tone: "crimson", text: "Not in top 20" },
  { tone: "muted", text: "Could not be checked" },
];

const clamp = (n, max) => Math.min(Math.max(n, 0), max);
const middle = (size) => ({ row: Math.floor((size - 1) / 2), col: Math.floor((size - 1) / 2) });

/**
 * "Local grid": the business's map rank from a grid of points around the tracked location, as a
 * heatmap you can click through. Loading it reads stored data only (no credits). Starting a new scan
 * is a separate, confirmed action that costs one search credit per point; the server enforces the
 * once-a-day limit and refuses demo data, this card only mirrors that so the button isn't a dead end.
 * The parent keys this component by business id, so everything resets when another business is picked.
 */
export default function GeoGridCard({ business }) {
  const [view, setView] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selected, setSelected] = useState(null); // { row, col }
  const [size, setSize] = useState(5);
  const [radiusM, setRadiusM] = useState(1500);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);
  const [notice, setNotice] = useState(null);
  const cellRefs = useRef(new Map());
  const focusAfterSelect = useRef(false);

  const load = useCallback(
    async ({ firstLoad = false } = {}) => {
      try {
        const json = await fetchJson(`/api/businesses/${business.id}/geo-scan`, undefined, "Couldn't load the local grid, try again");
        setView(json);
        setLoadError(null);
        if (firstLoad) {
          setSize(json.options.defaultSize);
          setRadiusM(json.options.defaultRadiusM);
        }
        // Start on the middle point of the scan, the one at the tracked location.
        setSelected(json.scan ? middle(json.scan.gridSize) : null);
      } catch (err) {
        setLoadError(err.message);
      }
    },
    [business.id]
  );

  useEffect(() => {
    load({ firstLoad: true });
  }, [load]);

  // After an arrow key, move keyboard focus to the newly selected cell.
  useEffect(() => {
    if (focusAfterSelect.current && selected) {
      cellRefs.current.get(`${selected.row}:${selected.col}`)?.focus();
      focusAfterSelect.current = false;
    }
  }, [selected]);

  async function runScan() {
    setRunning(true);
    setRunError(null);
    setNotice(null);
    try {
      const result = await fetchJson(
        `/api/businesses/${business.id}/geo-scan`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ size, radiusM, confirmCredits: gridCredits(size) }),
        },
        "Couldn't run the scan, try again"
      );
      const failed = result.failedPoints > 0 ? ` · ${result.failedPoints} point${result.failedPoints === 1 ? "" : "s"} could not be checked` : "";
      setNotice(`Scan finished · used ${result.searchCalls} search credit${result.searchCalls === 1 ? "" : "s"}${failed}`);
      await load();
    } catch (err) {
      setRunError(err.message);
    } finally {
      setConfirming(false);
      setRunning(false);
    }
  }

  function onCellKeyDown(event, point, gridSize) {
    const last = gridSize - 1;
    let { row, col } = point;
    if (event.key === "ArrowRight") col += 1;
    else if (event.key === "ArrowLeft") col -= 1;
    else if (event.key === "ArrowDown") row += 1;
    else if (event.key === "ArrowUp") row -= 1;
    else if (event.key === "Home") col = 0;
    else if (event.key === "End") col = last;
    else return;
    event.preventDefault();
    focusAfterSelect.current = true;
    setSelected({ row: clamp(row, last), col: clamp(col, last) });
  }

  const scan = view?.scan ?? null;
  const selectedPoint = scan && selected ? scan.points.find((p) => p.row === selected.row && p.col === selected.col) : null;
  const credits = gridCredits(size);

  let controlsNote = null;
  if (view && !view.isDemo && !view.canScan && !running) controlsNote = `Scanned recently. Next scan available in ${formatScanWait(view.cooldownRemainingMs)}.`;
  if (running) controlsNote = `Scanning ${size * size} points… this can take up to a minute.`;

  return (
    <div className="card" id="geo-grid-card">
      <h2 className="card-title">
        Local grid — {business.name}
        {(view?.isDemo || scan?.isDemo) && <DemoBadge />}
      </h2>
      <p className="card-subtitle">
        Your rank on Google Maps from different points around {view?.queryText ? `"${view.queryText}"` : "the tracked location"}. Rank
        changes block by block, so a shop can be #2 at its own door and nowhere to be seen a kilometre away.
      </p>

      {loadError && <div className="error-banner">{loadError}</div>}
      {!view && !loadError && <p className="loading">Loading…</p>}

      {view && !scan && (
        <p className="empty-state">
          {view.isDemo ? "No sample scan has been stored for this demo yet." : "No scan yet. Run one below to see how your rank changes around the area."}
        </p>
      )}

      {scan && (
        <div className="geo-layout">
          <div className="geo-map">
            <p className="geo-caption">
              North is up · {scan.gridSize} × {scan.gridSize} points · {formatRadius(scan.radiusM)} each way from the centre
            </p>
            <div
              className="geo-grid"
              style={{ "--geo-size": scan.gridSize }}
              role="group"
              aria-label="Your rank at each point of the scanned area, north at the top. Use the arrow keys to move between points."
            >
              {scan.points.map((p) => {
                const cell = heatmapCell(p);
                const isSelected = selected?.row === p.row && selected?.col === p.col;
                return (
                  <button
                    key={`${p.row}:${p.col}`}
                    type="button"
                    ref={(el) => {
                      if (el) cellRefs.current.set(`${p.row}:${p.col}`, el);
                      else cellRefs.current.delete(`${p.row}:${p.col}`);
                    }}
                    className={`geo-cell geo-cell-${cell.tone}`}
                    style={{ "--d": Math.hypot(p.row - (scan.gridSize - 1) / 2, p.col - (scan.gridSize - 1) / 2).toFixed(2) }}
                    aria-pressed={isSelected}
                    aria-label={cellAriaLabel(p, scan.gridSize)}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setSelected({ row: p.row, col: p.col })}
                    onKeyDown={(e) => onCellKeyDown(e, p, scan.gridSize)}
                  >
                    {cell.text}
                  </button>
                );
              })}
            </div>
            <ul className="geo-legend" aria-label="Colour key">
              {LEGEND.map((item) => (
                <li key={item.tone} className="geo-legend-item">
                  <span className={`geo-swatch geo-cell-${item.tone}`} aria-hidden="true" />
                  {item.text}
                </li>
              ))}
            </ul>
          </div>

          <div className="geo-detail" aria-live="polite">
            {scan.summaryText && <p className="geo-summary">{scan.summaryText}</p>}
            <p className="note">
              {scan.isDemo ? "Sample scan, generated for the demo." : `Scanned ${new Date(scan.createdAt).toLocaleString()}.`}
            </p>
            {selectedPoint && (
              <>
                <h3 className="geo-detail-title">
                  Point {selectedPoint.row + 1}, {selectedPoint.col + 1}
                </h3>
                <p className="note">{formatCoords(selectedPoint.lat, selectedPoint.lng)}</p>
                <p className="geo-detail-text">{describeCell(selectedPoint)}</p>
                {listingsAtPoint(selectedPoint).length > 0 && (
                  <ul className="geo-listings">
                    {listingsAtPoint(selectedPoint).map((entry) => (
                      <li key={entry.position} className={entry.isYou ? "geo-listing-you" : undefined}>
                        <span className="geo-listing-pos">#{entry.position}</span>
                        <span className="geo-listing-main">
                          <span>
                            {entry.title}
                            {entry.isYou && <span className="geo-you"> (you)</span>}
                          </span>
                          {entry.reviews != null && (
                            <span className="competitor-meta">
                              {entry.rating != null ? `${entry.rating.toFixed(1)}★ · ` : ""}
                              {entry.reviews.toLocaleString()} reviews
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {view && view.isDemo && <p className="note geo-demo-note">Sample data. Live scans are turned off for this business.</p>}

      {view && !view.isDemo && (
        <div className="geo-controls">
          <div className="field">
            <label htmlFor="geo-size">Grid size</label>
            <select id="geo-size" value={size} onChange={(e) => setSize(Number(e.target.value))} disabled={running || confirming}>
              {view.options.sizes.map((s) => (
                <option key={s.size} value={s.size}>
                  {s.size} × {s.size} ({s.credits} credits)
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="geo-radius">Area covered</label>
            <select id="geo-radius" value={radiusM} onChange={(e) => setRadiusM(Number(e.target.value))} disabled={running || confirming}>
              {RADIUS_CHOICES.map((r) => (
                <option key={r} value={r}>
                  {formatRadius(r)} each way
                </option>
              ))}
            </select>
          </div>
          {!confirming ? (
            <button className="btn" type="button" onClick={() => setConfirming(true)} disabled={!view.canScan || running}>
              Run scan
            </button>
          ) : (
            <div className="geo-confirm" role="group" aria-label="Confirm the scan">
              <span>
                This uses {credits} search credits. Run it?
              </span>
              <button className="btn" type="button" onClick={runScan} disabled={running}>
                {running ? "Scanning…" : "Yes, run it"}
              </button>
              <button className="btn btn-subtle" type="button" onClick={() => setConfirming(false)} disabled={running}>
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
      {controlsNote && <p className="note geo-controls-note">{controlsNote}</p>}
      {notice && <p className="note geo-controls-note">{notice}</p>}
      {runError && (
        <p className="inline-error" role="alert">
          {runError}
        </p>
      )}
    </div>
  );
}
