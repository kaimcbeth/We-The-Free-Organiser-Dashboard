"use client";

import { useState } from "react";
import { GraphicMaker, type GraphicEvent } from "@/components/graphic-maker";
import { NO_DATE_EDITS } from "@/components/post-maker";

export type PublicEvent = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  address: string | null;
  moved_to?: string | null;
};

// Pick an upcoming event (or "Something else"), then make the graphic. Like
// Make a post in the Social Media Hub, minus anything that needs an account
// (Photo Hub photos, the community's @handle, Save to planner).
export function PublicGraphicMaker({
  events,
  tz,
  community,
}: {
  events: PublicEvent[];
  tz: string;
  community: string;
}) {
  const [picked, setPicked] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [general] = useState<GraphicEvent>(() => ({
    title: `We The Free ${community}`,
    startsAt: new Date(Date.now() + 864e5).toISOString(),
    endsAt: null,
    venue: null,
    address: null,
    typeName: null,
    community,
  }));
  const shown = showAll ? events : events.slice(0, 8);
  const e = events.find((x) => x.id === picked);
  const ev: GraphicEvent | null = e
    ? {
        title: e.title,
        startsAt: e.starts_at,
        endsAt: e.ends_at,
        venue: e.moved_to ?? e.venue,
        address: e.moved_to ? null : e.address,
        typeName: null,
        community,
      }
    : null;

  const day = (iso: string) =>
    new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  const row = (id: string, left: string, title: string) => (
    <li key={id}>
      <button
        type="button"
        onClick={() => setPicked(picked === id ? "" : id)}
        className={`flex w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left ring-1 ${picked === id ? "bg-navy text-white ring-navy" : "bg-white ring-black/5 hover:bg-stone-50"}`}
      >
        <span
          className={`w-24 shrink-0 text-xs ${picked === id ? "text-white/70" : "text-stone-500"}`}
        >
          {left}
        </span>
        <span
          className={`text-sm font-medium ${picked === id ? "text-white" : "text-navy"}`}
        >
          {title}
        </span>
      </button>
    </li>
  );

  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <h2 className="font-semibold">What&apos;s the graphic for?</h2>
      <p className="mt-0.5 text-sm text-stone-600">
        Pick an upcoming event, or make one about anything else.
      </p>
      <ul className="mt-3 space-y-1">
        {row("none", "No event", "Something else")}
      </ul>
      {events.length > 0 && (
        <>
          <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wide text-stone-500">
            Coming up
          </p>
          <ul className="space-y-1">
            {shown.map((x) => row(x.id, day(x.starts_at), x.title))}
          </ul>
          {events.length > shown.length && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-1.5 text-xs text-stone-500 hover:text-navy hover:underline"
            >
              Show all {events.length} ▾
            </button>
          )}
        </>
      )}
      {picked && (
        <div className="mt-4 rounded-xl bg-stone-50 p-3">
          <p className="text-sm font-medium text-navy">
            {ev ? ev.title : "A graphic about something else"}
          </p>
          <div className="mt-2">
            <GraphicMaker
              key={picked}
              event={ev ?? general}
              tz={tz}
              initialEdits={ev ? undefined : NO_DATE_EDITS}
              label="Make the graphic"
              className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-navy hover:bg-pink-strong"
            />
          </div>
        </div>
      )}
    </div>
  );
}
