"use client";

import { useEffect, useRef, useState } from "react";
import { SaveToPlanner } from "@/components/save-to-planner";
import { Sheet } from "@/components/sheet";
import { ChatMessageSheet } from "@/components/incident-form-sheet";
import { createClient } from "@/lib/supabase/client";
import { NEARBY_COOKIE, NEARBY_KM } from "@/lib/nearby";
import { eventEmoji, stripEmoji } from "@/lib/event-emoji";
import { grain, loadPosterFonts } from "@/components/graphic-poster";
import {
  DISPLAY,
  H,
  NAVY,
  PINK,
  W,
  YELLOW,
  bodyFont,
  communityLabel,
  fit,
  loadImage,
  logo,
  wrap,
} from "@/components/recap-maker";

// Seasonal calendar (Kai, 5 Nov 2026; action promo_season_calendar, 0183):
// one 4:5 graphic with the season's highlights. Kept short (MAX rows):
// special events first, then trainings, collabs and new one-off events;
// regular repeats (e.g. weekly co-working) become one "Every Wednesday" row.

export const MAX_ROWS = 8;
const URL_TEXT = "www.activism.wtf";
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SOUTH: Record<number, string> = {
  12: "Summer",
  3: "Autumn",
  6: "Winter",
  9: "Spring",
};
const NORTH: Record<number, string> = {
  12: "Winter",
  3: "Spring",
  6: "Summer",
  9: "Autumn",
};

export type SeasonEvent = {
  id: string;
  title: string;
  starts_at: string;
  venue: string | null;
  address: string | null;
  description: string | null;
  special_event_id: string | null;
  special?: { emoji: string | null } | null;
  time_unknown: boolean | null;
  event_type: { name: string } | null;
  // Month calendar: a nearby community's event (Kai, 30 Nov 2026), from the
  // Events tab's Nearby communities choice.
  community?: string | null;
  km?: number | null;
};

export type Tag = "Special" | "Training" | "Collab" | "New" | null;
export type Row = {
  key: string;
  title: string;
  first: string; // starts_at of the first date
  dates: number; // how many dates this season
  weekday: string | null; // "Wednesday" when every date is on the same day
  place: string | null;
  tag: Tag;
  also: string[]; // month calendar: later dates of the same event
  emoji: string; // the listing's own emoji, else the special event's, else a guess
  score: number;
  community: string | null; // nearby community's city (month calendar)
  km: number | null;
};

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/^wtf[:\s-]*/, "")
    .replace(/\d+(st|nd|rd|th)?/g, "")
    .replace(
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/g,
      "",
    )
    .replace(/[^a-z]+/g, " ")
    .trim();

const isTraining = (e: SeasonEvent) =>
  /workshop|training|masterclass|skill ?share|bootcamp/i.test(
    `${e.event_type?.name ?? ""} ${e.title}`,
  );
const isCollab = (e: SeasonEvent) =>
  /\b(collab|collaboration|partnered|partnering|in partnership|co-?hosted|joint)\b|\s[x×]\s/i.test(
    `${e.title} ${(e.description ?? "").slice(0, 400)}`,
  ) || /\bwith\s+[A-Z]/.test(e.title.replace(/^WTF[:\s-]*/i, ""));

const TAG_SCORE: Record<string, number> = {
  Special: 5,
  Training: 4,
  Collab: 3,
  New: 2,
};

const weekly = (list: SeasonEvent[]) => {
  if (list.length < 3) return false;
  const gaps = list
    .slice(1)
    .map((x, i) => Date.parse(x.starts_at) - Date.parse(list[i].starts_at));
  return gaps.filter((g) => g <= 8 * 864e5).length >= gaps.length * 0.7;
};

