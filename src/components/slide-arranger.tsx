"use client";

import { useEffect, useRef, useState } from "react";

// Arrange slides (Kai, 10 Dec 2026: "a better drag to re-order function on
// carousels, want to be able to see more of the images at a time"): a full
// screen grid of the chosen slides, small enough to see them all, with a copy
// of the photo following the finger or mouse, the others shuffling out of the
// way live, and the grid scrolling by itself near the top or bottom edge.

export type ArrangeItem = { id: string; src: string };

const SIZES = [
  { label: "Small", grid: "grid-cols-5 sm:grid-cols-8 lg:grid-cols-10" },
  { label: "Medium", grid: "grid-cols-4 sm:grid-cols-6 lg:grid-cols-8" },
  { label: "Large", grid: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" },
];

export function SlideArranger({
  items,
  onMove,
  onClose,
  aspect = 4 / 5,
}: {
  items: ArrangeItem[];
  onMove: (from: number, to: number) => void;
  onClose: () => void;
  aspect?: number;
}) {
  const [size, setSize] = useState(1);
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOverState] = useState<number | null>(null);
  const [ghost, setGhost] = useState<{
    x: number;
    y: number;
    w: number;
  } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const last = useRef<number | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const overRef = useRef<number | null>(null);
  const setOver = (i: number | null) => {
    overRef.current = i;
    setOverState(i);
  };

  const dragging = ghost !== null && from !== null;
  const shown =
    dragging && over !== null && over !== from
      ? (() => {
          const n = [...items];
          const [x] = n.splice(from, 1);
          n.splice(over, 0, x);
          return n;
        })()
      : items;
  const dragId = from !== null ? items[from]?.id : null;

  const indexAt = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const i = (el as HTMLElement).dataset?.arrange;
      if (i !== undefined) return Number(i);
    }
    return null;
  };
  const retarget = (x: number, y: number) => {
    const at = indexAt(x, y);
    if (at === null || at === overRef.current) return;
    if (at === last.current) return; // the tile that just moved away
    last.current = overRef.current;
    setOver(at);
  };

  // Scroll while dragging near the top or bottom of the grid.
  useEffect(() => {
    if (!dragging) return;
    let raf = 0;
    const step = () => {
      const el = box.current;
      const p = pointer.current;
      if (el && p) {
        const r = el.getBoundingClientRect();
        const edge = 70;
        let dy = 0;
        if (p.y < r.top + edge) dy = -Math.ceil((r.top + edge - p.y) / 6);
        else if (p.y > r.bottom - edge)
          dy = Math.ceil((p.y - (r.bottom - edge)) / 6);
        if (dy) {
          el.scrollTop += dy;
          retarget(p.x, p.y);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // retarget only reads refs and setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", key, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const end = () => {
    setFrom(null);
    setOver(null);
    setGhost(null);
    start.current = null;
    last.current = null;
    pointer.current = null;
  };
  const ghostSrc = dragId ? items.find((p) => p.id === dragId)?.src : null;

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-navy/95 text-white"
      role="dialog"
      aria-label="Arrange slides"
    >
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <div className="mr-auto">
          <p className="font-semibold">Arrange slides</p>
          <p className="text-xs text-white/60">
            Drag a photo to where you want it. {items.length} slides.
          </p>
        </div>
        <div className="flex overflow-hidden rounded-full bg-white/10 text-xs">
          {SIZES.map((s, i) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setSize(i)}
              className={`px-3 py-1.5 ${
                i === size
                  ? "bg-white font-semibold text-navy"
                  : "text-white/80"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-pink px-4 py-1.5 text-sm font-semibold text-navy"
        >
          Done
        </button>
      </div>
      <div ref={box} className="flex-1 overflow-y-auto px-4 pb-6">
        <div className={`grid gap-2 ${SIZES[size].grid}`}>
          {shown.map((p, i) => (
            <div
              key={p.id}
              data-arrange={i}
              role="button"
              aria-label={`Slide ${i + 1}: drag to move`}
              onPointerDown={(e) => {
                e.preventDefault();
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                start.current = { x: e.clientX, y: e.clientY, moved: false };
                setFrom(i);
                setOver(i);
              }}
              onPointerMove={(e) => {
                const st = start.current;
                if (!st || from === null) return;
                pointer.current = { x: e.clientX, y: e.clientY };
                if (
                  !st.moved &&
                  Math.hypot(e.clientX - st.x, e.clientY - st.y) > 5
                ) {
                  st.moved = true;
                }
                if (!st.moved) return;
                const w = (e.currentTarget as HTMLElement).offsetWidth;
                setGhost({ x: e.clientX, y: e.clientY, w });
                retarget(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                if (
                  start.current?.moved &&
                  from !== null &&
                  over !== null &&
                  over !== from
                )
                  onMove(from, over);
                end();
              }}
              onPointerCancel={end}
              style={{ touchAction: "none", aspectRatio: aspect }}
              className={`relative cursor-grab select-none overflow-hidden rounded-lg transition-transform duration-150 active:cursor-grabbing ${
                dragging && p.id === dragId
                  ? "scale-90 opacity-30 outline-2 outline-dashed outline-pink"
                  : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
              <img
                src={p.src}
                alt=""
                draggable={false}
                className="pointer-events-none h-full w-full object-cover"
              />
              <span className="pointer-events-none absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-pink px-1 text-[11px] font-bold text-navy">
                {i + 1}
              </span>
            </div>
          ))}
        </div>
      </div>
      {ghost && ghostSrc && (
        <div
          className="pointer-events-none fixed z-[81] -translate-x-1/2 -translate-y-1/2 rotate-3 overflow-hidden rounded-lg shadow-2xl ring-2 ring-pink"
          style={{
            left: ghost.x,
            top: ghost.y,
            width: ghost.w * 1.1,
            aspectRatio: aspect,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
          <img src={ghostSrc} alt="" className="h-full w-full object-cover" />
        </div>
      )}
    </div>
  );
}
