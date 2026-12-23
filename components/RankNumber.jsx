/**
 * A rank as the dashboard shows it (rules in lib/rank-badge.mjs): the number in the display face with a small
 * muted "#", top 3 in stronger ink with a thin clay underline, and "Not in top 20" / "Not checked yet" as quiet
 * muted text. The words or the number always carry the meaning; weight and the underline are extra.
 */
export default function RankNumber({ badge, size = "md" }) {
  if (badge.value == null) {
    return <span className={`rank rank-${size} rank-none`}>{badge.label}</span>;
  }
  return (
    <span className={`rank rank-${size}${badge.top3 ? " rank-top3" : ""}`}>
      <span className="rank-hash">#</span>
      {badge.value}
    </span>
  );
}
