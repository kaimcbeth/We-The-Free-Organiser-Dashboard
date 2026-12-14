"use client";

import { quickAddEvent } from "@/app/actions";
import {
  EventPicker,
  eventSearchText,
  type PickEvent,
} from "@/components/event-picker";
import { PinToggle } from "@/components/nav-pins-context";

import { fillThumbs } from "@/lib/photo-thumbs";
import { useEffect, useRef, useState } from "react";
import {
  SUPERS_PER_YEAR,
  UpvoteButtons,
  usePhotoUpvotes,
} from "@/components/photo-upvote";
import { MonthScroller } from "@/components/month-scroller";
import { createClient } from "@/lib/supabase/client";
import {
  loadCommunityPhotos,
  loadRemovedCommunityPhotos,
  PHOTO_TAGS,
  type EventPhoto,
  type PhotoTag,
} from "@/lib/event-photos";
import { PhotoUploader } from "@/components/photo-uploader";
import { PhotoDropButton } from "@/components/photo-drop-button";
import { PhoneSyncButton } from "@/components/phone-photos";
import { PhotoLightbox } from "@/components/photo-lightbox";
import {
  PHOTO_SIZES,
  PhotoSizeSlider,
  usePhotoSize,
  usePinchSize,
  wantsFullPhoto,
} from "@/components/photo-size";
import { duplicateSets, hashUrl, loadHashes } from "@/lib/photo-hash";
import { Sheet } from "@/components/sheet";
import { loadEventKinds } from "@/lib/event-kinds";
import {
  BulkBar,
  selectRange,
  PhotoTile,
  savePhoto,
  TagFilter,
  matchesFilter,
  type PhotoChange,
  type PhotoFilter,
} from "@/components/photo-tile";

// Community photos: good photos that aren't from one event in the app (often
// older ones), with a rough date. They're used on promo graphics like any
// event photo.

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

// A month's photos split by day and event (Kai, 14 Dec 2026: "divided by
// specific day along with months but subtle", "separated by specific
// days/event"). Photos come sorted by event day, so each run is one event.
// Photos from no event share an "Other photos" run (no label when the whole
// month is like that). Dates are the event's day on this device.
function splitByEvent(list: EventPhoto[], on: boolean) {
  const runs: { key: string; label: string | null; list: EventPhoto[] }[] = [];
  if (!on) return [{ key: "all", label: null, list }];
  for (const p of list) {
    const key = p.eventId ?? "none";
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.list.push(p);
    else
      runs.push({
        key,
        label: p.eventId
          ? [
              p.eventStartsAt
                ? new Date(p.eventStartsAt).toLocaleDateString("en-AU", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })
                : null,
              p.eventTitle,
            ]
              .filter(Boolean)
              .join(" · ")
          : "Other photos",
        list: [p],
      });
  }
  if (runs.length === 1 && runs[0].key === "none") runs[0].label = null;
  return runs;
}

