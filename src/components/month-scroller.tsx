"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// Side scroller for the Photo Hub (Kai, 14 Dec 2026: "Give me a scroll thing
// on the side to easily go between months and years", then "Want months and
// events on the sidebar as well"). A rail down the right edge of the screen
// with the years and months marked on it and a dot for each event: drag or
// tap anywhere on it to jump to that month or event; a bubble says where you
// are. Space on the rail follows how many photos there are, like a phone's
// gallery.

export type ScrollEvent = { label: string; count: number; id: string };
export type ScrollMonth = {
  label: string;
  count: number;
  id: string;
  events?: ScrollEvent[];
};

// One place you can jump to: a month's heading or one of its events.
type Stop = {
  month: number;
  label: string; // shown in the bubble
  id: string;
  at: number; // 0–1 down the rail
  event: boolean;
};

const YEAR = /(\d{4})$/;
const HEADING = 4; // rail space for a month heading, in photos

function stopsFor(months: ScrollMonth[]): Stop[] {
  const raw: (Omit<Stop, "at"> & { w: number })[] = [];
  months.forEach((m, i) => {
    const events = m.events ?? [];
    const inEvents = events.reduce((a, e) => a + e.count, 0);
    // The heading also covers any photos before the first event label.
    raw.push({
      month: i,
      label: m.label,
      id: m.id,
      event: false,
      w: HEADING + Math.max(0, m.count - inEvents),
    });
    for (const e of events)
      raw.push({
        month: i,
        label: e.label,
        id: e.id,
        event: true,
        w: e.count + 1,
      });
  });
  const total = raw.reduce((a, r) => a + r.w, 0) || 1;
  let acc = 0;
  return raw.map(({ w, ...r }) => {
    const stop = { ...r, at: acc / total };
    acc += w;
    return stop;
  });
}

