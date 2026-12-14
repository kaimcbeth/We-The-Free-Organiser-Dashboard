"use client";

import { SlideArranger } from "@/components/slide-arranger";
import { LanaWorking } from "@/components/lana";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { saveFiles } from "@/lib/save-files";
import { PHOTO_TAGS, type EventPhoto } from "@/lib/event-photos";
import { createClient } from "@/lib/supabase/client";
import { Option } from "@/components/copy-maker";
import { SaveToPlanner } from "@/components/save-to-planner";
import {
  drawCoverTitle,
  drawNextEvent,
  loadCoverEvent,
  loadNextEvent,
  loadNextEventFonts,
  type NextEvent,
} from "@/components/next-event-slide";
import {
  drawDaySummary,
  loadEventStats,
  type EventStats,
} from "@/components/movie-day-summary";

// Carousel (Instagram or Facebook) from an event's photos: each photo full-bleed at 4:5,
// with the logo bubble top-right and www.activism.wtf bottom-left (like our
// usual posts). Shared straight to Instagram on a phone, or downloaded.

const MAX = 20;
const W = 1080;
const H = 1350; // portrait 4:5; other shapes work out their own height

// Every slide in an Instagram carousel has the first slide's shape: portrait
// 4:5, square, or the first photo's own shape (kept within 4:5 to 1.91:1).
// "Mixed" (Kai, 10 Dec 2026: "allow for mixed aspect ratios") keeps each
// photo's own shape; Facebook and WhatsApp show them as they are, Instagram
// crops them all to the first one's shape.
type Shape = "portrait" | "square" | "original" | "mixed";
const SHAPES: { id: Shape; label: string }[] = [
  { id: "portrait", label: "Portrait 4:5" },
  { id: "square", label: "Square" },
  { id: "original", label: "Original" },
  { id: "mixed", label: "Mixed" },
];
const heightFor = (shape: Shape, firstRatio: number | null) =>
  shape === "square"
    ? W
    : (shape === "original" || shape === "mixed") && firstRatio
      ? Math.round(W / Math.min(1.91, Math.max(0.8, firstRatio)))
      : H;
const URL_TEXT = "www.activism.wtf";

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

// x, y 0–1: which part of the photo shows; z: zoom (1 = just fills the frame).
type Pos = { x: number; y: number; z?: number };
const CENTRE: Pos = { x: 0.5, y: 0.5, z: 1 };

async function renderSlide(
  photo: HTMLImageElement,
  mark: HTMLImageElement | null, // null: no logo or website (Kai, 1 Nov 2026)
  pos: Pos,
  H: number,
  cover?: { title: string; date: string } | null, // words on the first photo
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // Fill the frame, cropped where they dragged it (like CSS object-position).
  const s =
    Math.max(W / photo.naturalWidth, H / photo.naturalHeight) * (pos.z ?? 1);
  const pw = photo.naturalWidth * s;
  const ph = photo.naturalHeight * s;
  ctx.drawImage(photo, (W - pw) * pos.x, (H - ph) * pos.y, pw, ph);
  if (cover) drawCoverTitle(ctx, W, H, cover.title, cover.date, !!mark);

  if (mark) {
    // Logo bubble, top right.
    const mh = 72;
    const mw = (mark.naturalWidth / mark.naturalHeight) * mh;
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 12;
    ctx.drawImage(mark, W - 44 - mw, 44, mw, mh);

    // Website, bottom left.
    const font =
      getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    ctx.font = `500 34px ${font}`;
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 10;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(URL_TEXT, 68, H - 66);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("no image"))),
      "image/jpeg",
      0.92,
    ),
  );
}

