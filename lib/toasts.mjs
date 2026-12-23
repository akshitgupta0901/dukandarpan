/**
 * The toast list behind components/Toaster.jsx (pure). A toast is a short message that confirms something just
 * happened ("Search added", "Check finished", "Copied") or reports an error. Errors stay longer, a toast with an
 * action (such as Undo) stays long enough to use it, and only the newest few are kept so they never pile up.
 */
export const TOAST_TONES = ["info", "success", "error"];
export const TOAST_DURATION_MS = { info: 5000, success: 5000, error: 8000 };
export const ACTION_MIN_MS = 10000;
export const MAX_TOASTS = 3;

/**
 * @param {{ message: string, tone?: string, durationMs?: number, action?: { label: string, onClick: Function } }} input
 * @returns {{ id: string, message: string, tone: string, durationMs: number, action: object|null } | null}
 *   null when there is no message to show.
 */
export function makeToast(input, id) {
  const message = String(input?.message ?? "").trim();
  if (!message) return null;
  const tone = TOAST_TONES.includes(input.tone) ? input.tone : "info";
  const action = input.action && String(input.action.label ?? "").trim() && typeof input.action.onClick === "function" ? input.action : null;
  let durationMs = Number.isFinite(input.durationMs) && input.durationMs > 0 ? input.durationMs : TOAST_DURATION_MS[tone];
  if (action) durationMs = Math.max(durationMs, ACTION_MIN_MS);
  return { id: String(id), message, tone, durationMs, action };
}

/** Adds a toast, dropping the oldest beyond `max`. The same message twice in a row replaces the earlier one. */
export function addToast(list, toast, max = MAX_TOASTS) {
  if (!toast) return list;
  const rest = list.filter((t) => !(t.message === toast.message && t.tone === toast.tone));
  return [...rest, toast].slice(-max);
}

export function removeToast(list, id) {
  return list.filter((t) => t.id !== String(id));
}