export function MonthScroller({
  data,
  container,
}: {
  data: string; // JSON list of ScrollMonth (a string, so it only changes when the months do)
  container: HTMLElement | null;
}) {
  const months = useMemo(
    () => (data ? (JSON.parse(data) as ScrollMonth[]) : []),
    [data],
  );
  const rail = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [visible, setVisible] = useState(false);

  const stops = useMemo(() => stopsFor(months), [months]);

  // Which stop is at the top of the screen, and is the grid on screen.
  useEffect(() => {
    if (!container) return;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = container.getBoundingClientRect();
        setVisible(box.top < window.innerHeight * 0.6 && box.bottom > 200);
        let at = 0;
        stops.forEach((s, i) => {
          const el = document.getElementById(s.id);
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
  }, [container, stops]);

  if (months.length < 3) return null;

  function indexAt(clientY: number) {
    const box = rail.current?.getBoundingClientRect();
    if (!box) return 0;
    const f = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
    let i = 0;
    while (i + 1 < stops.length && stops[i + 1].at <= f) i++;
    return i;
  }

  function jump(i: number) {
    const s = stops[i];
    if (!s) return;
    // A folded month has no event rows on the page: use its heading.
    const el =
      document.getElementById(s.id) ??
      document.getElementById(months[s.month].id);
    if (!el) return;
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - 72,
    });
    setCurrent(i);
  }

  // Month steps for the keyboard (PageUp/PageDown).
  function monthStep(dir: 1 | -1) {
    const m = stops[current]?.month ?? 0;
    const target = Math.min(months.length - 1, Math.max(0, m + dir));
    const i = stops.findIndex((s) => !s.event && s.month === target);
    if (i >= 0) jump(i);
  }

  // Labels: years in bold, then month names where there's room.
  const labels: { text: string; at: number; year: boolean; key: string }[] = [];
  const room = (at: number) =>
    !labels.length || at - labels[labels.length - 1].at >= 0.035;
  let lastYear = "";
  stops.forEach((s, i) => {
    if (s.event) return;
    const y = YEAR.exec(s.label)?.[1] ?? "Undated";
    const isNewYear = y !== lastYear;
    lastYear = y;
    if (isNewYear) {
      // A year always wins over the month label just before it.
      if (labels.length && !labels[labels.length - 1].year && !room(s.at))
        labels.pop();
      if (room(s.at))
        labels.push({ text: y, at: s.at, year: true, key: `y${i}` });
      return;
    }
    if (room(s.at))
      labels.push({
        text: s.label.slice(0, 3),
        at: s.at,
        year: false,
        key: `m${i}`,
      });
  });

  const thumb = stops[current]?.at ?? 0;
  const show = visible || dragging;
  const tip = hover ?? current;
  const tipStop = stops[tip];
  const tipText = tipStop?.label ?? "";

  return (
    <div
      className={`pointer-events-none fixed bottom-6 right-0 top-24 z-30 w-12 select-none transition-opacity duration-200 ${show ? "opacity-100" : "opacity-0"}`}
      aria-hidden={!show}
    >
      <div
        ref={rail}
        role="slider"
        aria-label="Jump to a month or event"
        aria-valuemin={0}
        aria-valuemax={stops.length - 1}
        aria-valuenow={current}
        aria-valuetext={
          stops[current]
            ? stops[current].event
              ? `${months[stops[current].month].label}, ${stops[current].label}`
              : stops[current].label
            : undefined
        }
        tabIndex={show ? 0 : -1}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          jump(indexAt(e.clientY));
        }}
        onPointerMove={(e) => {
          const i = indexAt(e.clientY);
          if (e.pointerType === "mouse") setHover(i);
          if (dragging && i !== current) jump(i);
        }}
        onPointerLeave={() => setHover(null)}
        onPointerUp={() => {
          setDragging(false);
          setHover(null);
        }}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            jump(Math.min(stops.length - 1, current + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            jump(Math.max(0, current - 1));
          } else if (e.key === "PageDown") {
            e.preventDefault();
            monthStep(1);
          } else if (e.key === "PageUp") {
            e.preventDefault();
            monthStep(-1);
          } else if (e.key === "Home") {
            e.preventDefault();
            jump(0);
          } else if (e.key === "End") {
            e.preventDefault();
            jump(stops.length - 1);
          }
        }}
        className={`group relative h-full cursor-grab touch-none focus:outline-none active:cursor-grabbing ${show ? "pointer-events-auto" : ""}`}
      >
        <div className="absolute bottom-0 right-3 top-0 w-px bg-stone-300" />
        {stops.map((s, i) =>
          s.event ? (
            <span
              key={s.id}
              className={`pointer-events-none absolute right-[10px] h-[7px] w-[7px] -translate-y-1/2 rounded-full ${i === current ? "bg-pink" : "bg-stone-300"}`}
              style={{ top: `${s.at * 100}%` }}
            />
          ) : null,
        )}
        {labels.map((l) => (
          <span
            key={l.key}
            className={`pointer-events-none absolute right-5 -translate-y-1/2 whitespace-nowrap rounded bg-stone-50/90 px-1 ${l.year ? "text-[11px] font-semibold text-stone-500" : "text-[10px] text-stone-400"}`}
            style={{ top: `${l.at * 100}%` }}
          >
            {l.text}
          </span>
        ))}
        <div
          className="absolute right-1.5 h-8 w-3 -translate-y-1/2 rounded-full bg-navy shadow ring-2 ring-white transition-[top] duration-75 group-focus-visible:ring-cyan"
          style={{ top: `${thumb * 100}%` }}
        />
        {tipStop && (
          <span
            className={`pointer-events-none absolute right-12 max-w-[60vw] -translate-y-1/2 truncate whitespace-nowrap rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white shadow-lg transition-opacity ${dragging || hover !== null ? "opacity-100" : "opacity-0 group-focus-visible:opacity-100"}`}
            style={{ top: `${tipStop.at * 100}%` }}
          >
            {tipText}
          </span>
        )}
      </div>
    </div>
  );
}
