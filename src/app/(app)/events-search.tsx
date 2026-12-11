"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { eventSearchText, searchEvents } from "@/components/event-picker";

// Search box on the Events tab (Kai, 11 Dec 2026: "Need a search feature on
// the events page"). Loads the community's events (or every picked
// community's) the first time the box is used, then matches title, place
// and the date written any way ("potluck", "october 2025", "18/10/2025").
type Found = {
  id: string;
  label: string;
  search: string;
  starts_at: string;
  place: string | null;
  team: string | null;
};

export function EventsSearch({
  teamIds,
  teamNames,
  tz,
}: {
  teamIds: string[];
  teamNames?: Record<string, string>; // shown when searching several
  tz: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [events, setEvents] = useState<Found[] | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const loading = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  function load() {
    if (events || loading.current) return;
    loading.current = true;
    createClient()
      .from("events")
      .select("id, title, starts_at, venue, address, team_id")
      .in("team_id", teamIds)
      .order("starts_at", { ascending: false })
      .limit(3000)
      .then(({ data, error: err }) => {
        loading.current = false;
        if (err) {
          setError("Couldn't load events to search.");
          return;
        }
        const now = new Date().toISOString();
        const rows = (data ?? []) as {
          id: string;
          title: string;
          starts_at: string;
          venue: string | null;
          address: string | null;
          team_id: string;
        }[];
        // Coming up soonest first, then past newest first.
        const soon = rows.filter((r) => r.starts_at >= now).reverse();
        const past = rows.filter((r) => r.starts_at < now);
        setEvents(
          [...soon, ...past].map((r) => {
            const team = teamNames?.[r.team_id] ?? null;
            const place = r.venue ?? r.address;
            return {
              id: r.id,
              label: r.title,
              search: [
                eventSearchText(r.title, r.starts_at),
                place ?? "",
                team ?? "",
              ]
                .join(" ")
                .toLowerCase(),
              starts_at: r.starts_at,
              place,
              team,
            };
          }),
        );
      });
  }

  const results = useMemo(
    () =>
      events && q.trim().length >= 2
        ? searchEvents(events, q).slice(0, 12)
        : [],
    [events, q],
  );

  // Close when clicking elsewhere.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setQ("");
    };
    if (!q) return;
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [q]);

  const thisYear = String(new Date().getFullYear());
  const dateOf = (iso: string) => {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const year = get("year");
    return `${get("weekday")} ${get("day")} ${get("month")}${year === thisYear ? "" : ` ${year}`}`;
  };
  const upcoming = (iso: string) => iso >= new Date().toISOString();

  return (
    <div ref={box} className="relative">
      <label className="relative block">
        <span className="sr-only">Search events</span>
        <svg
          viewBox="0 0 20 20"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={q}
          onFocus={load}
          onChange={(e) => {
            load();
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQ("");
            if (!results.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              router.push(`/events/${results[active].id}`);
            }
          }}
          placeholder="Search events by name, place or date"
          className="w-full rounded-xl border border-black/10 bg-white py-2 pl-9 pr-3 text-sm shadow-sm outline-none placeholder:text-stone-400 focus:border-navy/40 focus:ring-2 focus:ring-navy/10"
        />
      </label>
      {q.trim().length >= 2 && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-black/10">
          {error ? (
            <p className="px-4 py-3 text-sm text-red-700">{error}</p>
          ) : !events ? (
            <p className="px-4 py-3 text-sm text-stone-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-stone-500">
              No events match &ldquo;{q.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="divide-y divide-black/5">
              {results.map((r, i) => (
                <li key={r.id}>
                  <Link
                    href={`/events/${r.id}`}
                    onMouseEnter={() => setActive(i)}
                    className={`flex items-baseline gap-3 px-4 py-2.5 ${
                      i === active ? "bg-stone-50" : ""
                    }`}
                  >
                    <span
                      className={`w-24 shrink-0 text-xs font-medium ${
                        upcoming(r.starts_at) ? "text-navy" : "text-stone-500"
                      }`}
                    >
                      {dateOf(r.starts_at)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {r.label}
                      </span>
                      {(r.place || r.team) && (
                        <span className="block truncate text-xs text-stone-500">
                          {[r.team, r.place].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