export function CarouselMaker({
  photos,
  title,
  onlyFavourites = false,
  keepOrder = false,
  teamId,
  eventId,
}: {
  teamId?: string; // to write a caption (organisers)
  eventId?: string; // the photos are from this event
  photos: EventPhoto[];
  title: string;
  onlyFavourites?: boolean; // start with just the favourites, in given order
  keepOrder?: boolean; // start with all of them, in the order given
}) {
  // Favourites first, then the rest, up to 20 (or just the favourites, or
  // all of them as given).
  const [order, setOrder] = useState<string[]>(() =>
    (keepOrder
      ? photos
      : onlyFavourites
        ? photos.filter((p) => p.favourite)
        : [...photos].sort((a, b) => Number(b.favourite) - Number(a.favourite))
    )
      .slice(0, MAX)
      .map((p) => p.id),
  );
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [made, setMade] = useState<File[] | null>(null); // ready to share
  const [pos, setPos] = useState<Record<string, Pos>>({});
  const [editing, setEditing] = useState<string | null>(null); // double-clicked slide
  const [shape, setShape] = useState<Shape>("portrait");
  const [branded, setBranded] = useState(true); // WTF logo + website on slides
  const [ratios, setRatios] = useState<Record<string, number>>({}); // w / h, as loaded
  // Last slide: the next event of the same type (Kai, 11 Nov 2026).
  const [found, setNext] = useState<NextEvent | null>(null);
  const [withNext, setWithNext] = useState(true);
  const [nextPreview, setNextPreview] = useState<string | null>(null);
  // From the Photo Hub there's no event given: use the event most of the
  // chosen photos are from (Kai, 11 Nov 2026: "Where is it?").
  const counts = new Map<string, number>();
  for (const id of order) {
    const e = photos.find((p) => p.id === id)?.eventId;
    if (e) counts.set(e, (counts.get(e) ?? 0) + 1);
  }
  const fromEvent =
    eventId ?? [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  // A past Movie Challenge: its numbers just before the next-event slide
  // (Kai, 14 Dec 2026). Skipped when there are none.
  const [statsFound, setStats] = useState<(EventStats & { id: string }) | null>(
    null,
  );
  const [withStats, setWithStats] = useState(true);
  const [statsPreview, setStatsPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!fromEvent) return;
    let live = true;
    loadEventStats(createClient(), fromEvent)
      .then((st) => {
        if (live) setStats(st ? { ...st, id: fromEvent } : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [fromEvent]);
  const stats = statsFound && statsFound.id === fromEvent ? statsFound : null;
  useEffect(() => {
    if (!fromEvent) return;
    let live = true;
    loadNextEvent(createClient(), fromEvent)
      .then((n) => {
        if (live) setNext(n);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [fromEvent]);
  // Event title on the first photo (Kai, 19 Nov 2026), editable; empty
  // fields are left off.
  const [coverEvent, setCoverEvent] = useState<{
    id: string;
    title: string;
    date: string;
  } | null>(null);
  const [edited, setEdited] = useState<{ title?: string; date?: string }>({});
  // Caption saved with the slides to the Social Media Hub planner (Kai, 19 Nov
  // 2026: "save this + the caption of my choosing to social media scheduler").
  const [planCaption, setPlanCaption] = useState("");
  const [withTitle, setWithTitle] = useState(true);
  const [titleLayer, setTitleLayer] = useState<string | null>(null);
  useEffect(() => {
    if (!fromEvent) return;
    let live = true;
    loadCoverEvent(createClient(), fromEvent)
      .then((c) => {
        if (live && c) setCoverEvent({ id: fromEvent, ...c });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [fromEvent]);
  const coverBase =
    coverEvent && coverEvent.id === fromEvent ? coverEvent : null;
  const coverTitle = edited.title ?? coverBase?.title ?? "";
  const coverDate = edited.date ?? coverBase?.date ?? "";
  const cover =
    withTitle && (coverTitle.trim() || coverDate.trim())
      ? { title: coverTitle, date: coverDate }
      : null;
  // None of the chosen photos is from an event: no last slide.
  const next = fromEvent ? found : null;
  const setOne = (id: string, p: Pos) => {
    setPos((all) => ({ ...all, [id]: p }));
    setMade(null);
  };

  const byId = new Map(photos.map((p) => [p.id, p]));
  const chosen = order.map((id) => byId.get(id)).filter((p) => !!p);
  const slideH = heightFor(
    shape,
    chosen[0] ? (ratios[chosen[0].id] ?? null) : null,
  );

  // Each slide's height: the first slide's shape, or its own when mixed.
  const heightOf = (id: string) =>
    shape === "mixed" ? heightFor("mixed", ratios[id] ?? null) : slideH;

  const coverUrl = chosen[0]?.url ?? null;
  const hasStats = !!stats && withStats;
  const slideCount =
    chosen.length + (hasStats ? 1 : 0) + (next && withNext ? 1 : 0);
  // The Movie Challenge numbers slide on a canvas, `width` wide.
  async function drawStats(width: number) {
    await loadNextEventFonts();
    const logo = branded
      ? await loadImage("/brand/wtf-logo.png").catch(() => null)
      : null;
    const full = document.createElement("canvas");
    drawDaySummary(
      full,
      stats!.day,
      stats!.key,
      stats!.community,
      logo,
      true,
      slideH,
    );
    if (width >= W) return full;
    const small = document.createElement("canvas");
    small.width = width;
    small.height = Math.round((width * slideH) / W);
    small.getContext("2d")!.drawImage(full, 0, 0, small.width, small.height);
    return small;
  }
  // The next-event slide on a canvas, `width` wide (W for the real one).
  async function drawNext(width: number) {
    await loadNextEventFonts();
    const [photo, mark] = await Promise.all([
      coverUrl ? loadImage(coverUrl).catch(() => null) : null,
      branded ? loadImage("/brand/wtf-mark.png") : null,
    ]);
    const full = document.createElement("canvas");
    drawNextEvent(full, next!, W, slideH, photo, mark);
    if (width >= W) return full;
    const small = document.createElement("canvas");
    small.width = width;
    small.height = Math.round((width * slideH) / W);
    small.getContext("2d")!.drawImage(full, 0, 0, small.width, small.height);
    return small;
  }

  // The title as a clear layer over the first preview, drawn the same way as
  // the real slide.
  useEffect(() => {
    if (!cover) return;
    let live = true;
    loadNextEventFonts()
      .then(() => {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = slideH;
        drawCoverTitle(
          c.getContext("2d")!,
          W,
          slideH,
          cover.title,
          cover.date,
          branded,
        );
        if (live) setTitleLayer(c.toDataURL("image/png"));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [cover?.title, cover?.date, slideH, branded, !!cover]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hasStats) return;
    let live = true;
    drawStats(320)
      .then((c) => {
        if (live) setStatsPreview(c.toDataURL("image/jpeg", 0.85));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, hasStats, slideH, branded]);

  useEffect(() => {
    if (!next || !withNext) return;
    let live = true;
    drawNext(320)
      .then((c) => {
        if (live) setNextPreview(c.toDataURL("image/jpeg", 0.85));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // drawNext reads these; redraw when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, withNext, slideH, branded, coverUrl]);

  function toggle(id: string) {
    setNote("");
    setMade(null);
    setOrder((o) =>
      o.includes(id)
        ? o.filter((x) => x !== id)
        : o.length >= MAX
          ? o
          : [...o, id],
    );
  }

  async function build(): Promise<File[]> {
    const mark = branded ? await loadImage("/brand/wtf-mark.png") : null;
    if (cover) await loadNextEventFonts();
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const files: File[] = [];
    for (let i = 0; i < chosen.length; i++) {
      setBusy(`Making slide ${i + 1} of ${chosen.length}…`);
      const img = await loadImage(chosen[i].url);
      const blob = await renderSlide(
        img,
        mark,
        pos[chosen[i].id] ?? CENTRE,
        shape === "mixed"
          ? heightFor("mixed", img.naturalWidth / img.naturalHeight)
          : slideH,
        i === 0 ? cover : null,
      );
      files.push(
        new File([blob], `${slug}-${String(i + 1).padStart(2, "0")}.jpg`, {
          type: "image/jpeg",
        }),
      );
    }
    const toFile = async (c: HTMLCanvasElement) => {
      const blob = await new Promise<Blob>((resolve, reject) =>
        c.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("no image"))),
          "image/jpeg",
          0.92,
        ),
      );
      return new File(
        [blob],
        `${slug}-${String(files.length + 1).padStart(2, "0")}.jpg`,
        { type: "image/jpeg" },
      );
    };
    if (hasStats) {
      setBusy("Making the numbers slide…");
      files.push(await toFile(await drawStats(W)));
    }
    if (next && withNext) {
      setBusy("Making the next event slide…");
      files.push(await toFile(await drawNext(W)));
    }
    return files;
  }

  async function make() {
    setNote("");
    try {
      setMade(await build());
    } catch {
      setNote("Something went wrong making the slides. Try again?");
    } finally {
      setBusy("");
    }
  }

  // Straight from a tap: phones only open the share menu right after one.
  async function share() {
    if (!made) return;
    setNote("");
    try {
      await navigator.share({ files: made });
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setNote("Couldn't open sharing here. Use Download instead.");
    }
  }
  const canShare =
    !!made &&
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: made });

  async function downloadZip(given?: File[]) {
    setNote("");
    try {
      const files = given ?? made ?? (await build());
      setBusy("Saving…");
      await saveFiles(files);
    } catch {
      setNote("Something went wrong making the slides. Try again?");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mt-3">
      <PhotoPicker
        photos={photos}
        order={order}
        max={MAX}
        aspect={W / slideH}
        aspectOf={(id) => W / heightOf(id)}
        onOpen={setEditing}
        onRatio={(id, r) =>
          setRatios((all) => (all[id] === r ? all : { ...all, [id]: r }))
        }
        after={
          <>
            {hasStats && (
              <div>
                <div
                  className="overflow-hidden rounded-xl bg-navy shadow"
                  style={{ aspectRatio: `${W} / ${slideH}` }}
                >
                  {statsPreview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={statsPreview}
                      alt="The day in numbers"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <p className="mt-1 text-center text-xs text-stone-500">
                  {chosen.length + 1} · The day in numbers
                </p>
              </div>
            )}
            {next && withNext ? (
              <div>
                <div
                  className="overflow-hidden rounded-xl bg-navy shadow"
                  style={{ aspectRatio: `${W} / ${slideH}` }}
                >
                  {nextPreview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={nextPreview}
                      alt="Next event slide"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <p className="mt-1 text-center text-xs text-stone-500">
                  {chosen.length + (hasStats ? 2 : 1)} · Next event
                </p>
              </div>
            ) : null}
          </>
        }
        onToggle={toggle}
        onMove={(from, to) => {
          setMade(null);
          setOrder((o) => {
            const n = [...o];
            const [x] = n.splice(from, 1);
            n.splice(to, 0, x);
            return n;
          });
        }}
      />

      {chosen.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-stone-500">Shape:</span>
            {SHAPES.map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => {
                  setShape(sh.id);
                  setMade(null);
                }}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${shape === sh.id ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
              >
                {sh.label}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-1.5 text-xs text-stone-500">
              <input
                type="checkbox"
                checked={!branded}
                onChange={(e) => {
                  setBranded(!e.target.checked);
                  setMade(null);
                }}
              />
              No WTF logo
            </label>
          </div>
          {shape === "mixed" && (
            <p className="mt-1 text-xs text-stone-500">
              Each photo keeps its own shape (from 4:5 to wide). Facebook and
              WhatsApp show them like that; Instagram crops them all to the
              first photo&apos;s shape.
            </p>
          )}
          {coverBase && (
            <div className="mt-3 rounded-xl bg-white p-2.5 ring-1 ring-black/5">
              <label className="flex items-center gap-2 text-sm font-medium text-navy">
                <input
                  type="checkbox"
                  checked={withTitle}
                  onChange={(e) => {
                    setWithTitle(e.target.checked);
                    setMade(null);
                  }}
                />
                Event title on the first photo
              </label>
              {withTitle && (
                <div className="mt-2 grid gap-2 sm:grid-cols-[2fr_1fr]">
                  <input
                    value={coverTitle}
                    onChange={(e) => {
                      setEdited((x) => ({ ...x, title: e.target.value }));
                      setMade(null);
                    }}
                    placeholder="Title"
                    aria-label="Title"
                    className="min-w-0 rounded-lg px-2.5 py-1.5 text-sm ring-1 ring-stone-300"
                  />
                  <input
                    value={coverDate}
                    onChange={(e) => {
                      setEdited((x) => ({ ...x, date: e.target.value }));
                      setMade(null);
                    }}
                    placeholder="Date (optional)"
                    aria-label="Date"
                    className="min-w-0 rounded-lg px-2.5 py-1.5 text-sm ring-1 ring-stone-300"
                  />
                </div>
              )}
            </div>
          )}
          {(() => {
            const ep = editing ? byId.get(editing) : null;
            if (!ep) return null;
            const i = chosen.findIndex((c) => c.id === ep.id);
            return (
              <CropPanel
                photo={ep}
                pos={pos[ep.id] ?? CENTRE}
                onPos={(np) => setOne(ep.id, np)}
                onClose={() => setEditing(null)}
                branded={branded}
                overlay={i === 0 && cover ? titleLayer : null}
                aspect={W / heightOf(ep.id)}
              />
            );
          })()}
          {stats && (
            <label className="mt-2 flex items-start gap-2 text-sm text-stone-600">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={withStats}
                onChange={(e) => {
                  setWithStats(e.target.checked);
                  setMade(null);
                }}
              />
              <span>
                Add the day in numbers:{" "}
                <b className="font-semibold text-navy">
                  {stats.day.watched} watched
                  {stats.day.avg !== null
                    ? ` · ${stats.day.avg.toFixed(1)} impact`
                    : ""}
                </b>
              </span>
            </label>
          )}
          {next && (
            <label className="mt-2 flex items-start gap-2 text-sm text-stone-600">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={withNext}
                onChange={(e) => {
                  setWithNext(e.target.checked);
                  setMade(null);
                }}
              />
              <span>
                End with the next {next.typeName ?? "event like this"}:{" "}
                <b className="font-semibold text-navy">
                  {new Intl.DateTimeFormat("en-AU", {
                    timeZone: next.tz,
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  }).format(new Date(next.startsAt))}
                </b>
              </span>
            </label>
          )}
        </>
      )}

      {note && <p className="mt-2 text-sm text-red-700">{note}</p>}
      <div className="mt-3 flex gap-2">
        {made && canShare ? (
          <button
            type="button"
            onClick={share}
            className="flex-1 rounded-xl bg-pink px-4 py-2.5 font-semibold text-navy hover:bg-pink-strong"
          >
            Share {made.length} slide{made.length === 1 ? "" : "s"}
          </button>
        ) : (
          <button
            type="button"
            onClick={made ? () => downloadZip() : make}
            disabled={!chosen.length || !!busy}
            className="flex-1 rounded-xl bg-pink px-4 py-2.5 font-semibold text-navy hover:bg-pink-strong disabled:opacity-50"
          >
            {busy ||
              (made
                ? `Download ${made.length} slide${made.length === 1 ? "" : "s"}`
                : `Make ${slideCount} slide${slideCount === 1 ? "" : "s"}`)}
          </button>
        )}
        <button
          type="button"
          onClick={() => downloadZip()}
          disabled={!chosen.length || !!busy}
          className="rounded-xl px-3 py-2.5 text-sm font-semibold text-navy ring-1 ring-black/10 hover:bg-white disabled:opacity-50"
        >
          Download
        </button>
      </div>
      <p className="mt-1.5 text-xs text-stone-500">
        On your phone, Share opens Instagram or Facebook with every slide ready
        to post.
      </p>
      {teamId && chosen.length > 0 && (
        <CaptionWriter
          teamId={teamId}
          eventId={eventId}
          photos={chosen}
          onUse={setPlanCaption}
        />
      )}
      {teamId && chosen.length > 0 && (
        <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-black/5">
          <p className="text-sm font-semibold text-navy">
            Save to the social media planner
          </p>
          <p className="mt-0.5 text-xs text-stone-500">
            The slides and this caption go on the day you pick. Write your own,
            or tap &ldquo;Use this caption&rdquo; on one above.
          </p>
          <textarea
            value={planCaption}
            onChange={(e) => setPlanCaption(e.target.value)}
            rows={Math.min(12, Math.max(3, Math.ceil(planCaption.length / 55)))}
            placeholder="Caption (optional)"
            className="mt-2 w-full rounded-xl bg-white p-2 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
          />
          <div className="mt-1 flex justify-end">
            <SaveToPlanner
              teamId={teamId}
              caption={planCaption.trim() || undefined}
              note={
                coverTitle.trim()
                  ? `Carousel: ${coverTitle.trim()}`
                  : "Carousel"
              }
              platforms={["instagram"]}
              eventId={fromEvent ?? null}
              getImages={async () => {
                try {
                  const files = made ?? (await build());
                  setMade(files);
                  return files;
                } finally {
                  setBusy("");
                }
              }}
              className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Write a caption to post with the carousel, from what the photos show
// (their event types, tags, notes and dates).
export function CaptionWriter({
  teamId,
  eventId,
  photos,
  extra,
  onUse,
}: {
  teamId: string;
  eventId?: string;
  photos: EventPhoto[];
  extra?: string; // more to tell the writer (e.g. a monthly recap's events)
  onUse?: (caption: string) => void; // "Use this caption" (to save with slides)
}) {
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState<Set<"instagram" | "facebook">>(
    new Set(["instagram"]),
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<Record<string, string[]> | null>(null);
  const [round, setRound] = useState(0);

  function context() {
    const count = (xs: string[]) => {
      const m = new Map<string, number>();
      for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
      return [...m.entries()].map(([k, n]) => (n > 1 ? `${k} (${n})` : k));
    };
    const kinds = count(
      photos.flatMap((p) => (p.eventKind ? [p.eventKind] : [])),
    );
    const tags = count(
      photos.flatMap((p) =>
        p.tags.map((t) => PHOTO_TAGS.find((x) => x.id === t)?.label ?? t),
      ),
    );
    const notes = [
      ...new Set(photos.flatMap((p) => (p.caption ? [p.caption] : []))),
    ];
    const dates = [
      ...new Set(
        photos.flatMap((p) =>
          p.takenYear
            ? [
                `${p.takenMonth ? MONTH_NAMES[p.takenMonth - 1] + " " : ""}${p.takenYear}`,
              ]
            : [],
        ),
      ),
    ];
    return [
      `${photos.length} photos`,
      kinds.length ? `events: ${kinds.join(", ")}` : "",
      tags.length ? `showing: ${tags.join(", ")}` : "",
      notes.length ? `notes: ${notes.join("; ")}` : "",
      dates.length ? `taken: ${dates.join(", ")}` : "",
      extra ?? "",
    ]
      .filter(Boolean)
      .join(". ");
  }

  async function write() {
    setError("");
    setBusy(true);
    const { data, error: e } = await createClient().functions.invoke(
      "write-copy",
      {
        body: {
          purpose: "carousel",
          teamId,
          eventId,
          platforms: [...places],
          note,
          context: context(),
        },
      },
    );
    setBusy(false);
    let msg = data?.error as string | undefined;
    if (!msg && e && "context" in e) {
      try {
        msg = (await (e.context as Response).json()).error;
      } catch {}
    }
    if (e || msg)
      return setError(msg ?? "Couldn't write that. Please try again.");
    setOptions(data.options);
    setRound((r) => r + 1);
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-navy ring-1 ring-black/10 hover:bg-white"
      >
        Write caption
      </button>
    );

  return (
    <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-black/5">
      <div className="flex flex-wrap gap-1.5">
        {(["instagram", "facebook"] as const).map((pl) => {
          const on = places.has(pl);
          return (
            <button
              key={pl}
              type="button"
              onClick={() => {
                const n = new Set(places);
                if (on) n.delete(pl);
                else n.add(pl);
                setPlaces(n);
              }}
              className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
            >
              {pl === "instagram" ? "Instagram" : "Facebook"}
            </button>
          );
        })}
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="Anything to mention? (optional) e.g. our biggest coworking day yet"
        className="mt-2 w-full rounded-xl bg-white p-2 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
      />
      <button
        type="button"
        disabled={busy || places.size === 0}
        onClick={write}
        className="mt-2 w-full rounded-xl bg-pink px-4 py-2 text-sm font-semibold text-navy hover:bg-pink-strong disabled:opacity-60"
      >
        {busy ? "Writing…" : options ? "Write new options" : "Write it"}
      </button>
      {busy && <LanaWorking text="Lana is writing it…" className="mt-2" />}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {options &&
        (["instagram", "facebook"] as const)
          .filter((pl) => options[pl]?.length)
          .map((pl) => (
            <section key={`${pl}-${round}`} className="mt-3">
              <h3 className="mb-1.5 text-sm font-semibold">
                {pl === "instagram" ? "Instagram" : "Facebook"}
              </h3>
              <ul className="space-y-2">
                {options[pl].map((t, i) => (
                  <Option
                    key={i}
                    text={t}
                    onUse={onUse}
                    learn={{ teamId, platform: pl }}
                  />
                ))}
              </ul>
            </section>
          ))}
    </div>
  );
}

// One set of photos: the chosen ones first, in slide order (drag to
// reorder, tap to take out), then the rest, faded (tap to add).
export function PhotoPicker({
  photos,
  order,
  max,
  onToggle,
  onMove,
  aspect = 4 / 5,
  aspectOf,
  onOpen,
  onRatio,
  after,
}: {
  photos: EventPhoto[];
  order: string[];
  max: number;
  onToggle: (id: string) => void;
  onMove: (from: number, to: number) => void;
  aspect?: number;
  // Carousel maker (Kai, 10 Dec 2026: "Ditch the bottom preview make the top
  // one much bigger"): chosen slides drawn big in their slide shape; a tap
  // opens zoom and crop (onOpen) and the small × takes the photo out.
  aspectOf?: (id: string) => number;
  onOpen?: (id: string) => void;
  onRatio?: (id: string, r: number) => void;
  after?: ReactNode;
}) {
  const big = !!onOpen;
  const [arranging, setArranging] = useState(false);
  // Live reorder (Kai, 19 Nov 2026: "Need a better way of reordering photos"):
  // while dragging, the other photos shuffle out of the way so you see the
  // order you'll get; the dragged one stays as a faded gap where it'll land.
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false); // moved past a tap
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const last = useRef<number | null>(null); // stops flip-flopping between two
  const byId = new Map(photos.map((p) => [p.id, p]));
  const chosen = order.map((id) => byId.get(id)).filter((p) => !!p);
  const rest = photos.filter((p) => !order.includes(p.id));
  const shown =
    dragging && from !== null && over !== null && over !== from
      ? (() => {
          const n = [...chosen];
          const [x] = n.splice(from, 1);
          n.splice(over, 0, x);
          return n;
        })()
      : chosen;
  const dragId = from !== null ? chosen[from]?.id : null;

  const indexAt = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const i = (el as HTMLElement).dataset?.slide;
      if (i !== undefined) return Number(i);
    }
    return null;
  };
  const end = () => {
    setFrom(null);
    setOver(null);
    setDragging(false);
    start.current = null;
    last.current = null;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-xs font-medium text-stone-500">
          {big
            ? `Drag to reorder, tap a slide to zoom and crop, × to take it out (up to ${max}).`
            : `Tap to add or take out, hold and drag to reorder (up to ${max}).`}{" "}
          {chosen.length} chosen.
        </p>
        {chosen.length > 1 && (
          <button
            type="button"
            onClick={() => setArranging(true)}
            className="ml-auto rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white"
          >
            Arrange slides
          </button>
        )}
      </div>
      {arranging && (
        <SlideArranger
          items={chosen.map((p) => ({ id: p.id, src: p.thumb ?? p.url }))}
          onMove={onMove}
          onClose={() => setArranging(false)}
          aspect={aspect}
        />
      )}
      <div
        className={`mt-1.5 grid ${
          big
            ? "grid-cols-2 items-start gap-3 sm:grid-cols-3"
            : "grid-cols-5 gap-1.5 sm:grid-cols-6"
        }`}
      >
        {shown.map((p, i) => (
          <div
            key={p.id}
            data-slide={i}
            role="button"
            aria-label={`Slide ${i + 1}: drag to move, tap to take out`}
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
              if (
                !st.moved &&
                Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6
              ) {
                st.moved = true;
                setDragging(true);
              }
              if (!st.moved) return;
              const at = indexAt(e.clientX, e.clientY);
              if (at === null || at === over) return;
              // Hovering the tile that just moved out of the way: wait until
              // the pointer leaves it, so two tiles don't swap back and forth.
              if (at === last.current) return;
              last.current = over;
              setOver(at);
            }}
            onPointerUp={() => {
              const st = start.current;
              if (st && !st.moved) (onOpen ?? onToggle)(p.id);
              else if (from !== null && over !== null && over !== from)
                onMove(from, over);
              end();
            }}
            onPointerCancel={end}
            style={{
              touchAction: "none",
              aspectRatio: big ? (aspectOf?.(p.id) ?? aspect) : 1,
            }}
            className={`relative cursor-grab select-none overflow-hidden ring-2 transition-all duration-150 active:cursor-grabbing ${
              big ? "rounded-xl bg-stone-100 shadow" : "rounded-lg"
            } ${
              dragging && p.id === dragId
                ? "scale-95 opacity-50 ring-navy ring-offset-2"
                : "ring-pink"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
            <img
              src={p.thumb ?? p.url}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const im = e.currentTarget;
                if (onRatio && im.naturalHeight)
                  onRatio(p.id, im.naturalWidth / im.naturalHeight);
              }}
              className="pointer-events-none h-full w-full object-cover"
            />
            <span
              className={`pointer-events-none absolute right-1 top-1 flex items-center justify-center rounded-full bg-pink px-1 font-bold text-navy ${
                big ? "h-7 min-w-7 text-sm" : "h-5 min-w-5 text-[11px]"
              }`}
            >
              {i + 1}
            </span>
            {big && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onToggle(p.id)}
                aria-label="Take this photo out"
                title="Take out"
                className="absolute left-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-navy/70 text-sm text-white hover:bg-navy"
              >
                ×
              </button>
            )}
          </div>
        ))}
        {after}
      </div>
      {big && rest.length > 0 && (
        <p className="mt-4 text-xs font-medium text-stone-500">Add more</p>
      )}
      <div className={"mt-1.5 grid grid-cols-5 gap-1.5 sm:grid-cols-6"}>
        {rest.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onToggle(p.id)}
            disabled={chosen.length >= max}
            className="relative aspect-square overflow-hidden rounded-lg opacity-50 ring-2 ring-transparent hover:opacity-80"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
            <img
              src={p.thumb ?? p.url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
            {p.favourite && (
              <span className="absolute bottom-0.5 left-0.5 text-[10px]">
                ⭐
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// Double-click a slide (Kai, 19 Nov 2026: "double click to zoom/crop doesn't"
// work; the panel had never been drawn): a bigger copy to drag, with a zoom
// slider. Its own overlay, since the maker may already sit inside a Sheet.
function CropPanel({
  photo,
  pos,
  onPos,
  onClose,
  branded,
  overlay,
  aspect,
}: {
  photo: EventPhoto;
  pos: Pos;
  onPos: (p: Pos) => void;
  onClose: () => void;
  branded: boolean;
  overlay: string | null;
  aspect: number;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const z = pos.z ?? 1;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-navy/60 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-2 flex items-baseline justify-between">
          <p className="font-semibold text-navy">Zoom and crop</p>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-stone-500 hover:text-navy"
          >
            Done
          </button>
        </div>
        <SlideFrame
          photo={photo}
          pos={pos}
          onPos={onPos}
          className="rounded-xl"
          branded={branded}
          overlay={overlay}
          aspect={aspect}
        />
        <label className="mt-3 flex items-center gap-3 text-sm text-stone-600">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={z}
            onChange={(e) => onPos({ ...pos, z: Number(e.target.value) })}
            className="flex-1 accent-pink"
          />
        </label>
        <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
          <span>Drag the photo to choose what shows.</span>
          <button
            type="button"
            onClick={() => onPos(CENTRE)}
            className="hover:text-navy hover:underline"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}

// One slide at 4:5, as it'll come out: drag to move the photo in the frame.
// Zoom (pos.z) scales around the same point the canvas uses, so it matches.
function SlideFrame({
  photo,
  pos,
  onPos,
  onDoubleClick,
  className = "",
  small = false,
  branded = true,
  aspect,
  onRatio,
  overlay = null,
}: {
  overlay?: string | null; // a clear image laid over the photo (title)
  branded?: boolean;
  aspect: number; // width / height of the slide
  onRatio?: (r: number) => void; // the photo's own shape, once loaded
  photo: EventPhoto;
  pos: Pos;
  onPos: (p: Pos) => void;
  onDoubleClick?: () => void;
  className?: string;
  small?: boolean;
}) {
  const drag = useRef<{ x: number; y: number } | null>(null);
  const z = pos.z ?? 1;
  return (
    <div
      style={{ aspectRatio: aspect }}
      className={`relative cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const img = e.currentTarget.querySelector("img");
        if (!d || !img?.naturalWidth) return;
        const box = e.currentTarget.getBoundingClientRect();
        const s =
          Math.max(
            box.width / img.naturalWidth,
            box.height / img.naturalHeight,
          ) * z;
        const overX = img.naturalWidth * s - box.width;
        const overY = img.naturalHeight * s - box.height;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        drag.current = { x: e.clientX, y: e.clientY };
        const clamp = (n: number) => Math.min(1, Math.max(0, n));
        onPos({
          z,
          x: overX > 0.5 ? clamp(pos.x - dx / overX) : 0.5,
          y: overY > 0.5 ? clamp(pos.y - dy / overY) : 0.5,
        });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={onDoubleClick}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
      <img
        src={photo.url}
        alt=""
        draggable={false}
        onLoad={(e) =>
          onRatio?.(
            e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
          )
        }
        style={{
          objectPosition: `${pos.x * 100}% ${pos.y * 100}%`,
          transform: z !== 1 ? `scale(${z})` : undefined,
          transformOrigin: `${pos.x * 100}% ${pos.y * 100}%`,
        }}
        className="pointer-events-none h-full w-full object-cover"
      />
      {overlay && (
        // eslint-disable-next-line @next/next/no-img-element -- drawn layer
        <img
          src={overlay}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      {branded && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- static logo */}
          <img
            src="/brand/wtf-mark.png"
            alt=""
            className="absolute right-[4%] top-[3.3%] h-[5.3%] w-auto drop-shadow"
          />
          <span
            className={`absolute bottom-[4%] left-[6.3%] font-medium text-white drop-shadow ${small ? "text-[5px] sm:text-[5.5px]" : "text-[9px]"}`}
          >
            {URL_TEXT}
          </span>
        </>
      )}
    </div>
  );
}