// Group the season's events into rows and rank them.
export function seasonRows(
  events: SeasonEvent[],
  pastTitles: Set<string>,
  tz: string,
  eachDate = false, // month calendar: one row per event, later dates as "Also on …"
): Row[] {
  const dayName = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
  });
  const groups = new Map<string, SeasonEvent[]>();
  for (const e of [...events].sort((a, b) =>
    a.starts_at.localeCompare(b.starts_at),
  )) {
    // Nearby communities' events stay in their own rows (Manly's Movie
    // Challenge isn't another date of Sydney's).
    const k = (norm(e.title) || e.id) + (e.community ? `@${e.community}` : "");
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const rows: Row[] = [];
  const lists: [string, SeasonEvent[]][] = [];
  for (const [key, list] of groups) lists.push([key, list]);
  for (const [key, list] of lists) {
    const e = list[0];
    const days = new Set(
      list.map((x) => dayName.format(new Date(x.starts_at))),
    );
    const tag: Tag = list.some((x) => x.special_event_id)
      ? "Special"
      : list.some(isTraining)
        ? "Training"
        : list.some(isCollab)
          ? "Collab"
          : !e.community &&
              (groups.get(key.split("#")[0])?.length ?? 0) === 1 &&
              !pastTitles.has(key.split("#")[0])
            ? "New"
            : null;
    rows.push({
      key,
      title: stripEmoji(e.title)
        .replace(/^WTF[:\s-]*/i, "")
        .trim(),
      first: e.starts_at,
      dates: list.length,
      // "Every Wednesday" only for weekly repeats (most gaps a week; a
      // holiday break is fine).
      // Season: "Every Wednesday" for weekly repeats. Month (Kai, 26 Nov
      // 2026): the first date with "Also on the 9th, 16th" instead of rows.
      weekday:
        !eachDate && weekly(list) && days.size === 1 ? [...days][0] : null,
      also: eachDate ? list.slice(1).map((x) => x.starts_at) : [],
      place: nearbyPlace(
        e.community ?? null,
        e.venue || (e.address ? e.address.split(",")[0] : null),
      ),
      tag,
      emoji: eventEmoji(
        e.title.replace(/^WTF[:\s-]*/i, "").trim(),
        e.event_type?.name,
        list.find((x) => x.special_event_id)?.special?.emoji,
      ),
      // Nearby events rank above plain one-offs and repeats (so they make
      // the 8) but below special events, trainings, collabs and new ones.
      score: tag ? TAG_SCORE[tag] : e.community ? 1.5 : list.length > 1 ? 0 : 1,
      community: e.community ?? null,
      km: e.km ?? null,
    });
  }
  return rows;
}

// "Manly · The Corso"; just "Parramatta Town Hall" when the venue already
// names the city.
function nearbyPlace(city: string | null, place: string | null) {
  if (!city) return place;
  if (place?.toLowerCase().includes(city.toLowerCase())) return place;
  return place ? `${city} · ${place}` : city;
}

// The Events tab's Nearby communities choice (cookie, per device).
function nearbyKm() {
  if (typeof document === "undefined") return 0;
  const m = document.cookie.match(
    new RegExp(`(?:^|; )${NEARBY_COOKIE}=(\\d+)`),
  );
  const v = Number(m?.[1] ?? 0);
  return (NEARBY_KM as readonly number[]).includes(v) ? v : 0;
}

// The rows ticked to start with: highest priority first, then soonest.
const ordinal = (n: number) =>
  n +
  (n % 100 >= 11 && n % 100 <= 13
    ? "th"
    : (["th", "st", "nd", "rd"][n % 10] ?? "th"));

// "Also on the 9th, 16th & 23rd" (up to 3 dates, then "+ N more").
export function alsoOn(dates: string[], tz: string) {
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    day: "numeric",
  });
  const ds = dates.map((x) => ordinal(Number(day.format(new Date(x)))));
  if (ds.length > 3)
    return `Also on the ${ds.slice(0, 2).join(", ")} + ${ds.length - 2} more`;
  if (ds.length === 1) return `Also on the ${ds[0]}`;
  return `Also on the ${ds.slice(0, -1).join(", ")} & ${ds[ds.length - 1]}`;
}

export function pickRows(rows: Row[], max = MAX_ROWS) {
  return new Set(
    [...rows]
      .sort((a, b) => b.score - a.score || a.first.localeCompare(b.first))
      .slice(0, max)
      .map((r) => r.key),
  );
}

export function seasonOf(
  start: { year: number; month: number },
  south: boolean,
) {
  const name = (south ? SOUTH : NORTH)[start.month] ?? "Season";
  const endMonth = ((start.month + 1) % 12) + 1;
  return {
    name,
    range: `${MONTHS[start.month - 1]} – ${MONTHS[endMonth - 1]}`,
  };
}

