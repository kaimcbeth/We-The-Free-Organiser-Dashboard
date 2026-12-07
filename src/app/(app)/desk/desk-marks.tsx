"use client";

import { useEffect, useRef, useState } from "react";
import { zonedToUtcIso } from "@/lib/time";

// Star and snooze for emails and chats on My Desk (Kai, 7 Dec 2026: "a star
// or priority option for emails and chats", "a reply in x days feature").
// Saved in desk_marks (0290), one row per email thread or chat.

export type Mark = { starred: boolean; snooze: string | null };
export type MarkControls = {
  mark: Mark;
  onStar: () => void;
  // An ISO time to bring it back, or null to bring it back now.
  onSnooze: (until: string | null) => void;
};

// Snoozed things come back at 8 am on the day, in the desk's time zone.
export function wakeAt(days: number, tz: string, now: number) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
    new Date(now + days * 864e5),
  );
  return zonedToUtcIso(day, "08:00", tz);
}
function wakeOn(date: string, tz: string) {
  return zonedToUtcIso(date, "08:00", tz);
}
// Days until next Monday (a full week when today is Monday).
function nextMonday(tz: string, now: number) {
  const wd = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
  }).format(new Date(now));
  const i = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd);
  return (8 - i) % 7 || 7;
}

export function wakeLabel(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function StarIcon({
  on,
  className = "",
}: {
  on: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`h-4 w-4 ${className}`}
      fill={on ? "#f5b400" : "none"}
      stroke={on ? "#d99a00" : "currentColor"}
      strokeWidth={1.5}
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M10 2.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z" />
    </svg>
  );
}

export function ClockIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`h-4 w-4 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      aria-hidden
    >
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 1.5" />
    </svg>
  );
}

export function StarButton({
  on,
  onClick,
  className = "",
}: {
  on: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={on ? "Unstar" : "Star (keeps it at the top)"}
      aria-label={on ? "Unstar" : "Star"}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-navy ${className}`}
    >
      <StarIcon on={on} />
    </button>
  );
}

// "Reply in x days": a clock button with quick choices.
export function SnoozeMenu({
  tz,
  now,
  snooze,
  onSnooze,
  label = false,
  align = "right",
  onOpenChange,
}: {
  tz: string;
  now: number;
  snooze: string | null;
  onSnooze: (until: string | null) => void;
  label?: boolean;
  align?: "left" | "right";
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const [date, setDate] = useState("");
  const box = useRef<HTMLDivElement>(null);
  function setOpen(v: boolean) {
    setOpenState(v);
    onOpenChange?.(v);
  }
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) {
        setOpenState(false);
        onOpenChange?.(false);
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenState(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open, onOpenChange]);

  const later = snooze && Date.parse(snooze) > now;
  const pick = (until: string | null) => {
    setOpen(false);
    onSnooze(until);
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
    new Date(now + 864e5),
  );
  const opt =
    "block w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-stone-100";

  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title="Reply later: hide it until a day you choose"
        aria-label="Reply later"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={
          label
            ? "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-navy"
            : "flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-navy"
        }
      >
        <ClockIcon />
        {label && (later ? `Back ${wakeLabel(snooze!, tz)}` : "Reply later")}
      </button>
      {open && (
        <div
          className={`absolute top-full z-[90] mt-1 w-52 rounded-xl bg-white p-1.5 text-navy shadow-xl ring-1 ring-black/10 ${align === "right" ? "right-0" : "left-0"}`}
        >
          <p className="px-3 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Bring it back
          </p>
          <button
            type="button"
            className={opt}
            onClick={() => pick(wakeAt(1, tz, now))}
          >
            Tomorrow
          </button>
          <button
            type="button"
            className={opt}
            onClick={() => pick(wakeAt(3, tz, now))}
          >
            In 3 days
          </button>
          <button
            type="button"
            className={opt}
            onClick={() => pick(wakeAt(nextMonday(tz, now), tz, now))}
          >
            Next week
          </button>
          <div className="flex items-center gap-1.5 px-3 py-1.5">
            <input
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-stone-300 px-1.5 py-0.5 text-xs"
            />
            <button
              type="button"
              disabled={!date}
              onClick={() => pick(wakeOn(date, tz))}
              className="rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              Set
            </button>
          </div>
          {later && (
            <button
              type="button"
              className={`${opt} text-stone-500`}
              onClick={() => pick(null)}
            >
              Bring it back now
            </button>
          )}
        </div>
      )}
    </div>
  );
}
