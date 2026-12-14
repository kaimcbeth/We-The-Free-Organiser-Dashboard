"use client";

import { useEffect, useRef, useState } from "react";

// Side scroller for the Photo Hub (Kai, 14 Dec 2026: "Give me a scroll thing
// on the side to easily go between months and years"). A rail down the right
// edge of the screen with the years marked on it: drag or tap anywhere on it
// to jump to that month; a bubble shows the month you're on. Each month's
// space on the rail follows how many photos it has, like a phone's gallery.

export type ScrollMonth = { label: string; count: number; id: string };

const YEAR = /(\d{4})$/;

export function MonthScroller({
  months,
  container,
}: {
  months: ScrollMonth[];
  container: HTMLElement | null;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [visible, setVisible] = useState(false);

  // Share of the rail for each month (a little extra each for its heading).
  const weights = months.map((m) => m.count + 4);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const starts: number[] = [];
  weights.reduce((acc, w) => {
    starts.push(acc / total);
    return acc + w;
  }, 0);

  // Which month is at the top of the screen, and is the grid on screen.
  useEffect(() => {
    if (!container) return;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = container.getBoundingClientRect();
        setVisible(box.top < window.innerHeight * 0.6 && box.bottom > 200);
        let at = 0;
        months.forEach((m, i) => {
          const el = document.getElementById(m.id);
          if (el && el.getBoundingClientRect().top <= 120) at = i;
        });
        setCurrent(at);
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [container, months]);

  if (months.length < 3) return null;

  function indexAt(clientY: number) {
    const box = rail.current?.getBoundingClientRect();
    if (!box) return 0;
    const f = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= f) i++;
    return i;
  }

  function jump(i: number) {
    const el = document.getElementById(months[i].id);
    if (!el) return;
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - 72,
    });
    setCurrent(i);
  }

  // Years: label each at its first month, skipping ones that would overlap.
  const years: { year: string; at: number; i: number }[] = [];
  months.forEach((m, i) => {
    const y = YEAR.exec(m.label)?.[1] ?? "Undated";
    if (years.length && years[years.length - 1].year === y) return;
    if (years.length && starts[i] - years[years.length - 1].at < 0.045) return;
    years.push({ year: y, at: starts[i], i });
  });

  const thumb = starts[current] ?? 0;
  const show = visible || dragging;

  return (
    <div
      className={`pointer-events-none fixed bottom-6 right-0 top-24 z-30 w-8 select-none transition-opacity duration-200 ${show ? "opacity-100" : "opacity-0"}`}
      aria-hidden={!show}
    >
      <div
        ref={rail}
        role="slider"
        aria-label="Jump to a month"
        aria-valuemin={0}
        aria-valuemax={months.length - 1}
        aria-valuenow={current}
        aria-valuetext={months[current]?.label}
        tabIndex={show ? 0 : -1}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          jump(indexAt(e.clientY));
        }}
        onPointerMove={(e) => {
          if (dragging) {
            const i = indexAt(e.clientY);
            if (i !== current) jump(i);
          }
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "PageDown") {
            e.preventDefault();
            jump(Math.min(months.length - 1, current + 1));
          } else if (e.key === "ArrowUp" || e.key === "PageUp") {
            e.preventDefault();
            jump(Math.max(0, current - 1));
          } else if (e.key === "Home") {
            e.preventDefault();
            jump(0);
          } else if (e.key === "End") {
            e.preventDefault();
            jump(months.length - 1);
          }
        }}
        className={`group relative h-full cursor-grab touch-none focus:outline-none active:cursor-grabbing ${show ? "pointer-events-auto" : ""}`}
      >
        <div className="absolute bottom-0 right-3 top-0 w-px bg-stone-300" />
        {years.map((y) => (
          <span
            key={y.year + y.i}
            className="pointer-events-none absolute right-5 -translate-y-1/2 whitespace-nowrap rounded bg-stone-50/90 px-1 text-[11px] font-semibold text-stone-500"
            style={{ top: `${y.at * 100}%` }}
          >
            {y.year}
          </span>
        ))}
        <div
          className="absolute right-1.5 h-8 w-3 -translate-y-1/2 rounded-full bg-navy shadow ring-2 ring-white transition-[top] duration-75 group-focus-visible:ring-cyan"
          style={{ top: `${thumb * 100}%` }}
        />
        {(dragging || show) && (
          <span
            className={`pointer-events-none absolute right-7 -translate-y-1/2 whitespace-nowrap rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white shadow-lg transition-opacity ${dragging ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
            style={{ top: `${thumb * 100}%` }}
          >
            {months[current]?.label}
          </span>
        )}
      </div>
    </div>
  );
}
