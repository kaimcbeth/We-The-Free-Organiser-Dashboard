"use client";

import { useSyncExternalStore } from "react";

// The meeting's time in the reader's own time zone (and in UTC).
const noop = () => () => {};
export function GstWhen({
  startsAt,
  endsAt,
}: {
  startsAt: string;
  endsAt: string | null;
}) {
  const local = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const s = new Date(startsAt);
  const e = endsAt ? new Date(endsAt) : null;
  const tz = local ? undefined : "UTC";
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(s);
  const t = (d: Date, zone?: string) =>
    new Intl.DateTimeFormat("en-AU", {
      timeZone: zone,
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  return (
    <p className="mt-1 text-sm text-stone-600">
      {day} · {t(s, tz)}
      {e ? ` – ${t(e, tz)}` : ""}
      {local ? " your time" : " UTC"}
      <span className="text-stone-400"> ({t(s, "UTC")} UTC)</span>
    </p>
  );
}
