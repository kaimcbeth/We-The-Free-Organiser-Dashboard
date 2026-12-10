"use client";

// Photo Hub thumbnail size (Kai, 10 Dec 2026: "a way to make the thumbnails
// bigger in the photo hub as I scroll"): a slider at the top right of the
// photo list, plus pinch on phones.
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

/** Size slider (Kai, 10 Dec 2026: "top right of photo list", "make it a
 * slider"): small square, range, big square. */
export function PhotoSizeSlider({
  size,
  setSize,
  className = "",
}: {
  size: number;
  setSize: (n: number) => void;
  className?: string;
}) {
  const sq = (n: number) => (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className="shrink-0 text-stone-400"
      width={n}
      height={n}
    >
      <rect
        x="1.5"
        y="1.5"
        width="13"
        height="13"
        rx="2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
  return (
    <label
      title={`Photo size: ${PHOTO_SIZES[size].label}`}
      className={`flex items-center gap-1.5 ${className}`}
    >
      {sq(11)}
      <input
        type="range"
        min={0}
        max={PHOTO_SIZES.length - 1}
        step={1}
        value={size}
        onChange={(e) => setSize(Number(e.target.value))}
        aria-label="Photo size"
        aria-valuetext={PHOTO_SIZES[size].label}
        className="w-24 accent-navy"
      />
      {sq(16)}
    </label>
  );
}
