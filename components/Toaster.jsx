"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { addToast, makeToast, removeToast } from "../lib/toasts.mjs";
import Icon from "./Icon";

const ToastContext = createContext(null);
const noop = () => {};

/** `const toast = useToast(); toast({ message, tone, action })`. Outside a ToastProvider it does nothing. */
export function useToast() {
  return useContext(ToastContext) ?? noop;
}

function ToastItem({ toast, onDismiss }) {
  const remaining = useRef(toast.durationMs);
  const started = useRef(0);
  const timer = useRef(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const returnFocus = useRef(null); // where keyboard focus was before it came into the toast

  // Closing a toast from its own button puts focus back where it was, so a keyboard user keeps their place.
  const close = () => {
    const back = returnFocus.current;
    onDismiss(toast.id);
    if (back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
  };

  const start = useCallback(() => {
    clearTimeout(timer.current);
    started.current = Date.now();
    timer.current = setTimeout(() => onDismiss(toast.id), remaining.current);
  }, [onDismiss, toast.id]);

  // Hovering or focusing a toast pauses its timer, so it can be read or its button reached in time.
  const pause = useCallback(() => {
    if (!timer.current) return; // already paused (focus moving between the toast's buttons)
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(1000, remaining.current - (Date.now() - started.current));
  }, []);
  const resume = useCallback(() => {
    if (!hovered.current && !focused.current) start();
  }, [start]);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  return (
    <div
      className={`toast toast-${toast.tone}`}
      onMouseEnter={() => {
        hovered.current = true;
        pause();
      }}
      onMouseLeave={() => {
        hovered.current = false;
        resume();
      }}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) returnFocus.current = e.relatedTarget;
        focused.current = true;
        pause();
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        focused.current = false;
        resume();
      }}
    >
      <p className="toast-message">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action.onClick();
            close();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={close}>
        <Icon name="cross" size={14} />
      </button>
    </div>
  );
}

/**
 * Small toasts at the bottom of the screen, clear of the sticky header and section nav. The two regions are always
 * in the page so screen readers announce what is added to them: errors in an assertive region, everything else in
 * a polite one. Each toast closes on its own (paused while hovered or focused) or with its Dismiss button.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => removeToast(list, id)), []);
  const show = useCallback((input) => {
    const toast = makeToast(input, nextId.current++);
    if (toast) setToasts((list) => addToast(list, toast));
    return toast?.id ?? null;
  }, []);

  const value = useMemo(() => show, [show]);
  const polite = toasts.filter((t) => t.tone !== "error");
  const urgent = toasts.filter((t) => t.tone === "error");

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toaster">
        <div role="status" aria-live="polite" className="toast-region">
          {polite.map((t) => (
            <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>
        <div role="alert" aria-live="assertive" className="toast-region">
          {urgent.map((t) => (
            <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}
