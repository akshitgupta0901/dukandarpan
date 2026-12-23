"use client";

import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartPoints, describeCheck } from "../lib/history-top.mjs";
import { useEffect, useState } from "react";
import { useResolvedTheme } from "./useResolvedTheme";
import { formatDay, formatDayTime } from "../lib/format-date.mjs";

// Chart chrome in the site's palette: the business's own line in clay, the top-ranked rival as a faded
// dashed grey line (told apart by colour, dash and weight). Read at runtime rather than via CSS var() on SVG
// attributes, which doesn't resolve reliably across browsers/exports -- so this is the one place light vs dark
// is picked in JS instead of CSS.
const LIGHT = {
  surface: "#fffefb",
  gridline: "#e8e6dc",
  muted: "#77756f",
  textPrimary: "#141413",
  series1: "#c4623f", // clay, a shade deeper than --clay so the line holds up on paper
  rival: "#8a8982", // the faded dashed "top-ranked business" line
  highlight: "#141413", // ink ring marking the check an alert came from
};
const DARK = {
  surface: "#1e1d1b",
  gridline: "#2d2c29",
  muted: "#a3a199",
  textPrimary: "#faf9f5",
  series1: "#d97757",
  rival: "#8f8e86",
  highlight: "#faf9f5",
};

/** Whether the screen is phone-sized: the chart then uses smaller insets and fewer date labels. */
function useNarrow(maxWidth = 560) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [maxWidth]);
  return narrow;
}

function useThemeColors() {
  return useResolvedTheme() === "dark" ? DARK : LIGHT;
}

// Calendar day in the viewer's timezone, used to spot days with several checks.
function dayKey(iso) {
  return new Date(iso).toLocaleDateString();
}

// Date-only labels repeat when a day has several checks, so those days get the time too.
function makeTickFormatter(points) {
  const counts = new Map();
  for (const p of points) counts.set(dayKey(p.checkedAt), (counts.get(dayKey(p.checkedAt)) ?? 0) + 1);
  return (iso) => (counts.get(dayKey(iso)) > 1 ? formatDayTime(iso) : formatDay(iso));
}

// One sentence per check, e.g. "7 Oct: Rank #4. Mocha Meadow Cafe was #1." (see lib/history-top.mjs).
// The datum is looked up by its x value rather than read from `payload`, because Recharts leaves a
// null series out of `payload`, and a "Not in top 20" check must still get a tooltip.
function CustomTooltip({ active, label, colors, formatLabel, points }) {
  if (!active) return null;
  const point = points.find((p) => p.checkedAt === label);
  if (!point) return null;
  return (
    <div
      style={{
        background: colors.surface,
        border: `1px solid ${colors.gridline}`,
        borderRadius: 6,
        padding: "8px 10px",
        fontSize: 12,
        maxWidth: 240,
        lineHeight: 1.4,
        color: colors.textPrimary,
      }}
    >
      {describeCheck({
        label: formatLabel(label),
        position: point.position,
        topName: point.topName,
        topPosition: point.topPosition,
        ownIsFirst: point.ownIsFirst,
      })}
    </div>
  );
}

