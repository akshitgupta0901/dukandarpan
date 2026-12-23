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
    <table className="table">
      <thead>
        <tr>
          <th scope="col">Business</th>
          <th scope="col" className="num">
            Rank
          </th>
          <th scope="col" className="num">
            Change
          </th>
          <th scope="col" className="num">
            Last checked
          </th>
        </tr>
      </thead>
      <tbody>
        {businesses.map((b) => {
          const selected = b.id === selectedId;
          return (
            <tr key={b.id} className={selected ? "selected" : ""} onClick={() => onSelect(b.id)}>
              <th scope="row" className="business-name">
                {/* The button makes the row reachable by keyboard; a click anywhere on the row does the same. */}
                <button type="button" className="row-select" aria-pressed={selected} onClick={(e) => {
                    e.stopPropagation();
                    onSelect(b.id);
                  }}>
                  {b.name}
                </button>
              </th>
              <td className="num">
                <RankNumber badge={mapRankBadge({ found: b.found, position: b.position })} />
              </td>
              <td className="num">
                <Trend trend={b.trend} change={b.trendChange} />
              </td>
              <td className="num table-date">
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
