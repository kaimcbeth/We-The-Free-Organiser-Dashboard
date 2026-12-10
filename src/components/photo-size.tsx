"use client";

// Photo Hub thumbnail size (Kai, 10 Dec 2026: "a way to make the thumbnails
// bigger in the photo hub as I scroll"): a small − / + pill that floats at the
// bottom of the screen while the grid is in view, plus pinch on phones.
// Remembered per device.

import { useEffect, useRef, useState } from "react";

export const PHOTO_SIZES = [
  { label: "Small", grid: "grid-cols-4 sm:grid-cols-6" },
  { label: "Medium", grid: "grid-cols-3 sm:grid-cols-4" },
  { label: "Large", grid: "grid-cols-2 sm:grid-cols-3" },
  { label: "Largest", grid: "grid-cols-1 sm:grid-cols-2" },
];
const KEY = "wtf-photohub-size";
const DEFAULT = 1;

/** Big enough that the small thumbnail would look soft. */
export const wantsFullPhoto = (size: number) => size >= 2;

export function usePhotoSize(): [number, (n: number) => void] {
  const [size, setSize] = useState(() => {
    if (typeof window === "undefined") return DEFAULT;
    const n = Number(localStorage.getItem(KEY));
    return Number.isInteger(n) && localStorage.getItem(KEY) !== null
      ? Math.min(PHOTO_SIZES.length - 1, Math.max(0, n))
      : DEFAULT;
  });
  const save = (n: number) => {
    const v = Math.min(PHOTO_SIZES.length - 1, Math.max(0, n));
    setSize(v);
    try {
      localStorage.setItem(KEY, String(v));
    } catch {}
  };
  return [size, save];
}

/** Two-finger pinch on the grid: spread = bigger, squeeze = smaller. */
export function usePinchSize(
  el: HTMLElement | null,
  size: number,
  setSize: (n: number) => void,
) {
  const latest = useRef({ size, setSize });
  useEffect(() => {
    latest.current = { size, setSize };
  });
  useEffect(() => {
    if (!el) return;
    let start = 0;
    const dist = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) start = dist(e.touches);
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !start) return;
      e.preventDefault(); // no page zoom while resizing the grid
      const r = dist(e.touches) / start;
      const { size, setSize } = latest.current;
      if (r > 1.3 && size < PHOTO_SIZES.length - 1) {
        setSize(size + 1);
        start = dist(e.touches);
      } else if (r < 0.77 && size > 0) {
        setSize(size - 1);
        start = dist(e.touches);
      }
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) start = 0;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [el]);
}

/** Floating − / + pill, shown only while `target` is on screen. */
export function PhotoSizeDock({
  target,
  size,
  setSize,
}: {
  target: HTMLElement | null;
  size: number;
  setSize: (n: number) => void;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = target;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShown(e.isIntersecting), {
      rootMargin: "-80px 0px -120px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [target]);
  if (!shown) return null;
  const btn =
    "grid h-9 w-9 place-items-center rounded-full text-lg leading-none hover:bg-white/15 disabled:opacity-30";
  return (
    <div
      role="group"
      aria-label="Photo size"
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-navy/90 px-1.5 py-1 text-white shadow-lg backdrop-blur"
    >
      <button
        type="button"
        aria-label="Smaller photos"
        disabled={size === 0}
        onClick={() => setSize(size - 1)}
        className={btn}
      >
        −
      </button>
      <span className="w-16 text-center text-xs font-medium">
        {PHOTO_SIZES[size].label}
      </span>
      <button
        type="button"
        aria-label="Bigger photos"
        disabled={size === PHOTO_SIZES.length - 1}
        onClick={() => setSize(size + 1)}
        className={btn}
      >
        +
      </button>
    </div>
  );
}
