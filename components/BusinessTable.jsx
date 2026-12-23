"use client";

import { mapRankBadge } from "../lib/rank-badge.mjs";
import { formatDayTime, formatFullDate } from "../lib/format-date.mjs";
import RankNumber from "./RankNumber";
import Icon from "./Icon";

/** Change since the previous check: a thin arrow and the number of places, or words when there is no count. */
function Trend({ trend, change }) {
  if (trend === "up" || trend === "down") {
    const up = trend === "up";
    if (change == null) {
      // No position count: the business moved into or out of the top 20.
      return (
        <span className={`trend trend-${trend}`} title={up ? "Back in the top 20 since the last check" : "Fell out of the top 20 since the last check"}>
          {up ? "New" : "Dropped out"}
        </span>
      );
    }
    return (
      <span className={`trend trend-${trend}`} title={`${up ? "Up" : "Down"} ${change} since the last check`}>
        <Icon name={up ? "arrow-up" : "arrow-down"} size={12} />
        <span className="sr-only">{up ? "Up" : "Down"} </span>
        {change}
      </span>
    );
  }
  const text = trend === "flat" ? "No change since the last check" : "Not enough history yet";
  return (
    <span className="trend trend-flat" title={text}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}

/**
 * @param {{ nextCheckAt?: number|null }} props  when the daily check runs next, for businesses never checked yet
 */
export default function BusinessTable({ businesses, selectedId, onSelect, nextCheckAt = null }) {
  if (businesses.length === 0) {
    return <p className="empty-state">No businesses tracked in this category yet. Add one below.</p>;
  }

  return (
    // On a phone the CSS turns each row into a small card; the explicit roles keep it a table for screen readers
    // when its display changes, and data-label gives each value its column name on the card.
    <table className="table business-table" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">
            Business
          </th>
          <th scope="col" role="columnheader" className="num">
            Rank
          </th>
          <th scope="col" role="columnheader" className="num">
            Change
          </th>
          <th scope="col" role="columnheader" className="num">
            Last checked
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {businesses.map((b) => {
          const selected = b.id === selectedId;
          return (
            <tr key={b.id} role="row" className={selected ? "selected" : ""} onClick={() => onSelect(b.id)}>
              <th scope="row" role="rowheader" className="business-name">
                {/* The button makes the row reachable by keyboard; a click anywhere on the row does the same. */}
                <button type="button" className="row-select" aria-pressed={selected} onClick={(e) => {
                    e.stopPropagation();
                    onSelect(b.id);
                  }}>
                  {b.name}
                </button>
              </th>
              <td role="cell" className="num" data-label="Rank">
                <RankNumber badge={mapRankBadge({ found: b.found, position: b.position })} />
              </td>
              <td role="cell" className="num" data-label="Change">
                <Trend trend={b.trend} change={b.trendChange} />
              </td>
              <td role="cell" className="num table-date" data-label="Last checked">
                {b.checkedAt ? (
                  <span title={formatFullDate(b.checkedAt)}>{formatDayTime(b.checkedAt)}</span>
                ) : (
                  <span className="muted">{nextCheckAt && !b.isDemo ? `Next check ${formatDayTime(nextCheckAt)}` : "Not yet"}</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