export function drawSeason(
  ctx: CanvasRenderingContext2D,
  d: {
    season: string;
    range: string;
    kicker?: string; // "WHAT'S ON THIS" (season) or "WHAT'S ON IN" (month)
    rows: Row[];
    more: number;
    community: string;
    tz: string;
    mark: HTMLImageElement | null;
  },
) {
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);
  grain(ctx, W, H);
  logo(ctx, d.mark);
  const x = 72;
  const width = W - 2 * x;
  const font = bodyFont();
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 32px ${font}`;
  ctx.letterSpacing = "6px";
  ctx.fillStyle = PINK;
  ctx.fillText(d.kicker ?? "WHAT'S ON THIS", x, 180);
  ctx.letterSpacing = "0px";
  const title = d.season.toUpperCase();
  const size = fit(
    ctx,
    title,
    (s) => `${s}px ${DISPLAY}`,
    width - 160,
    128,
    80,
  );
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, x - 4, 180 + size + 4);
  ctx.font = `600 32px ${font}`;
  ctx.letterSpacing = "3px";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(d.range.toUpperCase(), x, 180 + size + 58);
  ctx.letterSpacing = "0px";
  let y = 180 + size + 104;

  const rows = [...d.rows].sort((a, b) => a.first.localeCompare(b.first));
  if (!rows.length) {
    ctx.font = `500 40px ${font}`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (const l of wrap(
      ctx,
      `New events are on the way. Find them at ${URL_TEXT}`,
      width,
      3,
    )) {
      y += 56;
      ctx.fillText(l, x, y);
    }
  }
  const bottom = H - 180 - (d.more ? 44 : 0);
  const rowH = Math.min(
    130,
    Math.floor((bottom - y) / Math.max(1, rows.length)),
  );
  const big = Math.min(56, rowH - 50);
  const mon = new Intl.DateTimeFormat("en-AU", {
    timeZone: d.tz,
    month: "short",
  });
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: d.tz,
    day: "numeric",
  });
  const wd = new Intl.DateTimeFormat("en-AU", {
    timeZone: d.tz,
    weekday: "short",
  });
  // Weekday above the date (Kai, 26 Nov 2026): month calendars say "SAT";
  // season calendars span months, so "SAT · DEC".
  const oneMonth = d.kicker === "WHAT'S ON IN";
  for (const r of rows) {
    const at = new Date(r.first);
    // Special events look like every other row (Kai, 26 Nov 2026: "ditch
    // the special event highlights altogether"); they still get picked first.
    const special = r.tag === "Special";
    ctx.font = `800 22px ${font}`;
    ctx.letterSpacing = "3px";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(
      r.weekday
        ? "EVERY"
        : oneMonth
          ? wd.format(at).toUpperCase()
          : `${wd.format(at)} · ${mon.format(at)}`.toUpperCase(),
      x,
      y + 26,
    );
    ctx.letterSpacing = "0px";
    ctx.font = `${r.weekday ? Math.round(big * 0.85) : big}px ${DISPLAY}`;
    ctx.fillStyle = YELLOW;
    const dateText = r.weekday
      ? r.weekday.slice(0, 3).toUpperCase()
      : day.format(at);
    ctx.fillText(dateText, x, y + 26 + big);
    let tw = width - 150;
    // Tag pill on the right of the title line.
    // No NEW pill for now (Kai, 26 Nov 2026: "Remove the new tags").
    if (r.tag && !special && r.tag !== "New") {
      ctx.font = `800 20px ${font}`;
      ctx.letterSpacing = "2px";
      const label = r.tag.toUpperCase();
      const pw = ctx.measureText(label).width + 28;
      const px = W - x - pw;
      ctx.fillStyle =
        r.tag === "Training"
          ? "#5ce1e6"
          : r.tag === "Collab"
            ? YELLOW
            : "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.roundRect(px, y + 6, pw, 34, 17);
      ctx.fill();
      ctx.fillStyle = NAVY;
      ctx.fillText(label, px + 14, y + 30);
      ctx.letterSpacing = "0px";
      tw -= pw + 16;
    }
    // Every event leads with its emoji.
    const titleSize = rowH < 100 ? 32 : 38;
    let tx = x + 150;
    ctx.font = `${titleSize}px ${font}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(r.emoji, tx, y + 36);
    const ew = ctx.measureText(r.emoji).width + 14;
    tx += ew;
    tw -= ew;
    ctx.font = `700 ${titleSize}px ${font}`;
    // Long titles shrink a little to fit on one line before being cut.
    for (
      let fs = titleSize;
      fs > 26 && ctx.measureText(r.title).width > tw;
      fs -= 2
    )
      ctx.font = `700 ${fs - 2}px ${font}`;
    ctx.fillText(wrap(ctx, r.title, tw, 1)[0], tx, y + 36);
    ctx.font = `500 ${rowH < 100 ? 24 : 28}px ${font}`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    const sub = [
      r.weekday
        ? `${r.weekday}s`
        : r.dates > 1 && !r.also.length
          ? `${r.dates} dates`
          : null,
      r.place,
    ]
      .filter(Boolean)
      .join("  ·  ");
    const subY = y + (rowH < 100 ? 70 : 76);
    const alsoText = r.also.length ? alsoOn(r.also, d.tz) : "";
    if (alsoText) {
      // Place first in grey, then "Also on …" in yellow (Kai, 26 Nov 2026).
      // The place gives way if the line is too long, so the dates still fit.
      const sep = "  ·  ";
      let px = tx;
      if (sub) {
        const room = Math.max(120, tw - ctx.measureText(sep + alsoText).width);
        const p = wrap(ctx, sub, room, 1)[0];
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillText(p, px, subY);
        px += ctx.measureText(p).width;
        ctx.fillText(sep, px, subY);
        px += ctx.measureText(sep).width;
      }
      ctx.fillStyle = YELLOW;
      ctx.fillText(wrap(ctx, alsoText, tx + tw - px, 1)[0], px, subY);
    } else if (sub) ctx.fillText(wrap(ctx, sub, tw, 1)[0], tx, subY);
    y += rowH;
  }
  if (d.more) {
    ctx.font = `600 28px ${font}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(`+ ${d.more} more at ${URL_TEXT}`, x, H - 182);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, H - 150);
  ctx.lineTo(W - x, H - 150);
  ctx.stroke();
  ctx.font = `700 34px ${font}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(URL_TEXT, x, H - 86);
  ctx.font = `600 26px ${font}`;
  ctx.letterSpacing = "3px";
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  const cw = ctx.measureText(d.community).width;
  ctx.fillText(d.community, W - x - cw, H - 88);
  ctx.letterSpacing = "0px";
}

