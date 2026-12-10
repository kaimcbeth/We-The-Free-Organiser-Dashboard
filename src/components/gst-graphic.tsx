"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { grain, loadPosterFonts } from "@/components/graphic-poster";
import { USUAL, drawMeeting, timesFor } from "@/components/meeting-planner";
import {
  DISPLAY,
  H,
  NAVY,
  PINK,
  W,
  YELLOW,
  bodyFont,
  loadImage,
  logo,
  wrap,
} from "@/components/recap-maker";
import type { Agenda } from "@/lib/gst-meetings";

// Promo graphics from a GST meeting's agenda (Kai, 10 Dec 2026: "I can
// generate promo graphics based on it"). Three 4:5 posts: the agenda, the
// highlights, and the time round the world (the meeting planner's drawing).

const CYAN = "#2fd9df";
type Layout = "agenda" | "highlights" | "times";
const LAYOUTS: [Layout, string][] = [
  ["agenda", "Agenda"],
  ["highlights", "Highlights"],
  ["times", "Times round the world"],
];

// "Tuesday 15 December · 1:00 PM UTC": the team is everywhere, so the posts
// use UTC and the times graphic shows each place.
export function utcLine(at: number) {
  const d = new Date(at);
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(d)
    .replace(",", "");
  const time = new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(d)
    .toUpperCase();
  return { day, time: `${time} UTC` };
}

type Draw = {
  kicker: string;
  title: string;
  agenda: Agenda;
  at: number;
  foot: string;
  mark: HTMLImageElement | null;
};

function header(ctx: CanvasRenderingContext2D, d: Draw, big: string) {
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.9, 120, 0, W * 0.9, 120, 700);
  g.addColorStop(0, "rgba(139,92,246,0.35)");
  g.addColorStop(1, "rgba(139,92,246,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  grain(ctx, W, H);
  logo(ctx, d.mark);
  const x = 72;
  const width = W - 2 * x;
  const font = bodyFont();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = `800 30px ${font}`;
  ctx.letterSpacing = "6px";
  ctx.fillStyle = PINK;
  ctx.fillText(d.kicker.toUpperCase(), x, 160);
  ctx.letterSpacing = "0px";
  let size = 84;
  let lines: string[] = [];
  for (; size >= 48; size -= 4) {
    ctx.font = `${size}px ${DISPLAY}`;
    lines = wrap(ctx, big.toUpperCase(), width - 110, 3);
    if (!lines.some((l) => l.endsWith("…"))) break;
  }
  ctx.fillStyle = "#ffffff";
  let y = 180;
  for (const l of lines) {
    y += size * 1.02;
    ctx.fillText(l, x - 3, y);
  }
  // Date and time (UTC) in yellow.
  const { day, time } = utcLine(d.at);
  y += 64;
  ctx.font = `800 38px ${font}`;
  ctx.fillStyle = YELLOW;
  ctx.fillText(`${day} · ${time}`, x, y);
  return { x, width, font, y };
}

function footer(ctx: CanvasRenderingContext2D, d: Draw, x: number, w: number) {
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(x, H - 130, w, 2);
  ctx.font = `700 30px ${bodyFont()}`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.fillText(wrap(ctx, d.foot, w, 1)[0], x, H - 76);
}

