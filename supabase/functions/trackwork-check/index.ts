// Trackwork check (daily, cron `trackwork-check`; Kai, 8 Dec 2026): for every
// event of a Sydney-area community in the next 14 days, looks for planned
// trackwork on the Sydney Trains, Intercity and Metro network (Kai: "whole
// sydney trains network basically for events in syd") while people would be
// travelling (3 h before the start to 3 h after the end), using Transport
// for NSW's Trip Planner service alerts (add_info; free key in the
// TFNSW_API_KEY secret). record_trackwork (0300) makes one "Trackwork
// warning shared" action per event, keeps its note up to date and clears it
// when the trackwork is gone. No AI.

import { createClient } from "npm:@supabase/supabase-js@2";

type Ev = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  team: { lat: number | null; lng: number | null; timezone: string | null; is_example: boolean; is_practice: boolean } | null;
};
type Period = { from: string; to: string; isOpenEnd?: boolean };
type Alert = {
  id: string;
  subtitle?: string;
  url?: string;
  timestamps?: { validity?: Period[] };
  affected?: { lines?: { name?: string; number?: string; id?: string }[] };
  properties?: { announcementType?: string; smsText?: string };
};
type Work = { id: string; headline: string; lines: string[]; periods: { from: number; to: number }[] };

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const AHEAD_DAYS = 14;
const SYDNEY = { lat: -33.87, lng: 151.21 };
const RADIUS_KM = 100; // Sydney, Parramatta, Manly…; reaches Central Coast, Wollongong, Blue Mountains
const NETWORK = /Sydney Trains|Intercity|Metro/i;
const NOT_SYDNEY = /Hunter Line/i; // Newcastle only, never reaches Sydney

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// "T1 North Shore & Western Line" from the alert's line list.
function lineName(l: { name?: string; number?: string }) {
  return (l.number || l.name || "").replace(/^(Sydney Trains|Intercity Trains|Sydney Metro) Network\s*/i, "").trim();
}

// DD-MM-YYYY in Sydney time.
function ddmmyyyy(ms: number) {
  const p = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "2-digit", month: "2-digit", year: "numeric" })
    .formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("day")}-${g("month")}-${g("year")}`;
}

async function fetchDay(key: string, ms: number): Promise<Alert[]> {
  const url =
    "https://api.transport.nsw.gov.au/v1/tp/add_info?outputFormat=rapidJSON&coordOutputFormat=EPSG:4326" +
    "&filterPublicationStatus=current&filterMOTType=1&filterMOTType=2" +
    `&filterDateValid=${ddmmyyyy(ms)}`;
  const res = await fetch(url, { headers: { Authorization: `apikey ${key}` } });
  if (!res.ok) throw new Error(`add_info ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.json();
  return (body?.infos?.current ?? []) as Alert[];
}

export function toWork(a: Alert): Work | null {
  if (a.properties?.announcementType !== "trackwork") return null;
  const lines = [
    ...new Set((a.affected?.lines ?? []).filter((l) => NETWORK.test(l.name ?? "") && !NOT_SYDNEY.test(l.name ?? "")).map(lineName).filter(Boolean)),
  ];
  if (!lines.length) return null;
  const periods = (a.timestamps?.validity ?? [])
    .filter((p) => !p.isOpenEnd) // standing "allow extra travel time" notices
    .map((p) => ({ from: Date.parse(p.from), to: Date.parse(p.to) }))
    .filter((p) => p.from < p.to);
  if (!periods.length) return null;
  const headline = (a.properties?.smsText || a.subtitle || "Planned trackwork").replace(/\s+/g, " ").trim();
  return { id: a.id, headline, lines, periods };
}