export default function RankChart({ history, businessName, highlightAt = null, isDemo = false, nextCheckAt = null }) {
  const colors = useThemeColors();
  const narrow = useNarrow();

  const points = chartPoints(history);
  const formatTick = makeTickFormatter(points);
  const observedPositions = points.map((p) => p.position).filter((p) => p != null);
  const hasRival = points.some((p) => p.topPosition != null);
  const highlighted = highlightAt ? points.find((p) => p.checkedAt === highlightAt) : null;
  // The scale must fit both lines, but an all-"not found" history is still reported as such below.
  const allPositions = [...observedPositions, ...points.map((p) => p.topPosition).filter((p) => p != null)];
  const maxPosition = allPositions.length ? Math.max(...allPositions) : 20;
  const domainMax = Math.max(maxPosition, 5);

  if (points.length === 0) {
    return (
      <p className="empty-state">
        Waiting for the first check of {businessName}.
        {nextCheckAt && !isDemo ? ` The daily check runs next on ${formatDayTime(nextCheckAt)}.` : ""}
      </p>
    );
  }

  // Every check so far came back not_found (position: null everywhere) --
  // rendering the chart in this state would just be empty axes with no
  // line or dots, which reads as broken rather than as a real result.
  if (observedPositions.length === 0) {
    return (
      <div
        style={{
          width: "100%",
          height: 280,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <p className="empty-state" style={{ padding: 0, textAlign: "center", maxWidth: 320 }}>
          Not currently ranking for this query
          <br />
          {businessName} hasn't appeared in the local pack in {points.length === 1 ? "the last check" : `any of the last ${points.length} checks`}.
        </p>
      </div>
    );
  }

  return (
    <div className="rank-chart">
      <div style={{ width: "100%", height: 280 }}>
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 8, right: narrow ? 4 : 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.gridline} strokeDasharray="0" vertical={false} />
            <XAxis
              dataKey="checkedAt"
              tickFormatter={formatTick}
              // Recharts drops any tick label that doesn't fit inside the axis range, and the
              // first/last labels are centered on the plot edges. Insetting those points keeps
              // them (otherwise the first point silently loses its label).
              padding={narrow ? { left: 22, right: 22 } : { left: 44, right: 44 }}
              // With many checks Recharts thins the labels; always keep the first and last date.
              interval="preserveStartEnd"
              // Keep the labels apart: on a phone that means only a few dates.
              minTickGap={narrow ? 28 : 8}
              stroke={colors.muted}
              tick={{ fill: colors.muted, fontSize: 11 }}
              axisLine={{ stroke: colors.gridline }}
              tickLine={false}
            />
            <YAxis
              reversed
              allowDecimals={false}
              domain={[1, domainMax]}
              stroke={colors.muted}
              tick={{ fill: colors.muted, fontSize: 11 }}
              axisLine={{ stroke: colors.gridline }}
              tickLine={false}
              width={28}
            />
            <Tooltip
              content={<CustomTooltip colors={colors} formatLabel={formatTick} points={points} />}
              cursor={{ stroke: colors.gridline }}
            />
            {/* Drawn first so the business's own line sits on top. A gap (a check with no stored
                response) breaks the line; the small dots keep an isolated point visible. */}
            {hasRival && (
              <Line
                type="linear"
                dataKey="topPosition"
                name="Top-ranked business at that check"
                stroke={colors.rival}
                strokeOpacity={0.75}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={{ r: 2.5, fill: colors.rival, fillOpacity: 0.8, stroke: "none" }}
                activeDot={{ r: 4, fill: colors.rival, stroke: colors.surface, strokeWidth: 1 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
            <Line
              type="linear"
              dataKey="position"
              name="Your rank"
              stroke={colors.series1}
              strokeWidth={2}
              dot={{ r: 4, fill: colors.series1, stroke: colors.surface, strokeWidth: 2 }}
              activeDot={{ r: 5, fill: colors.series1, stroke: colors.surface, strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            {/* The check an alert came from. The vertical band always shows; the ring only when the
                business had a rank at that check (a "fell out" check has no point to ring). */}
            {highlighted && (
              <ReferenceLine x={highlighted.checkedAt} stroke={colors.highlight} strokeWidth={2} strokeOpacity={0.5} ifOverflow="visible" />
            )}
            {highlighted && highlighted.position != null && (
              <ReferenceDot x={highlighted.checkedAt} y={highlighted.position} r={9} fill="none" stroke={colors.highlight} strokeWidth={2.5} ifOverflow="visible" />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {highlighted ? `Highlighted the check on ${formatTick(highlighted.checkedAt)}.` : ""}
      </p>
      <ul className="chart-legend" aria-label="Chart legend">
        <li>
          <svg width="24" height="8" aria-hidden="true">
            <line x1="1" y1="4" x2="23" y2="4" stroke={colors.series1} strokeWidth="2" />
          </svg>
          Your rank
        </li>
        {hasRival && (
          <li>
            <svg width="24" height="8" aria-hidden="true">
              <line x1="1" y1="4" x2="23" y2="4" stroke={colors.rival} strokeOpacity="0.8" strokeWidth="1.5" strokeDasharray="5 4" />
            </svg>
            Top-ranked business at that check (can be a different business each time)
          </li>
        )}
      </ul>
    </div>
  );
}