// Anchor for a month heading, used by the side scroller.
function monthId(label: string) {
  return `ph-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

// Anchor for one day/event run inside a month.
function runId(month: string, key: string) {
  return `${monthId(month)}-${key}`;
}

function when(p: EventPhoto) {
  if (!p.takenYear) return "Date unknown";
  return p.takenMonth
    ? `${MONTHS[p.takenMonth - 1]} ${p.takenYear}`
    : String(p.takenYear);
}

// Search the Photo Hub (Kai, 19 Nov 2026: "Make the photo hub searchable"):
// every word typed must be found in the photo's event, type, note, tags,
// month/year or "not for promo".
function photoText(p: EventPhoto) {
  return [
    p.eventTitle,
    p.eventKind,
    p.caption,
    ...p.tags.map((t) => PHOTO_TAGS.find((x) => x.id === t)?.label ?? t),
    when(p),
    p.takenMonth ? MONTHS[p.takenMonth - 1].slice(0, 3) : "",
    p.noPromo ? "not for promo" : "",
    p.eventId ? "" : "no event",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
function matchesSearch(p: EventPhoto, q: string) {
  const words = q
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!words.length) return true;
  const hay = photoText(p);
  return words.every((w) => hay.includes(w));
}

export function CommunityPhotos({
  teamId,
  standalone = false,
}: {
  teamId: string;
  standalone?: boolean;
}) {
  const [photos, setPhotos] = useState<EventPhoto[] | null>(null);
  const [reload, setReload] = useState(0);
  // Months folded shut (Kai, 5 Nov 2026), remembered on this device.
  const foldKey = `wtf-photohub-folded-${teamId}`;
  const [folded, setFolded] = useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(
          (typeof window !== "undefined" && localStorage.getItem(foldKey)) ||
            "[]",
        ),
      );
    } catch {
      return new Set();
    }
  });
  const saveFolded = (next: Set<string>) => {
    setFolded(next);
    try {
      localStorage.setItem(foldKey, JSON.stringify([...next]));
    } catch {}
  };
  const [open, setOpen] = useState<string | null>(null);
  const [size, setSize] = usePhotoSize();
  const [viewing, setViewing] = useState<string | null>(null); // big view
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  usePinchSize(gridEl, size, setSize);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState<PhotoTag[]>([]);
  const [filter, setFilter] = useState<PhotoFilter>(null);
  const [search, setSearch] = useState("");
  // Upvotes (Kai, 14 Dec 2026): counts on every photo, and a Most upvoted
  // order with a year to pick the best photos of the year.
  const up = usePhotoUpvotes(teamId);
  const [order, setOrder] = useState<"date" | "votes">("date");
  const [voteYear, setVoteYear] = useState<number | null>(null);
  const [sel, setSel] = useState<Set<string> | null>(null); // select mode
  // Just uploaded (Kai, 5 Nov 2026): prompt to add details to them.
  const [fresh, setFresh] = useState<string[] | null>(null);
  const [onlyFresh, setOnlyFresh] = useState(false);
  const anchor = useRef<string | null>(null); // last photo clicked (shift-click)
  const [trash, setTrash] = useState<EventPhoto[] | null>(null); // Removed, open
  const [kinds, setKinds] = useState<string[]>([]); // from the event listings
  const [uploadEvent, setUploadEvent] = useState(""); // event for the next upload
  const [events, setEvents] = useState<PickEvent[]>([]);
  // Quick add from the event search: saved, put first in the list, picked.
  async function addEvent(
    title: string,
    date: string,
    time: string,
  ): Promise<PickEvent | string> {
    const out = await quickAddEvent(teamId, title, date, time);
    if ("error" in out) return out.error;
    const d = new Date(out.startsAt);
    const ev = {
      id: out.id,
      label: `${d.toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        ...(d.getFullYear() !== new Date().getFullYear()
          ? { year: "numeric" as const }
          : {}),
      })}: ${out.title}`,
      search: eventSearchText(out.title, out.startsAt),
    };
    setEvents((all) => [ev, ...all]);
    return ev;
  }
  const [moved, setMoved] = useState(""); // after attaching to an event
  const [dupSets, setDupSets] = useState<string[][] | null>(null); // Find duplicates
  const [dupNote, setDupNote] = useState(""); // progress / result

  useEffect(() => {
    let live = true;
    loadEventKinds(createClient(), teamId).then((k) => {
      if (live) setKinds(k);
    });
    // Events to attach photos to: every past event (incl. ones imported from
    // activism.wtf's history) and the next month. Older years show the year.
    const thisYear = new Date().getFullYear();
    createClient()
      .from("events")
      .select("id, title, starts_at")
      .eq("team_id", teamId)
      .lte("starts_at", new Date(Date.now() + 31 * 864e5).toISOString())
      .order("starts_at", { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        if (live)
          setEvents(
            (data ?? []).map((e) => {
              const d = new Date(e.starts_at as string);
              const date = d.toLocaleDateString("en-AU", {
                day: "numeric",
                month: "short",
                ...(d.getFullYear() !== thisYear ? { year: "numeric" } : {}),
              });
              return {
                id: e.id as string,
                label: `${date}: ${e.title}`,
                search: eventSearchText(
                  e.title as string,
                  e.starts_at as string,
                ),
              };
            }),
          );
      });
    return () => {
      live = false;
    };
  }, [teamId]);

  useEffect(() => {
    let live = true;
    const db = createClient();
    loadCommunityPhotos(db, teamId).then((p) => {
      if (!live) return;
      setPhotos(p);
      // Older photos get their small grid copy once (organisers and Core
      // Team can upload); next time the hub opens they load fast.
      fillThumbs(db, teamId, p);
    });
    return () => {
      live = false;
    };
  }, [teamId, reload]);

  function change(p: EventPhoto, c: PhotoChange) {
    if (c.remove) setOpen(null);
    setPhotos((all) =>
      (all ?? [])
        .filter((x) => !(c.remove && x.id === p.id))
        .map((x) => (x.id === p.id ? { ...x, ...c } : x)),
    );
    // A new event or date moves the photo to another month: reload so it's
    // grouped (and dated by its event) right.
    const moved = c.eventId !== undefined || c.takenYear !== undefined;
    savePhoto(p.id, c).then(() => moved && setReload((r) => r + 1));
  }

  // Fingerprints every photo (saved ones are reused), groups look-alikes and
  // ticks the extra copies, keeping the best one in each set.
  async function findDuplicates() {
    const list = photos ?? [];
    setOpen(null);
    setSel(null);
    setDupNote("Checking photos…");
    const db = createClient();
    const known = await loadHashes(db, teamId);
    const todo = list.filter((p) => !known.has(p.id));
    let n = 0;
    const work = [...todo];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let p = work.shift(); p; p = work.shift()) {
          const h = await hashUrl(p.url);
          if (h) {
            known.set(p.id, h);
            await db.from("event_photos").update({ phash: h }).eq("id", p.id);
          }
          setDupNote(`Checking photos… ${++n} of ${todo.length}`);
        }
      }),
    );
    const order = new Map(list.map((p, i) => [p.id, i]));
    const byId = new Map(list.map((p) => [p.id, p]));
    const score = (p: EventPhoto) =>
      Math.min(up.get(p.id).votes, 8) +
      (p.eventId ? 4 : 0) +
      p.tags.length +
      (p.caption ? 1 : 0) +
      (p.eventKind ? 1 : 0);
    const sets = duplicateSets(
      list
        .filter((p) => known.has(p.id))
        .map((p) => ({ id: p.id, hash: known.get(p.id)! })),
    )
      .map((ids) =>
        ids.sort(
          (a, b) =>
            score(byId.get(b)!) - score(byId.get(a)!) ||
            order.get(a)! - order.get(b)!,
        ),
      )
      .sort((a, b) => order.get(a[0])! - order.get(b[0])!);
    if (sets.length === 0) {
      setDupNote(
        todo.length > 0 && known.size < list.length
          ? "No duplicates found (a few photos couldn't be checked)."
          : "No duplicates found.",
      );
      return;
    }
    const extras = sets.flatMap((ids) => ids.slice(1));
    setDupSets(sets);
    setSel(new Set(extras));
    setDupNote(
      `${sets.length} set${sets.length === 1 ? "" : "s"} of look-alike photos. The ${extras.length} extra ${extras.length === 1 ? "copy is" : "copies are"} ticked; the first in each set is kept (upvoted photos and photos on an event come first). Check them, then press Remove. Removed photos can be restored.`,
    );
  }

  function closeDuplicates() {
    setDupSets(null);
    setSel(null);
    setDupNote("");
  }

  function bulk(make: (p: EventPhoto) => PhotoChange) {
    const chosen = (photos ?? []).filter((x) => sel?.has(x.id));
    for (const p of chosen) {
      const c = make(p);
      if (Object.keys(c).length) change(p, c);
    }
    if (chosen.length && make(chosen[0]).remove) setSel(new Set());
  }

  // eslint-disable-next-line react-hooks/purity -- only used for the year list
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 2014 }, (_, i) => thisYear - i);

  // Grouped by rough date, in the order they came back (newest first); or,
  // after Find duplicates, by look-alike set (removed ones drop out).
  const groups: { label: string; list: EventPhoto[] }[] = [];
  const byVotes = order === "votes" && up.ready && !onlyFresh;
  const photoYears = [...new Set((photos ?? []).map((p) => p.year))].sort(
    (a, b) => b - a,
  );
  if (dupSets) {
    const byId = new Map((photos ?? []).map((p) => [p.id, p]));
    for (const ids of dupSets) {
      const list = ids.flatMap((id) => byId.get(id) ?? []);
      if (list.length > 1)
        groups.push({ label: `Look-alikes ${groups.length + 1}`, list });
    }
  } else if (byVotes) {
    const list = (photos ?? [])
      .filter(
        (x) =>
          up.get(x.id).votes > 0 &&
          (voteYear === null || x.year === voteYear) &&
          matchesFilter(x, filter) &&
          matchesSearch(x, search),
      )
      .sort((a, b) => up.get(b.id).votes - up.get(a.id).votes);
    groups.push({
      label: voteYear === null ? "Most upvoted" : `Most upvoted in ${voteYear}`,
      list,
    });
  } else
    for (const p of (photos ?? []).filter((x) =>
      onlyFresh && fresh
        ? fresh.includes(x.id)
        : matchesFilter(x, filter) && matchesSearch(x, search),
    )) {
      const label = when(p);
      const g = groups.find((x) => x.label === label);
      if (g) g.list.push(p);
      else groups.push({ label, list: [p] });
    }
  // While searching, every month with a match stays open.
  const isFolded = (label: string) => !search.trim() && folded.has(label);
  const shown = groups.filter((g) => !isFolded(g.label)).flatMap((g) => g.list);
  const allFolded =
    groups.length > 0 && groups.every((g) => folded.has(g.label));
  // Months and their events for the side scroller (Kai, 14 Dec 2026: "Want
  // months and events on the sidebar as well").
  const monthsKey = dupSets
    ? ""
    : JSON.stringify(
        groups.map((g) => ({
          label: g.label,
          count: g.list.length,
          id: monthId(g.label),
          events: isFolded(g.label)
            ? []
            : splitByEvent(g.list, !byVotes)
                .filter((d) => d.label)
                .map((d) => ({
                  label: d.label as string,
                  count: d.list.length,
                  id: runId(g.label, d.key),
                })),
        })),
      );

  return (
    <section id="photos" className={standalone ? "mt-2 sm:pr-6" : "mt-6"}>
      <div className="mb-2 flex items-center justify-between gap-2">
        {standalone ? (
          <h1 className="text-2xl font-semibold tracking-tight">Photo Hub</h1>
        ) : (
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
            Photo Hub
          </h2>
        )}
        <PinToggle k="photos" />
      </div>
      <div className="rounded-2xl bg-white p-3 ring-1 ring-black/5">
        <p className="text-sm text-stone-600">
          Good photos from your events, or older ones. They&apos;re used on your
          promo graphics too.
        </p>
        <EventPicker
          events={events}
          value={uploadEvent || null}
          onChange={(id) => setUploadEvent(id ?? "")}
          onCreate={addEvent}
          noneLabel="No event"
          className="mt-3 w-full max-w-md"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!uploadEvent && (
            <>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  if (!e.target.value) setMonth("");
                }}
                className="rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-black/10"
                aria-label="Year"
              >
                <option value="">Year (if you know)</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                disabled={!year}
                className="rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-black/10 disabled:opacity-50"
                aria-label="Month"
              >
                <option value="">Month (optional)</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </>
          )}
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 120))}
            placeholder="Note (optional), e.g. Bondi outreach"
            className="min-w-0 basis-full rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-500">Tags (optional):</span>
          {PHOTO_TAGS.map((t) => {
            const on = tags.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setTags(on ? tags.filter((x) => x !== t.id) : [...tags, t.id])
                }
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PhotoUploader
            teamId={teamId}
            eventId={uploadEvent || null}
            droppable
            dropLabel="Drop photos to add them to the Photo Hub"
            dropHint="Photos or a .zip of photos. They'll get the event, date, type and tags picked above."
            extra={
              uploadEvent
                ? // Dated and typed by the event.
                  { caption: caption.trim() || null, tags }
                : {
                    taken_year: year ? Number(year) : null,
                    taken_month: year && month ? Number(month) : null,
                    caption: caption.trim() || null,
                    tags,
                  }
            }
            label="Upload photos"
            onUploaded={(ids) => {
              setReload((r) => r + 1);
              setFresh(ids);
              setOnlyFresh(false);
            }}
          />
          <PhotoDropButton
            teamId={teamId}
            eventId={uploadEvent || null}
            eventLabel={events.find((e) => e.id === uploadEvent)?.label}
          />
          <PhoneSyncButton />
        </div>
      </div>

      {photos === null ? (
        <p className="mt-3 text-sm text-stone-500">Loading…</p>
      ) : photos.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-stone-300 px-4 py-4 text-sm text-stone-500">
          No community photos yet. Pick a rough date, then upload a few.
        </p>
      ) : (
        <>
          {fresh && fresh.length > 0 && !onlyFresh && !sel && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-pink/15 px-4 py-3 text-sm text-navy ring-1 ring-pink/30">
              <p className="min-w-0 flex-1">
                <span className="font-semibold">
                  {fresh.length} new photo{fresh.length === 1 ? "" : "s"}.
                </span>{" "}
                Add details now so they&apos;re easy to find and use: event,
                date, type, tags, upvotes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
                  setOnlyFresh(true);
                  setSel(new Set(fresh));
                }}
                className="rounded-xl bg-pink px-3 py-1.5 font-semibold text-navy hover:bg-pink-strong"
              >
                Add details
              </button>
              <button
                type="button"
                onClick={() => setFresh(null)}
                className="text-xs text-stone-500 hover:text-navy hover:underline"
              >
                Not now
              </button>
            </div>
          )}
          {onlyFresh && fresh && (
            <p className="mt-3 rounded-xl bg-pink/15 px-3 py-2 text-sm text-navy">
              Showing your {fresh.length} new photo
              {fresh.length === 1 ? "" : "s"}. The bar below changes all the
              ticked ones; untick any that need something different.{" "}
              <button
                type="button"
                onClick={() => {
                  setOnlyFresh(false);
                  setFresh(null);
                  setSel(null);
                }}
                className="font-semibold underline"
              >
                Finished
              </button>
            </p>
          )}
          {moved && (
            <p className="mt-3 rounded-xl bg-cyan/15 px-3 py-2 text-sm text-navy">
              {moved}
            </p>
          )}
          <div className="mt-3">
            {(dupNote || dupSets) && (
              <div className="mb-3 rounded-xl bg-cyan/15 px-3 py-2 text-sm text-navy">
                {dupSets && groups.length === 0
                  ? "All tidied up: no look-alikes left."
                  : dupNote}{" "}
                {(dupSets || !dupNote.startsWith("Checking")) && (
                  <button
                    type="button"
                    onClick={closeDuplicates}
                    className="font-semibold underline"
                  >
                    {dupSets ? "Back to all photos" : "OK"}
                  </button>
                )}
              </div>
            )}
            {!dupSets && !onlyFresh && photos.length > 0 && (
              <div className="relative mb-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search photos: event, type, tag, note or month (e.g. potluck October 2025)"
                  aria-label="Search photos"
                  className="w-full rounded-lg bg-white px-3 py-2 pr-8 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
                />
                {search && (
                  <p className="mt-1 text-xs text-stone-500">
                    {groups.reduce((n, g) => n + g.list.length, 0)} photo
                    {groups.reduce((n, g) => n + g.list.length, 0) === 1
                      ? ""
                      : "s"}{" "}
                    match.{" "}
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="font-medium underline"
                    >
                      Clear
                    </button>
                  </p>
                )}
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              {!dupSets && (
                <TagFilter
                  photos={photos}
                  value={filter}
                  onChange={setFilter}
                />
              )}
              {photos.length > 1 && !sel && !dupSets && (
                <button
                  type="button"
                  onClick={findDuplicates}
                  disabled={dupNote.startsWith("Checking")}
                  className="ml-auto shrink-0 text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline disabled:opacity-50"
                >
                  Find duplicates
                </button>
              )}
              {photos.length > 1 && !sel && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(null);
                    setSel(new Set());
                  }}
                  title="Or long-press a photo (Ctrl/Cmd-click on a computer; Shift-click to select a run of photos)"
                  className="shrink-0 text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
                >
                  Select
                </button>
              )}
            </div>
          </div>
          {up.ready && !dupSets && !onlyFresh && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              {(["date", "votes"] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setOrder(o)}
                  aria-pressed={order === o}
                  className={`rounded-full px-3 py-1 font-medium ring-1 ${order === o ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
                >
                  {o === "date" ? "By date" : "Most upvoted"}
                </button>
              ))}
              {order === "votes" && (
                <select
                  value={voteYear ?? ""}
                  onChange={(e) =>
                    setVoteYear(e.target.value ? Number(e.target.value) : null)
                  }
                  aria-label="Which year's photos"
                  className="rounded-full bg-white px-2 py-1 text-sm ring-1 ring-stone-300"
                >
                  <option value="">Every year</option>
                  {photoYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
              {order === "votes" && voteYear !== null && (
                <span className="text-xs text-stone-500">
                  Your supervotes left for {voteYear}: {up.supersLeft(voteYear)}{" "}
                  of {SUPERS_PER_YEAR}
                </span>
              )}
            </div>
          )}
          {up.note && (
            <p className="mt-2 rounded-lg bg-yellow/30 px-3 py-2 text-sm text-navy">
              {up.note}{" "}
              <button
                type="button"
                onClick={up.clearNote}
                className="font-medium underline"
              >
                OK
              </button>
            </p>
          )}
          {byVotes && groups[0]?.list.length === 0 && (
            <p className="mt-4 rounded-2xl border border-dashed border-stone-300 px-4 py-5 text-center text-sm text-stone-500">
              No upvotes yet
              {voteYear !== null ? ` on ${voteYear} photos` : ""}. Tap the arrow
              on a photo to upvote it, or the double arrow to supervote (counts
              as 3, {SUPERS_PER_YEAR} a year). Share the Voting link so people
              without an account can vote too.
            </p>
          )}
          <div className="mt-3 flex items-center justify-end gap-4">
            {groups.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  saveFolded(
                    allFolded ? new Set() : new Set(groups.map((g) => g.label)),
                  )
                }
                className="text-xs text-stone-400 hover:text-navy hover:underline"
              >
                {allFolded ? "Open all" : "Fold all"}
              </button>
            )}
            <PhotoSizeSlider size={size} setSize={setSize} />
          </div>
          {standalone && <MonthScroller data={monthsKey} container={gridEl} />}
          <div ref={setGridEl}>
            {groups.map((g) => (
              <div key={g.label} id={monthId(g.label)} className="mt-4">
                <h3 className="mb-1.5 text-sm font-semibold text-navy">
                  <button
                    type="button"
                    aria-expanded={!isFolded(g.label)}
                    onClick={() => {
                      const n = new Set(folded);
                      if (n.has(g.label)) n.delete(g.label);
                      else n.add(g.label);
                      saveFolded(n);
                    }}
                    className="flex items-center gap-1.5 hover:text-pink-strong"
                  >
                    <span
                      aria-hidden
                      className={`inline-block text-xs text-stone-400 transition-transform ${isFolded(g.label) ? "-rotate-90" : ""}`}
                    >
                      ▼
                    </span>
                    {g.label}
                    <span className="font-normal text-stone-400">
                      {g.list.length}
                    </span>
                  </button>
                </h3>
                {!isFolded(g.label) &&
                  splitByEvent(g.list, !dupSets && !byVotes).map((d) => (
                    <div
                      key={d.key}
                      id={d.label ? runId(g.label, d.key) : undefined}
                      className={d.label ? "mt-3 first:mt-0" : ""}
                    >
                      {d.label && (
                        <p className="mb-1 text-xs text-stone-400">{d.label}</p>
                      )}
                      <ul className={`grid gap-2 ${PHOTO_SIZES[size].grid}`}>
                        {d.list.map((p) => (
                          <PhotoTile
                            key={p.id}
                            p={p}
                            full={wantsFullPhoto(size)}
                            compact={size === 0}
                            onBig={() => setViewing(p.id)}
                            teamId={teamId}
                            open={open === p.id}
                            onToggle={() =>
                              setOpen(open === p.id ? null : p.id)
                            }
                            onChange={(c) => change(p, c)}
                            canRemove
                            kinds={kinds}
                            events={events}
                            onCreateEvent={addEvent}
                            years={years}
                            graphic
                            vote={
                              up.ready && !sel ? (
                                <UpvoteButtons
                                  v={up.get(p.id)}
                                  left={up.supersLeft(p.year)}
                                  onSet={(next) => up.set(p.id, p.year, next)}
                                />
                              ) : undefined
                            }
                            selected={sel?.has(p.id)}
                            onModSelect={() => {
                              anchor.current = p.id;
                              setOpen(null);
                              setSel((s) => {
                                const n = new Set(s ?? []);
                                if (n.has(p.id)) n.delete(p.id);
                                else n.add(p.id);
                                return n;
                              });
                            }}
                            onSelect={
                              sel
                                ? () => {
                                    anchor.current = p.id;
                                    setSel((s) => {
                                      const n = new Set(s);
                                      if (n.has(p.id)) n.delete(p.id);
                                      else n.add(p.id);
                                      return n;
                                    });
                                  }
                                : undefined
                            }
                            onShiftSelect={() => {
                              const from = anchor.current;
                              anchor.current = p.id;
                              setOpen(null);
                              setSel((s) =>
                                selectRange(
                                  s,
                                  shown.map((x) => x.id),
                                  from,
                                  p.id,
                                ),
                              );
                            }}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </>
      )}
      {viewing && (
        <PhotoLightbox
          photos={shown}
          id={viewing}
          onMove={setViewing}
          onClose={() => setViewing(null)}
          selected={!!sel?.has(viewing)}
          selectedCount={sel?.size ?? 0}
          onToggleSelect={() => {
            anchor.current = viewing;
            setOpen(null);
            setSel((s) => {
              const n = new Set(s ?? []);
              if (n.has(viewing)) n.delete(viewing);
              else n.add(viewing);
              return n;
            });
          }}
        />
      )}
      {sel && photos && (
        <>
          <div className="h-40" aria-hidden />
          <BulkBar
            photos={photos.filter((p) => sel.has(p.id))}
            total={shown.length}
            onApply={bulk}
            onSelectAll={() => setSel(new Set(shown.map((p) => p.id)))}
            onDone={() => {
              if (dupSets) closeDuplicates();
              else setSel(null);
              if (onlyFresh) {
                setOnlyFresh(false);
                setFresh(null);
              }
            }}
            years={years}
            canRemove
            kinds={kinds}
            events={events}
            onCreateEvent={addEvent}
            teamId={teamId}
            onAttach={async (eventId) => {
              const ids = [...sel];
              const ev = events.find((e) => e.id === eventId);
              const off = eventId === "-";
              await createClient()
                .from("event_photos")
                .update({ event_id: off ? null : eventId })
                .in("id", ids);
              setSel(null);
              setMoved(
                off
                  ? `${ids.length} photo${ids.length === 1 ? "" : "s"} taken off ${ids.length === 1 ? "its event" : "their events"}. Set a month on ${ids.length === 1 ? "it" : "them"} from the photo's menu if you like.`
                  : `${ids.length} photo${ids.length === 1 ? "" : "s"} attached to ${ev?.label ?? "the event"}. They're on that event's page and still here in the Photo Hub.`,
              );
              setReload((r) => r + 1);
            }}
          />
        </>
      )}
      <div className="mt-4 text-right">
        <button
          type="button"
          onClick={() =>
            loadRemovedCommunityPhotos(createClient(), teamId).then(setTrash)
          }
          className="text-xs font-medium text-stone-400 hover:text-stone-700 hover:underline"
        >
          Removed photos
        </button>
      </div>
      {trash && (
        <Sheet title="Removed photos" onClose={() => setTrash(null)}>
          {trash.length === 0 ? (
            <p className="text-sm text-stone-500">Nothing removed.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-stone-600">
                Tap Restore to put a photo back.
              </p>
              <ul className="grid grid-cols-3 gap-2">
                {trash.map((p) => (
                  <li key={p.id} className="space-y-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                    <img
                      src={p.url}
                      alt={p.caption ?? ""}
                      className="aspect-square w-full rounded-xl object-cover opacity-70"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setTrash((t) => (t ?? []).filter((x) => x.id !== p.id));
                        await createClient()
                          .from("event_photos")
                          .update({ archived_at: null })
                          .eq("id", p.id);
                        setReload((r) => r + 1);
                      }}
                      className="w-full rounded-lg py-1 text-xs font-semibold text-navy ring-1 ring-black/10 hover:bg-stone-50"
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Sheet>
      )}
    </section>
  );
}