function dayLabel(ms: number, tz: string) {
  return new Intl.DateTimeFormat("en-AU", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(new Date(ms)).replace(",", "");
}

export function summarise(works: Work[], from: number, to: number, tz: string) {
  const parts = works.map((w) => {
    const hit = w.periods.filter((p) => p.from < to && p.to > from);
    const days = [...new Set(hit.map((p) => dayLabel(Math.max(p.from, from), tz)))];
    const lines = w.lines.filter((l) => !w.headline.includes(l.split(" ")[0]));
    const extra = [...lines, ...days].join(", ");
    return `${w.headline.replace(/[.\s]+$/, "")}${extra ? ` (${extra})` : ""}.`;
  });
  const shown = parts.slice(0, 5);
  return `Planned trackwork around this event: ${shown.join(" ")}${parts.length > 5 ? ` And ${parts.length - 5} more.` : ""}`;
}

Deno.serve(async () => {
  const key = Deno.env.get("TFNSW_API_KEY");
  if (!key) return Response.json({ error: "TFNSW_API_KEY is not set" }, { status: 200 });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = Date.now();

  const { data, error } = await supabase
    .from("events")
    .select("id, title, starts_at, ends_at, venue, team:teams(lat, lng, timezone, is_example, is_practice)")
    .gt("starts_at", new Date(now).toISOString())
    .lt("starts_at", new Date(now + AHEAD_DAYS * DAY).toISOString());
  if (error) return new Response(error.message, { status: 500 });

  const events = ((data ?? []) as unknown as Ev[]).filter(
    (e) =>
      e.team?.lat != null &&
      e.team.lng != null &&
      !e.team.is_example &&
      !e.team.is_practice &&
      km(SYDNEY, { lat: e.team.lat, lng: e.team.lng }) <= RADIUS_KM &&
      !/\b(online|zoom|virtual)\b/i.test(e.venue ?? ""),
  );
  if (!events.length) return Response.json({ events: 0 });

  // One request per day the events cover (alerts valid that day).
  const days = new Set<string>();
  const dayMs: number[] = [];
  for (const e of events) {
    const start = Date.parse(e.starts_at);
    for (const t of [start - 3 * HOUR, start, (e.ends_at ? Date.parse(e.ends_at) : start + 3 * HOUR) + 3 * HOUR]) {
      const d = ddmmyyyy(t);
      if (!days.has(d)) { days.add(d); dayMs.push(t); }
    }
  }
  const works = new Map<string, Work>();
  let failed = 0;
  for (const t of dayMs) {
    try {
      for (const a of await fetchDay(key, t)) {
        const w = toWork(a);
        if (w && !works.has(w.id)) works.set(w.id, w);
      }
    } catch (err) {
      failed++;
      console.error(String(err));
    }
    await new Promise((r) => setTimeout(r, 250)); // TfNSW allows 5 a second
  }
  if (failed === dayMs.length) return Response.json({ error: "Transport for NSW didn't answer", days: dayMs.length }, { status: 502 });

  const rows = events.flatMap((e) => {
    const start = Date.parse(e.starts_at);
    const from = start - 3 * HOUR;
    const to = (e.ends_at ? Date.parse(e.ends_at) : start + 3 * HOUR) + 3 * HOUR;
    const hits = [...works.values()].filter((w) => w.periods.some((p) => p.from < to && p.to > from));
    if (!hits.length) return [];
    return [{
      event_id: e.id,
      lines: [...new Set(hits.flatMap((w) => w.lines))].sort(),
      summary: summarise(hits, from, to, e.team?.timezone ?? "Australia/Sydney"),
    }];
  });

  // Only clear actions when every day was read, so an outage never looks
  // like cancelled trackwork.
  const checked = failed ? [] : events.map((e) => e.id);
  const { data: result, error: rpcError } = await supabase.rpc("record_trackwork", { p_checked: checked, p_rows: rows });
  if (rpcError) return new Response(rpcError.message, { status: 500 });
  return Response.json({ events: events.length, days: dayMs.length, failed, trackwork: works.size, withTrackwork: rows.length, ...result });
});