export function drawAgenda(ctx: CanvasRenderingContext2D, d: Draw) {
  const { x, width, font, y } = header(ctx, d, d.title);
  const items = d.agenda.items.slice(0, 9);
  const top = y + 60;
  const bottom = H - 170;
  const rowH = Math.min(118, (bottom - top) / Math.max(1, items.length));
  const titleSize = Math.min(40, rowH * 0.42);
  const subSize = Math.round(Math.min(24, rowH * 0.24));
  const r = Math.min(26, rowH * 0.28);
  items.forEach((it, i) => {
    const ry = top + i * rowH;
    if (i) {
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(x, ry - 6, width, 2);
    }
    const base = ry + rowH * 0.42;
    // Number in a pink circle.
    ctx.fillStyle = PINK;
    ctx.beginPath();
    ctx.arc(x + r, base - titleSize * 0.34, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.font = `800 ${Math.round(r * 1.1)}px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), x + r, base - titleSize * 0.34 + r * 0.38);
    ctx.textAlign = "left";
    const tx = x + r * 2 + 24;
    // Length on the right in cyan.
    const len = it.length || (it.minutes ? `${it.minutes} min` : "");
    ctx.font = `700 ${subSize}px ${font}`;
    const lw = len ? ctx.measureText(len).width + 20 : 0;
    if (len) {
      ctx.fillStyle = CYAN;
      ctx.textAlign = "right";
      ctx.fillText(len, x + width, base);
      ctx.textAlign = "left";
    }
    ctx.font = `800 ${titleSize}px ${font}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(wrap(ctx, it.title, x + width - lw - tx, 1)[0], tx, base);
    if (it.who) {
      ctx.font = `600 ${subSize}px ${font}`;
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.fillText(
        wrap(ctx, it.who, x + width - tx, 1)[0],
        tx,
        base + subSize * 1.45,
      );
    }
  });
  footer(ctx, d, x, width);
}

export function drawHighlights(ctx: CanvasRenderingContext2D, d: Draw) {
  const { x, width, font, y } = header(ctx, d, "On the agenda");
  ctx.font = `700 30px ${font}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(wrap(ctx, d.title, width, 1)[0], x, y + 52);
  const lines = (
    d.agenda.highlights.length
      ? d.agenda.highlights
      : d.agenda.items.map((i) => i.title)
  ).slice(0, 5);
  const top = y + 110;
  const bottom = H - 170;
  const gap = 22;
  const cardH = Math.min(
    150,
    (bottom - top - gap * (lines.length - 1)) / Math.max(1, lines.length),
  );
  const colours = [PINK, CYAN, YELLOW, PINK, CYAN];
  lines.forEach((l, i) => {
    const cy = top + i * (cardH + gap);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath();
    ctx.roundRect(x, cy, width, cardH, 24);
    ctx.fill();
    ctx.fillStyle = colours[i];
    ctx.beginPath();
    ctx.roundRect(x, cy, 14, cardH, [24, 0, 0, 24]);
    ctx.fill();
    let size = Math.min(46, cardH * 0.36);
    let rows: string[] = [];
    for (; size >= 26; size -= 2) {
      ctx.font = `800 ${size}px ${font}`;
      rows = wrap(ctx, l, width - 80, 2);
      if (!rows.some((r) => r.endsWith("…"))) break;
    }
    ctx.fillStyle = "#ffffff";
    const h = rows.length * size * 1.15;
    rows.forEach((r, j) =>
      ctx.fillText(
        r,
        x + 48,
        cy + (cardH - h) / 2 + size * 0.9 + j * size * 1.15,
      ),
    );
  });
  footer(ctx, d, x, width);
}

export function GstGraphic({
  agenda,
  title,
  startsAt,
  link,
}: {
  agenda: Agenda;
  title: string;
  startsAt: string;
  link: string | null;
}) {
  const [layout, setLayout] = useState<Layout>("agenda");
  const [kicker, setKicker] = useState("We The Free");
  const [heading, setHeading] = useState(agenda.title || title);
  const [foot, setFoot] = useState("www.activism.wtf");
  const [mark, setMark] = useState<HTMLImageElement | null>(null);
  const [fonts, setFonts] = useState(false);
  const [msg, setMsg] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const at = new Date(startsAt).getTime();
  const rows = useMemo(() => timesFor(at, USUAL), [at]);

  useEffect(() => {
    let live = true;
    loadPosterFonts()?.then(() => live && setFonts(true));
    loadImage("/brand/wtf-mark.png")
      .then((img) => live && setMark(img))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const d = { kicker, title: heading, agenda, at, foot, mark };
    if (layout === "agenda") drawAgenda(ctx, d);
    else if (layout === "highlights") drawHighlights(ctx, d);
    else
      drawMeeting(ctx, {
        kicker,
        title: heading,
        rows: [...rows].sort(
          (a, b) =>
            a.dayKey.localeCompare(b.dayKey) ||
            a.hour - b.hour ||
            a.clock.localeCompare(b.clock),
        ),
        at,
        foot,
        mark,
      });
  }, [layout, kicker, heading, agenda, at, foot, mark, fonts, rows]);

  const blob = () =>
    new Promise<Blob | null>((r) => canvas.current?.toBlob(r, "image/png"));
  async function share() {
    const b = await blob();
    if (!b) return;
    const file = new File([b], `gst-${layout}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch {}
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
  }
  async function copyImage() {
    const b = await blob();
    if (!b) return;
    await navigator.clipboard
      .write([new ClipboardItem({ "image/png": b })])
      .then(() => setMsg("Copied the image."))
      .catch(() => setMsg("Couldn't copy the image. Use Share or download."));
  }
  async function copyText() {
    const { day, time } = utcLine(at);
    const text = [
      `${heading}`,
      `${day}, ${time}`,
      agenda.intro,
      "",
      ...agenda.items.map(
        (it, i) =>
          `${i + 1}. ${it.title}${it.length ? ` (${it.length})` : ""}${it.who ? `, ${it.who}` : ""}`,
      ),
      link ? `\nJoin: ${link}` : "",
    ]
      .filter((l) => l !== undefined)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    await navigator.clipboard
      .writeText(text)
      .then(() => setMsg("Copied the agenda as text."))
      .catch(() => setMsg("Couldn't copy."));
  }

  const input =
    "mt-1 block w-full rounded-xl bg-white px-3 py-2 text-sm text-navy ring-1 ring-stone-300";
  const button =
    "rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-black/10 hover:bg-stone-50";
  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_minmax(0,22rem)]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {LAYOUTS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setLayout(v)}
              aria-pressed={layout === v}
              className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${
                layout === v
                  ? "bg-navy text-white ring-navy"
                  : "bg-white text-stone-500 ring-stone-300"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <canvas
          ref={canvas}
          width={W}
          height={H}
          className="w-full rounded-2xl shadow-sm"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={share}
            className="rounded-full bg-pink px-4 py-1.5 text-sm font-semibold text-white"
          >
            Share or download
          </button>
          <button type="button" onClick={copyImage} className={button}>
            Copy image
          </button>
          <button type="button" onClick={copyText} className={button}>
            Copy agenda as text
          </button>
        </div>
        {msg && <p className="text-sm text-stone-500">{msg}</p>}
      </div>
      <div className="space-y-3">
        <label className="block text-sm font-medium text-navy">
          Small line at the top
          <input
            value={kicker}
            onChange={(e) => setKicker(e.target.value)}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-navy">
          Heading
          <input
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-navy">
          Bottom line
          <input
            value={foot}
            onChange={(e) => setFoot(e.target.value)}
            className={input}
          />
        </label>
        <p className="text-xs text-stone-400">
          The agenda and highlights posts show the time in UTC; Times round the
          world shows it in each place. Highlights and item wording come from
          the agenda (Edit the agenda to change them).
        </p>
      </div>
    </div>
  );
}