type Team = { name: string; timezone: string; lat: number | null };
type Rename = { title?: string; emoji?: string };

// "Make the calendar" on the Seasonal calendar posted action.
export function SeasonCalendarButton({
  teamId,
  dueAt,
  className,
  label = "Make the calendar",
}: {
  teamId: string;
  dueAt: string; // the day before the season starts
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      {open && (
        <Sheet title="Seasonal calendar" onClose={() => setOpen(false)}>
          <SeasonCalendar teamId={teamId} dueAt={dueAt} />
        </Sheet>
      )}
    </>
  );
}

// Month calendar (Kai, 25 Nov 2026: "Can we do a month calendar
// generator?"): the same graphic for one month, with a ‹ › month switcher.
export function MonthCalendarButton({
  teamId,
  tz,
  className,
  label = "Month calendar",
  dueAt,
}: {
  teamId: string;
  tz: string;
  dueAt?: string; // "Month calendar posted" action: due 5 days into the month it's for
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const [y, m, d] = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(dueAt ? new Date(dueAt) : new Date())
      .split("-")
      .map(Number);
    if (dueAt) return { year: y, month: m };
    // From the 15th, next month is the one being planned.
    return d >= 15
      ? { year: m === 12 ? y + 1 : y, month: m === 12 ? 1 : m + 1 }
      : { year: y, month: m };
  });
  const shift = (n: number) =>
    setMonth(({ year, month: m }) => {
      const i = year * 12 + (m - 1) + n;
      return { year: Math.floor(i / 12), month: (i % 12) + 1 };
    });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      {open && (
        <Sheet title="Month calendar" onClose={() => setOpen(false)}>
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label="Month before"
              className="rounded-lg bg-navy/5 px-2.5 py-1 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              ‹
            </button>
            <span className="min-w-36 text-center text-sm font-semibold text-navy">
              {MONTHS[month.month - 1]} {month.year}
            </span>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label="Next month"
              className="rounded-lg bg-navy/5 px-2.5 py-1 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              ›
            </button>
          </div>
          <SeasonCalendar
            key={`${month.year}-${month.month}`}
            teamId={teamId}
            month={month}
          />
        </Sheet>
      )}
    </>
  );
}

