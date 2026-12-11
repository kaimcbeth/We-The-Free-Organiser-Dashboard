"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/sheet";
import { SaveToPlanner } from "@/components/save-to-planner";
import type { GraphicEvent } from "@/components/graphic-maker";
import { grain, loadPosterFonts } from "@/components/graphic-poster";
import { fmt, place, shortTitle } from "@/components/graphic-photo-styles";
import {
  DISPLAY,
  NAVY,
  PINK,
  YELLOW,
  bodyFont,
  loadImage,
} from "@/components/recap-maker";

// Time change post (Kai, 11 Dec 2026: "a graphic generator for general time
// changes for events"). Pick the new day and times; the graphic shows the old
// time crossed out and the new one big. Nothing is saved to the event: the
// listing on activism.wtf is where the time really lives.

const SIZES = {
  post: { label: "Post", w: 1080, h: 1350 },
  story: { label: "Story", w: 1080, h: 1920 },
} as const;
type Size = keyof typeof SIZES;

export type Change = "time" | "date" | "both" | "none";

export type TimeTexts = {
  kicker: string;
  word: string;
  heading: string;
  was: string;
  now: string;
  place: string;
  line: string;
};

// The day and time as the event's team sees them.
function partsIn(iso: string, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}

// "18:30" → "6:30pm", "19:00" → "7pm".
export function niceTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return "";
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${suffix}`;
}

// "7pm", "7–9pm", "11am–1pm".
export function niceRange(start: string, end: string) {
  const a = niceTime(start);
  if (!end) return a;
  const b = niceTime(end);
  if (!b || b === a) return a;
  const same = a.slice(-2) === b.slice(-2);
  return `${same ? a.slice(0, -2) : a}–${b}`;
}

// "2026-12-13" → "Sun 13 Dec".
export function niceDay(day: string) {
  const [y, mo, d] = day.split("-").map(Number);
  if (!y || !mo || !d) return "";
  return fmt(new Date(Date.UTC(y, mo - 1, d, 12)).toISOString(), "UTC", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export type When = { day: string; start: string; end: string };

export function changeOf(was: When, now: When): Change {
  const dayMoved = was.day !== now.day;
  const timeMoved = was.start !== now.start || was.end !== now.end;
  return dayMoved && timeMoved
    ? "both"
    : dayMoved
      ? "date"
      : timeMoved
        ? "time"
        : "none";
}

const WORD: Record<Change, string> = {
  time: "NEW TIME",
  date: "NEW DATE",
  both: "NEW DATE + TIME",
  none: "NEW TIME",
};

function lineFor(c: Change) {
  if (c === "date" || c === "both")
    return "Same place, new day. Hope you can still make it!";
  return "Same place, new time. See you there!";
}

const whenText = (w: When) =>
  [niceDay(w.day), niceRange(w.start, w.end)].filter(Boolean).join(" · ");

export function timeDefaults(e: GraphicEvent, was: When, now: When): TimeTexts {
  const movie = /movie challenge|3mmc/i.test(e.title);
  const c = changeOf(was, now);
  return {
    kicker: c === "date" || c === "both" ? "Date change" : "Time change",
    word: WORD[c],
    heading: movie
      ? "3 Minute Movie Challenge"
      : shortTitle(e.title, e.community),
    was: whenText(was),
    now: whenText(now),
    place: place(e),
    line: lineFor(c),
  };
}

// Words onto lines that fit the width (at most `max` lines).
function lines(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  max: number,
) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out.length > max ? null : out;
}

// Biggest size (down to `min`) at which the text fits in `max` lines.
function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  max: number,
  size: number,
  min: number,
  font: (s: number) => string,
) {
  let s = size;
  ctx.font = font(s);
  let out = lines(ctx, text, width, max);
  while (!out && s > min) {
    s -= 4;
    ctx.font = font(s);
    out = lines(ctx, text, width, max);
  }
  return { size: s, lines: out ?? [text] };
}

function measureFits(
  ctx: CanvasRenderingContext2D,
  f: { size: number; lines: string[] },
  width: number,
) {
  if (f.lines.length !== 1) return false;
  ctx.font = `${f.size}px ${DISPLAY}`;
  return ctx.measureText(f.lines[0]).width <= width;
}

// Each part on its own line, all at the biggest size where every one fits.
function fitSplit(
  ctx: CanvasRenderingContext2D,
  parts: string[],
  width: number,
  size: number,
  min: number,
  font: (s: number) => string,
) {
  let s = size;
  const widest = () => {
    ctx.font = font(s);
    return Math.max(...parts.map((p) => ctx.measureText(p).width));
  };
  while (s > min && widest() > width) s -= 4;
  return { size: s, lines: parts };
}

// A yellow clock with an arrow going round it.
function drawClock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
) {
  const r = s * 0.42;
  ctx.save();
  ctx.strokeStyle = YELLOW;
  ctx.lineCap = "round";
  ctx.lineWidth = s * 0.07;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI * 0.35, Math.PI * 1.45);
  ctx.stroke();
  // Arrow head at the open end of the ring.
  const a = -Math.PI * 0.35;
  const ax = x + Math.cos(a) * r;
  const ay = y + Math.sin(a) * r;
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.moveTo(ax + s * 0.13, ay - s * 0.02);
  ctx.lineTo(ax - s * 0.06, ay - s * 0.13);
  ctx.lineTo(ax - s * 0.03, ay + s * 0.1);
  ctx.closePath();
  ctx.fill();
  // Hands.
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - r * 0.6);
  ctx.moveTo(x, y);
  ctx.lineTo(x + r * 0.45, y + r * 0.2);
  ctx.stroke();
  ctx.fillStyle = PINK;
  ctx.beginPath();
  ctx.arc(x, y, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawTimeChange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: TimeTexts,
  mark: HTMLImageElement | null,
) {
  const body = bodyFont();
  const m = 80;
  const story = h > 1500;
  const width = w - m * 2;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h);
  const glow = ctx.createRadialGradient(w, 0, 0, w, 0, w * 0.9);
  glow.addColorStop(0, `${YELLOW}30`);
  glow.addColorStop(1, `${YELLOW}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  const glow2 = ctx.createRadialGradient(0, h, 0, 0, h, w * 0.8);
  glow2.addColorStop(0, `${PINK}26`);
  glow2.addColorStop(1, `${PINK}00`);
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  if (mark) {
    const mh = 76;
    const mw = (mark.naturalWidth / mark.naturalHeight) * mh;
    ctx.drawImage(mark, w - m - mw, m - 8, mw, mh);
  }

  // Measure everything, then centre the block.
  const iconS = story ? 200 : 160;
  const word = fitLines(
    ctx,
    t.word,
    width,
    2,
    story ? 140 : 124,
    56,
    (s) => `${s}px ${DISPLAY}`,
  );
  const head = fitLines(
    ctx,
    t.heading,
    width,
    2,
    story ? 64 : 56,
    32,
    (s) => `${s}px ${DISPLAY}`,
  );
  const wasSize = story ? 46 : 42;
  // The new time on one line if it fits big, else day over time.
  const nowFont = (s: number) => `${s}px ${DISPLAY}`;
  const oneLine = fitLines(
    ctx,
    t.now,
    width - 64,
    1,
    story ? 110 : 96,
    story ? 110 : 96,
    nowFont,
  );
  const split = t.now.split(" · ").filter(Boolean);
  const now =
    measureFits(ctx, oneLine, width - 64) || split.length < 2
      ? oneLine.lines.length === 1
        ? oneLine
        : fitLines(ctx, t.now, width - 64, 2, story ? 96 : 84, 40, nowFont)
      : fitSplit(ctx, split, width - 64, story ? 110 : 96, 40, nowFont);
  const lineSize = story ? 40 : 36;
  ctx.font = `600 ${lineSize}px ${body}`;
  const said = t.line ? (lines(ctx, t.line, width, 3) ?? [t.line]) : [];
  const placeSize = story ? 40 : 36;

  const nowBox = now.lines.length * now.size * 1.05 + 70;
  const parts =
    iconS +
    36 +
    (t.kicker ? 58 : 0) +
    word.lines.length * word.size * 0.98 +
    36 +
    head.lines.length * head.size * 1.06 +
    (t.was ? 56 + 30 + wasSize : 0) +
    30 +
    nowBox +
    (t.place ? 40 + placeSize : 0) +
    (said.length ? 50 + said.length * lineSize * 1.3 : 0);
  let y = Math.max(m + 90, (h - parts) / 2);

  drawClock(ctx, m + iconS * 0.45, y + iconS * 0.5, iconS);
  y += iconS + 36;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (t.kicker) {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = `800 34px ${body}`;
    ctx.letterSpacing = "5px";
    ctx.fillText(t.kicker.toUpperCase(), m, y);
    ctx.letterSpacing = "0px";
    y += 58;
  }

  ctx.fillStyle = PINK;
  ctx.font = `${word.size}px ${DISPLAY}`;
  for (const l of word.lines) {
    y += word.size * 0.9;
    ctx.fillText(l, m, y);
    y += word.size * 0.08;
  }
  y += 36;

  ctx.fillStyle = "#ffffff";
  ctx.font = `${head.size}px ${DISPLAY}`;
  for (const l of head.lines) {
    y += head.size * 1.02;
    ctx.fillText(l, m, y, width);
  }

  // The old time, crossed out.
  if (t.was) {
    y += 56;
    ctx.font = `800 26px ${body}`;
    ctx.letterSpacing = "4px";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("WAS", m, y);
    ctx.letterSpacing = "0px";
    y += 30 + wasSize * 0.85;
    ctx.font = `700 ${wasSize}px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    const tw = Math.min(ctx.measureText(t.was).width, width);
    ctx.fillText(t.was, m, y, width);
    ctx.strokeStyle = `${PINK}d0`;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(m - 6, y - wasSize * 0.32);
    ctx.lineTo(m + tw + 6, y - wasSize * 0.32);
    ctx.stroke();
    y += wasSize * 0.15;
  }

  // The new time, big, in a yellow box.
  y += 30;
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(m, y, width, nowBox, 26);
  ctx.stroke();
  ctx.fillStyle = NAVY;
  const tag = "NOW";
  ctx.font = `800 26px ${body}`;
  ctx.letterSpacing = "4px";
  const tagW = ctx.measureText(tag).width + 28;
  ctx.fillRect(m + 30, y - 16, tagW, 32);
  ctx.fillStyle = YELLOW;
  ctx.fillText(tag, m + 44, y + 9);
  ctx.letterSpacing = "0px";
  ctx.font = `${now.size}px ${DISPLAY}`;
  let ny = y + 36;
  for (const l of now.lines) {
    ny += now.size * 0.95;
    ctx.fillText(l, m + 32, ny, width - 64);
    ny += now.size * 0.1;
  }
  y += nowBox;

  if (t.place) {
    y += 40 + placeSize * 0.85;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `700 ${placeSize}px ${body}`;
    ctx.fillText(t.place, m, y, width);
  }

  if (said.length) {
    y += 50;
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = `600 ${lineSize}px ${body}`;
    for (const l of said) {
      y += lineSize * 1.1;
      ctx.fillText(l, m, y);
      y += lineSize * 0.2;
    }
  }
}

// The message for the chats.
export function timeMessage(t: TimeTexts, was: When, now: When) {
  const c = changeOf(was, now);
  const name = t.heading;
  const nowTime = niceRange(now.start, now.end);
  const wasTime = niceRange(was.start, was.end);
  const first =
    c === "time"
      ? `⏰ Time change: ${name} now starts at ${nowTime} instead of ${wasTime}.`
      : c === "date"
        ? `📅 Date change: ${name} is now on ${niceDay(now.day)} instead of ${niceDay(was.day)}.`
        : c === "both"
          ? `📅 Date and time change: ${name} is now on ${niceDay(now.day)} at ${nowTime} (it was ${niceDay(was.day)} at ${wasTime}).`
          : `⏰ Heads up: ${name} is on ${t.now}.`;
  return [first, t.place ? `Same place: ${t.place}.` : "", t.line]
    .filter(Boolean)
    .join("\n");
}

export function TimeChangeMaker({
  event,
  tz,
  planDay,
  label = "Time change",
  className = "text-xs font-medium text-pink-ink hover:underline",
}: {
  event: GraphicEvent & { teamId: string };
  tz: string;
  planDay?: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      {open && (
        <Maker
          event={event}
          tz={tz}
          planDay={planDay}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Maker({
  event,
  tz,
  planDay,
  onClose,
}: {
  event: GraphicEvent & { teamId: string };
  tz: string;
  planDay?: string;
  onClose: () => void;
}) {
  const [was] = useState<When>(() => {
    const s = partsIn(event.startsAt, tz);
    const e = event.endsAt ? partsIn(event.endsAt, tz) : null;
    return { day: s.day, start: s.time, end: e?.time ?? "" };
  });
  const [now, setNow] = useState<When>(was);
  const [size, setSize] = useState<Size>("post");
  const [texts, setTexts] = useState<TimeTexts>(() =>
    timeDefaults(event, was, was),
  );
  const [touched, setTouched] = useState<Set<keyof TimeTexts>>(new Set());
  const [mark, setMark] = useState<HTMLImageElement | null>(null);
  const [fonts, setFonts] = useState(0);
  const [msg, setMsg] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    loadPosterFonts()?.then(() => live && setFonts((n) => n + 1));
    loadImage("/brand/wtf-mark.png")
      .then((img) => live && setMark(img))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const { w, h } = SIZES[size];
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    drawTimeChange(ctx, w, h, texts, mark);
  }, [w, h, texts, mark, fonts]);

  // A new day or time redoes the words that depend on it, keeping anything
  // the organiser typed by hand.
  function changeWhen(next: When) {
    setNow(next);
    const d = timeDefaults(event, was, next);
    setTexts((cur) => {
      const out = { ...d };
      for (const k of touched) out[k] = cur[k];
      return out;
    });
  }
  function edit(key: keyof TimeTexts, value: string) {
    setTexts({ ...texts, [key]: value });
    setTouched(new Set(touched).add(key));
  }

  const change = changeOf(was, now);
  const blob = () =>
    new Promise<Blob | null>((r) => canvas.current?.toBlob(r, "image/png"));
  const fileName = `${change === "date" || change === "both" ? "date" : "time"}-change-${size}.png`;
  const text = timeMessage(texts, was, now);

  async function share() {
    setMsg("");
    const b = await blob();
    if (!b) return;
    const file = new File([b], fileName, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.clipboard.writeText(text).catch(() => {});
      await navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = fileName;
    a.click();
  }
  async function copyImage() {
    try {
      const png = blob().then((b) => {
        if (!b) throw new Error("no image");
        return b;
      });
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png }),
      ]);
      setMsg("Copied the image.");
    } catch {
      setMsg("Couldn't copy. Use Share or download instead.");
    }
  }
  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Copied the message.");
    } catch {
      setMsg("Couldn't copy the message.");
    }
  }

  const input =
    "mt-1 block w-full rounded-lg bg-white px-2.5 py-1.5 text-sm text-navy ring-1 ring-stone-300";
  const btn =
    "rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10";
  const chip = (on: boolean) =>
    `rounded-full px-3 py-1 text-sm font-medium ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`;
  const field = (key: keyof TimeTexts, label: string, multi = false) => (
    <label className="block text-xs font-medium text-stone-600">
      {label}
      {multi ? (
        <textarea
          rows={2}
          value={texts[key]}
          onChange={(e) => edit(key, e.target.value)}
          className={input}
        />
      ) : (
        <input
          value={texts[key]}
          onChange={(e) => edit(key, e.target.value)}
          className={input}
        />
      )}
    </label>
  );

  return (
    <Sheet title="Time change" onClose={onClose}>
      <p className="text-sm text-stone-600">
        Was {whenText(was)}. What&apos;s the new time?
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <label className="block text-xs font-medium text-stone-600">
          Day
          <input
            type="date"
            value={now.day}
            onChange={(e) =>
              e.target.value && changeWhen({ ...now, day: e.target.value })
            }
            className={input}
          />
        </label>
        <label className="block text-xs font-medium text-stone-600">
          Starts
          <input
            type="time"
            value={now.start}
            onChange={(e) =>
              e.target.value && changeWhen({ ...now, start: e.target.value })
            }
            className={input}
            autoFocus
          />
        </label>
        <label className="block text-xs font-medium text-stone-600">
          Ends (optional)
          <input
            type="time"
            value={now.end}
            onChange={(e) => changeWhen({ ...now, end: e.target.value })}
            className={input}
          />
        </label>
      </div>
      {change === "none" && (
        <p className="mt-1.5 text-xs text-stone-500">
          Change the day or time above and the graphic follows.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {(Object.keys(SIZES) as Size[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSize(s)}
            className={chip(size === s)}
          >
            {SIZES[s].label}
          </button>
        ))}
      </div>
      <canvas
        ref={canvas}
        width={w}
        height={h}
        className="mx-auto mt-3 block w-full max-w-xs rounded-xl shadow-sm ring-1 ring-black/10"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={share}
          className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
        >
          Share or download
        </button>
        <button type="button" onClick={copyImage} className={btn}>
          Copy image
        </button>
        <button type="button" onClick={copyText} className={btn}>
          Copy message
        </button>
        <SaveToPlanner
          teamId={event.teamId}
          tz={tz}
          day={planDay}
          note={`${change === "date" || change === "both" ? "Date" : "Time"} change: ${texts.heading}`}
          caption={text}
          platforms={[size === "story" ? "story" : "whatsapp"]}
          getImage={blob}
          className={btn}
        />
      </div>
      {msg && <p className="mt-2 text-sm text-stone-600">{msg}</p>}
      <div className="mt-3 rounded-xl bg-stone-50 p-3 text-sm whitespace-pre-line text-stone-700 ring-1 ring-stone-200">
        {text}
      </div>
      <p className="mt-2 text-xs text-stone-500">
        Change the time on activism.wtf too, so the listing, the Hub and
        reminders all match.
      </p>

      <div className="mt-4 space-y-3">
        {field("kicker", "Small line")}
        {field("word", "Big word")}
        {field("heading", "Event")}
        {field("was", "Old time (crossed out)")}
        {field("now", "New time")}
        {field("place", "Place")}
        {field("line", "Last line", true)}
        <button
          type="button"
          onClick={() => {
            setTouched(new Set());
            setTexts(timeDefaults(event, was, now));
          }}
          className="text-xs text-stone-500 hover:text-navy hover:underline"
        >
          Put the original words back
        </button>
      </div>
    </Sheet>
  );
}
