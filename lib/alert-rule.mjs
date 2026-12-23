import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

const RANK_DROP_THRESHOLD = 3;

export function evaluateAlert({ previousFound, previousPosition, found, position }) {
  if (previousFound === null || previousFound === undefined) {
    return null; // first-ever check for this business -- nothing to compare against
  }

  if (previousFound === true && found === false) {
    return {
      type: "fell_out",
      // The rule is the top 20 map results (a "not found" check), so the words say that.
      message: `fell out of the top ${MAPS_RESULTS_LIMIT} (was #${previousPosition})`,
    };
  }

  if (previousFound === true && found === true) {
    const drop = position - previousPosition;
    if (drop >= RANK_DROP_THRESHOLD) {
      return {
        type: "rank_drop",
        message: `dropped from #${previousPosition} to #${position} (down ${drop})`,
      };
    }
  }

  // not_found -> not_found (still down, already alerted on the original
  // transition) and not_found -> found (recovery) both fall through here:
  // neither is a drop event.
  return null;
}


/** "X just outranked you (you are now #5, they are #4)" -- the message stored with an "overtaken" alert. */
export function formatOvertakeMessage({ competitorName, yourPosition, theirPosition }) {
  return `${competitorName} just outranked you (you are now #${yourPosition}, they are #${theirPosition})`;
}

// Telegram's legacy Markdown treats _ * ` [ as formatting; a stray one in a business or
// query name makes the whole message fail with "can't parse entities". Backslash-escape them.
export function escapeTelegramMarkdown(text) {
  return String(text).replace(/([_*`\[])/g, "\\$1");
}

// No emoji: the first line names the alert type in words, so it reads the same on any phone.
const TELEGRAM_LABEL = {
  fell_out: "Fell out", // the message itself says "fell out of the top 20 (was #N)"
  rank_drop: "Rank drop",
  overtaken: "Overtaken",
};

export function formatTelegramText({ businessName, queryText, category, type, message }) {
  const label = TELEGRAM_LABEL[type] ?? TELEGRAM_LABEL.rank_drop;
  const e = escapeTelegramMarkdown;
  return `${label}: *${e(businessName)}*\n${e(message)}\nQuery: "${e(queryText)}" (${e(category)})`;
}
