"use client";

// Big photo view for the Photo Hub (Kai, 10 Dec 2026: "arrow left or right
// when previewing big", and select from this view, e.g. for a carousel).
// Arrows (buttons, arrow keys, swipe on phones) move through the photos in
// the order they're shown; Esc or a tap on the background closes it.

import { useEffect, useRef, type ReactNode } from "react";

type Shown = { id: string; url: string; caption: string | null };

export function PhotoLightbox<P extends Shown>({
  photos,
  id,
  onMove,
  onClose,
  selected,
  onToggleSelect,
  selectedCount = 0,
  children,
}: {
  photos: P[];
  id: string;
  onMove: (id: string) => void;
  onClose: () => void;
  /** Give these to show the Select button. */
  selected?: boolean;
  onToggleSelect?: () => void;
  selectedCount?: number;
  /** Extra buttons under the photo (members' Share / Download). */
  children?: (p: P) => ReactNode;
}) {
  const i = Math.max(
    0,
    photos.findIndex((p) => p.id === id),
  );
  const p = photos[i];
  const prev = i > 0 ? photos[i - 1] : null;
  const next = i < photos.length - 1 ? photos[i + 1] : null;

  const latest = useRef({ prev, next, onMove, onClose, onToggleSelect });
  useEffect(() => {
    latest.current = { prev, next, onMove, onClose, onToggleSelect };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const l = latest.current;
      if (e.key === "Escape") l.onClose();
      else if (e.key === "ArrowLeft" && l.prev) l.onMove(l.prev.id);
      else if (e.key === "ArrowRight" && l.next) l.onMove(l.next.id);
      else if (
        (e.key === "s" || e.key === "S" || e.key === " ") &&
        l.onToggleSelect
      ) {
        if (e.metaKey || e.ctrlKey) return;
        l.onToggleSelect();
      } else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  // Load the neighbours ahead so arrowing feels instant.
  useEffect(() => {
    for (const n of [prev, next]) if (n) new Image().src = n.url;
  }, [prev, next]);

  const swipe = useRef<{ x: number; y: number } | null>(null);
  if (!p) return null;

  const arrow =
    "absolute top-1/2 z-10 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white hover:bg-black/70 sm:h-14 sm:w-14";
  return (
    <div
      role="dialog"
      aria-label="Photo"
      onClick={onClose}
      onTouchStart={(e) => {
        if (e.touches.length === 1)
          swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        if (dx < 0 && next) onMove(next.id);
        if (dx > 0 && prev) onMove(prev.id);
      }}
      className="fixed inset-0 z-50 flex cursor-zoom-out flex-col items-center justify-center gap-3 bg-black/85 p-4"
    >
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 p-3 text-sm text-white/80"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="cursor-default">
          {i + 1} of {photos.length}
          {selectedCount > 0 && (
            <span className="text-pink"> · {selectedCount} selected</span>
          )}
        </span>
        <div className="flex items-center gap-2">
          {onToggleSelect && (
            <button
              type="button"
              onClick={onToggleSelect}
              title="Or press Space or S"
              aria-pressed={!!selected}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold ${selected ? "bg-pink text-navy" : "bg-white/15 text-white hover:bg-white/25"}`}
            >
              <span
                aria-hidden
                className={`grid h-4 w-4 place-items-center rounded-full border-2 ${selected ? "border-navy" : "border-white/80"}`}
              >
                {selected && (
                  <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
                    <path
                      d="M2 6.5 5 9l5-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </svg>
                )}
              </span>
              {selected ? "Selected" : "Select"}
              {selectedCount > 0 && (
                <span
                  aria-label={`${selectedCount} selected in all`}
                  className={`ml-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold ${selected ? "bg-navy text-white" : "bg-pink text-navy"}`}
                >
                  {selectedCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-white hover:bg-white/15"
          >
            ×
          </button>
        </div>
      </div>
      {prev && (
        <button
          type="button"
          aria-label="Previous photo"
          onClick={(e) => {
            e.stopPropagation();
            onMove(prev.id);
          }}
          className={`${arrow} left-2 sm:left-4`}
        >
          <Chevron left />
        </button>
      )}
      {next && (
        <button
          type="button"
          aria-label="Next photo"
          onClick={(e) => {
            e.stopPropagation();
            onMove(next.id);
          }}
          className={`${arrow} right-2 sm:right-4`}
        >
          <Chevron />
        </button>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
      <img
        key={p.id}
        src={p.url}
        alt={p.caption ?? ""}
        onClick={(e) => {
          if (onToggleSelect) e.stopPropagation();
        }}
        className={`max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl ${selected ? "ring-4 ring-pink" : ""} ${onToggleSelect ? "cursor-default" : ""}`}
      />
      {p.caption && (
        <p className="text-center text-sm text-white/80">{p.caption}</p>
      )}
      {children?.(p)}
      {selectedCount > 0 && onToggleSelect && (
        <p className="text-center text-xs text-white/60">
          Close to make a carousel or change the selected photos together.
        </p>
      )}
    </div>
  );
}

function Chevron({ left }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path
        d={left ? "M15 5 8 12l7 7" : "M9 5l7 7-7 7"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