export function SeasonCalendar({
  teamId,
  dueAt,
  month,
  initial,
}: {
  teamId: string;
  dueAt?: string; // season: the day before it starts
  month?: { year: number; month: number }; // one month instead of a season
  initial?: { team: Team; events: SeasonEvent[]; past: string[] }; // tests
}) {
  const [team, setTeam] = useState<Team | null>(initial?.team ?? null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [mark, setMark] = useState<HTMLImageElement | null>(null);
  const [fonts, setFonts] = useState(false);
  const [msg, setMsg] = useState("");
  const [km, setKm] = useState(0);
  // Hand-changed names and emojis (Kai, 26 Nov 2026), per community on this
  // device, keyed by the row's normalised title so they carry to next month.
  const namesKey = `wtf-calendar-names-${teamId}`;
  const [names, setNames] = useState<Record<string, Rename>>(() => {
    try {
      return JSON.parse(localStorage.getItem(namesKey) ?? "{}");
    } catch {
      return {};
    }
  });
  function rename(key: string, change: Rename | null) {
    const next = { ...names };
    if (change) next[key] = { ...next[key], ...change };
    else delete next[key];
    setNames(next);
    try {
      localStorage.setItem(namesKey, JSON.stringify(next));
    } catch {}
  }
  const withNames = (r: Row): Row => ({
    ...r,
    title: names[r.key]?.title?.trim() || r.title,
    emoji: names[r.key]?.emoji?.trim() || r.emoji,
  });
  const canvas = useRef<HTMLCanvasElement>(null);

  const tz = team?.timezone ?? "Australia/Sydney";
  // The season starts the day after the action is due.
  const startParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date(Date.parse(dueAt ?? "") + 36 * 36e5 || 0))
    .split("-")
    .map(Number);
  const start = month ?? { year: startParts[0], month: startParts[1] };
  const span = month ? 1 : 3;
  const south =
    team?.lat != null
      ? team.lat < 0
      : /^(Australia|Pacific\/Auckland|Antarctica)/.test(tz);
  const season = month
    ? { name: MONTHS[month.month - 1], range: String(month.year) }
    : seasonOf(start, south);
  const kicker = month ? "WHAT'S ON IN" : "WHAT'S ON THIS";
  const what = month ? "month" : "season";

  useEffect(() => {
    let live = true;
    loadPosterFonts()?.then(() => live && setFonts(true));
    loadImage("/brand/wtf-mark.png")
      .then((img) => live && setMark(img))
      .catch(() => {});
    const done = (t: Team, events: SeasonEvent[], past: string[]) => {
      if (!live) return;
      const r = seasonRows(
        events,
        new Set(past.map(norm)),
        t.timezone,
        !!month,
      );
      setTeam(t);
      setRows(r);
      setPicked(pickRows(r));
    };
    if (initial) {
      done(initial.team, initial.events, initial.past);
      return () => {
        live = false;
      };
    }
    (async () => {
      const db = createClient();
      const { data: t } = await db
        .from("teams")
        .select("name, timezone, lat")
        .eq("id", teamId)
        .maybeSingle<Team>();
      if (!t) return;
      const from = new Date(Date.UTC(start.year, start.month - 1, 1) - 864e5);
      const to = new Date(
        Date.UTC(start.year, start.month - 1 + span, 1) + 864e5,
      );
      const ym = new Intl.DateTimeFormat("en-CA", {
        timeZone: t.timezone,
        year: "numeric",
        month: "2-digit",
      });
      const inSeason = (iso: string) => {
        const [y, m] = ym.format(new Date(iso)).split("-").map(Number);
        const n = (y - start.year) * 12 + (m - start.month);
        return n >= 0 && n < span;
      };
      const near = month ? nearbyKm() : 0;
      const [{ data: ev }, { data: past }, { data: nearby }] =
        await Promise.all([
          db
            .from("events")
            .select(
              "id, title, starts_at, venue, address, description, special_event_id, time_unknown, event_type:event_types(name), special:special_events(emoji)",
            )
            .eq("team_id", teamId)
            .gte("starts_at", from.toISOString())
            .lt("starts_at", to.toISOString())
            .order("starts_at")
            .returns<SeasonEvent[]>(),
          db
            .from("events")
            .select("title")
            .eq("team_id", teamId)
            .lt("starts_at", from.toISOString())
            .gte(
              "starts_at",
              new Date(from.getTime() - 365 * 864e5).toISOString(),
            )
            .returns<{ title: string }[]>(),
          near
            ? db.rpc("nearby_events", {
                p_team_id: teamId,
                p_km: near,
                p_from: from.toISOString(),
                p_to: to.toISOString(),
              })
            : Promise.resolve({ data: [] }),
        ]);
      const nearEvents: SeasonEvent[] = (
        (nearby ?? []) as {
          id: string;
          team_name: string;
          title: string;
          starts_at: string;
          venue: string | null;
          address: string | null;
          km: number;
        }[]
      ).map((n) => ({
        id: n.id,
        title: n.title,
        starts_at: n.starts_at,
        venue: n.venue,
        address: n.address,
        description: null,
        special_event_id: null,
        special: null,
        time_unknown: false,
        event_type: null,
        community: n.team_name,
        km: n.km,
      }));
      if (live) setKm(near);
      done(
        t,
        [...(ev ?? []), ...nearEvents].filter((e) => inSeason(e.starts_at)),
        (past ?? []).map((p) => p.title),
      );
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, [teamId]);

  const shown = (rows ?? []).filter((r) => picked.has(r.key)).map(withNames);
  const more = (rows ?? []).length - shown.length;
  const community = communityLabel(team?.name ?? "");

  useEffect(() => {
    const c = canvas.current;
    if (!c || !rows) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawSeason(ctx, {
      season: season.name,
      range: season.range,
      kicker,
      rows: shown,
      more,
      community,
      tz,
      mark,
    });
  });

  function toggle(key: string) {
    const next = new Set(picked);
    if (next.has(key)) next.delete(key);
    else if (next.size >= MAX_ROWS) {
      setMsg(`Up to ${MAX_ROWS} fit. Untick one first.`);
      return;
    } else next.add(key);
    setMsg("");
    setPicked(next);
  }

  async function blob() {
    return new Promise<Blob | null>((r) =>
      canvas.current?.toBlob(r, "image/png"),
    );
  }
  async function share() {
    const b = await blob();
    if (!b) return;
    const file = new File([b], `${season.name.toLowerCase()}-calendar.png`, {
      type: "image/png",
    });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch {
        return;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = file.name;
    a.click();
  }
  function listText() {
    const day = new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const lines = [...shown]
      .sort((a, b) => a.first.localeCompare(b.first))
      .map(
        (r) =>
          `${r.emoji} ${r.weekday ? `Every ${r.weekday}` : day.format(new Date(r.first))}: ${r.title}${r.place ? ` (${r.place})` : ""}${r.also.length ? `. ${alsoOn(r.also, tz)}` : ""}`,
      );
    return [
      month
        ? `What's on in ${season.name} 🗓️`
        : `What's on this ${season.name.toLowerCase()} 🗓️`,
      "",
      ...lines,
      ...(more ? ["", `+ ${more} more at ${URL_TEXT}`] : []),
    ].join("\n");
  }
  async function copyText() {
    await navigator.clipboard
      .writeText(listText())
      .then(() => setMsg("Copied the list."))
      .catch(() => setMsg("Couldn't copy. Try again?"));
  }

  const fmt = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    day: "numeric",
    month: "short",
  });
  const sorted = [...(rows ?? [])].sort(
    (a, b) => b.score - a.score || a.first.localeCompare(b.first),
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">
        {month
          ? `${season.name} ${season.range}`
          : `${season.name} (${season.range})`}
        : the {what}&apos;s {month ? "events" : "highlights"} as one post. Up to{" "}
        {MAX_ROWS} events fit, so special events, trainings, collabs and new
        events go first.
        {!month && ' Weekly ones show once as "Every Wednesday".'}
        {month && " Repeats show once, with the other dates beside them."} Tick
        to swap; tap a name or emoji to change it.
      </p>
      {month && (
        <p className="text-xs text-stone-500">
          {km
            ? `Includes nearby communities within ${km} km, as picked on your Events tab.`
            : "Nearby communities are off. Pick a distance on your Events tab to add their events here."}
        </p>
      )}
      {!rows ? (
        <p className="text-sm text-stone-400">
          Loading the {what}&apos;s events…
        </p>
      ) : (
        <>
          <canvas
            ref={canvas}
            width={W}
            height={H}
            data-fonts={fonts ? "1" : "0"}
            className="mx-auto block w-full max-w-[360px] rounded-xl shadow"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={share}
              className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
            >
              Share or download
            </button>
            <button
              type="button"
              onClick={copyText}
              className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              Copy as text
            </button>
            <SaveToPlanner
              teamId={teamId}
              tz={tz}
              note={`${season.name} calendar`}
              caption={listText()}
              platforms={["instagram", "facebook"]}
              getImage={blob}
              className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
            />
          </div>
          {msg && <p className="text-sm text-stone-600">{msg}</p>}
          <ul className="divide-y divide-black/5 rounded-xl ring-1 ring-black/5">
            {sorted.length === 0 && (
              <li className="p-3 text-sm text-stone-500">
                No events in{" "}
                {month ? `${season.name} ${season.range}` : season.range} yet.
                Add them on activism.wtf and they&apos;ll show here within the
                hour.
              </li>
            )}
            {sorted.map((r) => (
              <li
                key={r.key}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  aria-label={`Show ${r.title}`}
                  checked={picked.has(r.key)}
                  onChange={() => toggle(r.key)}
                />
                <input
                  aria-label="Emoji"
                  className="w-10 shrink-0 rounded-md border border-stone-200 bg-white px-1 py-1 text-center text-base"
                  value={names[r.key]?.emoji ?? r.emoji}
                  onChange={(e) => rename(r.key, { emoji: e.target.value })}
                />
                <span className="min-w-0 flex-1">
                  <input
                    aria-label="Name on the calendar"
                    className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 font-medium text-navy hover:border-stone-200 focus:border-stone-300 focus:bg-white"
                    value={names[r.key]?.title ?? r.title}
                    onChange={(e) => rename(r.key, { title: e.target.value })}
                  />
                  <span className="block px-1 text-xs text-stone-500">
                    {r.also.length
                      ? `${fmt.format(new Date(r.first))} · ${alsoOn(r.also, tz)}`
                      : r.weekday
                        ? `Every ${r.weekday} (${r.dates} dates)`
                        : r.dates > 1
                          ? `${r.dates} dates from ${fmt.format(new Date(r.first))}`
                          : fmt.format(new Date(r.first))}
                    {names[r.key] && (
                      <button
                        type="button"
                        className="ml-2 underline hover:text-navy"
                        onClick={() => rename(r.key, null)}
                      >
                        Undo
                      </button>
                    )}
                  </span>
                </span>
                {r.community && (
                  <span className="shrink-0 rounded-full bg-cyan-50 px-2 py-0.5 text-xs font-semibold text-cyan-800">
                    {r.community}
                    {r.km != null && ` · ${r.km} km`}
                  </span>
                )}
                {r.tag && (
                  <span className="shrink-0 rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-navy">
                    {r.tag}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// The season an action is for: the one starting `daysBefore` days after it's
// due (southern hemisphere by time zone).
export function seasonForDue(dueAt: string, tz: string, daysBefore: number) {
  const [y, m] = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date(Date.parse(dueAt) + (daysBefore + 0.5) * 864e5))
    .split("-")
    .map(Number);
  return seasonOf(
    { year: y, month: m },
    /^(Australia|Pacific\/Auckland|Antarctica)/.test(tz),
  );
}

// "Event hosts asked for next season" (0184, Kai): ready-made messages for
// the community chat.
export function SeasonHostsSheet({
  teamId,
  dueAt,
  tz,
  className,
}: {
  teamId: string;
  dueAt: string; // 3 weeks before the season starts
  tz: string;
  className?: string;
}) {
  const { name, range } = seasonForDue(dueAt, tz, 21);
  const season = name.toLowerCase();
  return (
    <ChatMessageSheet
      teamId={teamId}
      className={className}
      purpose="season_hosts"
      title={`Hosts for ${season}`}
      canWrite={false}
      placeholder=""
      presets={[
        `Hey everyone! We're working on our ${season} calendar 🗓️ Does anyone want to host an event? A potluck, a hike, a picnic, a workshop, a movie night or a collab with another group, anything goes. Reply here or message one of the organisers :)`,
        `Planning ${season} (${range}) now! ☀️ If you've got an idea for an event you'd love to run, or a place you'd be happy to host at, let us know this week and we'll pop it on the calendar. We'll help with the rest.`,
        `Got an event idea? 💡 We're putting the ${season} calendar together and would love more community-run events: socials, sanctuary visits, skill-shares, anything. Reply here if you'd like to host one and we'll sort the details together.`,
      ]}
    />
  );
}
