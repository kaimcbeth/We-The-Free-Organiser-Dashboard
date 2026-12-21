import { noteBrand } from "./logo-badge";
// Graphic maker style "Backyard" (Kai, 21 Dec 2026: "Also add a second bbq
// one", next to Candlelight, the indoor Christmas lunch). A sunny Christmas
// BBQ outside: a summer sky with sun rays, bunting with stars and baubles
// strung across the top, a chunky heading with a script word, the date on
// a tilted tag, the photo as a snapshot pegged to a string line (or, with
// no photo, a kettle BBQ with skewers, corn and smoke), and the hotplate
// along the bottom with vegan snags, corn and veg skewers sizzling. Same
// three photo choices and four brand colours as the other styles.

import { cover, grain } from "@/components/graphic-poster";
import {
  fmt,
  place,
  shortTitle,
  timeRange,
  type PhotoStyleEvent,
  type TextField,
  type Texts,
} from "@/components/graphic-photo-styles";
import type { XmasPhoto } from "@/components/graphic-christmas";
import { THEMES, type Colours } from "@/components/graphic-colours";
import { drawPlaceholder } from "@/components/graphic-photo-box";

const HEAD = '"WTF BBQ Head", "Arial Black", sans-serif';
const SCRIPT = '"WTF BBQ Script", "Brush Script MT", cursive';
const SANS = '"WTF BBQ Sans", "Helvetica Neue", Arial, sans-serif';

const NAVY = "#071130";
const PINK = "#ff47b9";
const YELLOW = "#ffd90f";
const CYAN = "#2fd9df";
const WHITE = "#ffffff";
const STEEL = "#1b1f2a";

type Look = {
  SKY_TOP: string;
  SKY_BOTTOM: string;
  RAYS: string;
  SUN: string;
  LAWN: string;
  LAWN_DARK: string;
  INK: string;
  SCRIPT: string;
  TAG: string;
  TAG_TEXT: string;
  dark: boolean;
};
const LOOKS: Record<Colours, Look> = {
  cyan: {
    SKY_TOP: "#14b3b9",
    SKY_BOTTOM: "#9af2f4",
    RAYS: "rgba(255,255,255,0.16)",
    SUN: YELLOW,
    LAWN: "#5cc46a",
    LAWN_DARK: "#3b9a4f",
    INK: NAVY,
    SCRIPT: "#c8007f",
    TAG: PINK,
    TAG_TEXT: NAVY,
    dark: false,
  },
  yellow: {
    SKY_TOP: "#ffc400",
    SKY_BOTTOM: "#fff08a",
    RAYS: "rgba(255,255,255,0.22)",
    SUN: "#fffbe0",
    LAWN: "#5cc46a",
    LAWN_DARK: "#3b9a4f",
    INK: NAVY,
    SCRIPT: "#c8007f",
    TAG: PINK,
    TAG_TEXT: NAVY,
    dark: false,
  },
  pink: {
    SKY_TOP: "#e0259b",
    SKY_BOTTOM: "#ffa3dc",
    RAYS: "rgba(255,255,255,0.14)",
    SUN: YELLOW,
    LAWN: "#4fb862",
    LAWN_DARK: "#33904a",
    INK: WHITE,
    SCRIPT: YELLOW,
    TAG: NAVY,
    TAG_TEXT: WHITE,
    dark: true,
  },
  navy: {
    // A warm summer evening.
    SKY_TOP: "#040a1e",
    SKY_BOTTOM: "#3a2a6b",
    RAYS: "rgba(255,140,200,0.08)",
    SUN: "#ff9a5a",
    LAWN: "#2f7a49",
    LAWN_DARK: "#1f5a35",
    INK: WHITE,
    SCRIPT: YELLOW,
    TAG: PINK,
    TAG_TEXT: NAVY,
    dark: true,
  },
};
let L = LOOKS.cyan;

let fontsReady: Promise<void> | null = null;
export function loadBbqFonts() {
  fontsReady ??= Promise.all([
    new FontFace("WTF BBQ Head", "url(/fonts/lilita-one.woff2)").load(),
    new FontFace("WTF BBQ Script", "url(/fonts/yellowtail.woff2)").load(),
    new FontFace("WTF BBQ Sans", "url(/fonts/poppins-semibold.woff2)").load(),
  ])
    .then((faces) => faces.forEach((f) => document.fonts.add(f)))
    .catch(() => {
      fontsReady = null;
    });
  return fontsReady;
}

export const isChristmasBbq = (title: string) =>
  /christmas|xmas/i.test(title) &&
  /\bbbq\b|barbecue|barbeque|barbie/i.test(title);

const MEALS =
  /\s+(bbq|barbecue|barbeque|barbie|cookout|sizzle|lunch|party|social)$/i;

export function bbqFields(
  e: PhotoStyleEvent,
  tz: string,
  recap: boolean,
  handle: string | null,
): TextField[] {
  const short = shortTitle(e.title, e.community);
  // "Vegan Christmas BBQ" → "Vegan Christmas" + "BBQ".
  const m = short.match(MEALS);
  let heading = m ? short.slice(0, m.index).trim() : short;
  let script = m
    ? /^bbq$/i.test(m[1])
      ? "BBQ"
      : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
    : "";
  if (!heading) {
    heading = "Christmas";
    script = "BBQ";
  }
  const city = (e.community ?? "")
    .replace(/^(we the free|wtf)\s+/i, "")
    .split(",")[0]
    .trim();
  return [
    {
      key: "kicker",
      label: "Small line at the top",
      value: `We The Free ${city}`.trim(),
    },
    { key: "heading", label: "Heading", value: heading },
    { key: "script", label: "Script word", value: script },
    {
      key: "when",
      label: "Date and time",
      value: [
        fmt(e.startsAt, tz, {
          weekday: "short",
          day: "numeric",
          month: "short",
        }),
        recap ? "" : timeRange(e, tz),
      ]
        .filter(Boolean)
        .join(" · "),
      wide: true,
    },
    {
      key: "tagline",
      label: "Small line",
      value: recap
        ? "Thanks for coming"
        : "Vegan snags · Bring a plate · Bring a hat",
      wide: true,
    },
    { key: "place", label: "Place", value: place(e), wide: true },
    {
      key: "footer",
      label: "Bottom line",
      value: [handle ? `@${handle}` : "", "www.activism.wtf"]
        .filter(Boolean)
        .join(" · "),
      wide: true,
    },
  ];
}

type Options = {
  w: number;
  h: number;
  t: Texts;
  mark: HTMLImageElement | null;
  photo: HTMLImageElement | null;
  shape: XmasPhoto;
  colours?: Colours;
  placeholder?: boolean;
};

const val = (s: string | undefined) => (s ?? "").trim();

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fitOne(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (s: number) => string,
  start: number,
  min: number,
  maxW: number,
) {
  for (let s = start; s > min; s -= 2) {
    ctx.font = font(s);
    if (ctx.measureText(text).width <= maxW) return s;
  }
  ctx.font = font(min);
  return min;
}

function spaced(ctx: CanvasRenderingContext2D, px: number) {
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
    `${px}px`;
}

function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colour: string,
) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

const FLAGS = [PINK, YELLOW, CYAN, WHITE, NAVY];

// A string of bunting between two points.
function bunting(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sag: number,
  u: number,
  offset: number,
) {
  const cx = (x0 + x1) / 2;
  const cy = Math.max(y0, y1) + sag;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1,
    y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1,
  });
  ctx.strokeStyle = L.dark ? "rgba(255,255,255,0.75)" : "rgba(7,17,48,0.7)";
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
  const n = Math.max(4, Math.round(Math.abs(x1 - x0) / (78 * u)));
  for (let i = 0; i < n; i++) {
    const a = at(i / n + 0.08 / n);
    const b = at((i + 0.92) / n);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const fh = 78 * u;
    const colour = FLAGS[(i + offset) % FLAGS.length];
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.2)";
    ctx.shadowBlur = 8 * u;
    ctx.shadowOffsetY = 4 * u;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(mx + 2 * u, my + fh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if ((i + offset) % 2 === 0)
      star(
        ctx,
        mx + 1 * u,
        my + fh * 0.34,
        12 * u,
        colour === WHITE || colour === YELLOW ? PINK : WHITE,
      );
    // A little bauble now and then.
    if ((i + offset) % 4 === 2) {
      const bx = b.x;
      const by = b.y + 6 * u;
      ctx.strokeStyle = "rgba(201,162,39,0.9)";
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(bx, by - 6 * u);
      ctx.lineTo(bx, by + 18 * u);
      ctx.stroke();
      const r = 12 * u;
      const g = ctx.createRadialGradient(
        bx - r * 0.3,
        by + 30 * u - r * 0.3,
        1,
        bx,
        by + 30 * u,
        r,
      );
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.3, YELLOW);
      g.addColorStop(1, "#b88700");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by + 30 * u, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Sausage with grill marks.
function snag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  r: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, "#c9773d");
  g.addColorStop(0.45, "#a3542a");
  g.addColorStop(1, "#6e3417");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -r, len, 2 * r, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,15,5,0.7)";
  ctx.lineWidth = r * 0.28;
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(k * len * 0.16 - r * 0.4, -r * 0.8);
    ctx.lineTo(k * len * 0.16 + r * 0.4, r * 0.8);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.roundRect(-len / 2 + r * 0.6, -r * 0.7, len - r * 1.2, r * 0.35, r * 0.2);
  ctx.fill();
  ctx.restore();
}

function corn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  r: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#f2b31d";
  ctx.beginPath();
  ctx.ellipse(0, 0, len / 2, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd65a";
  for (let i = -5; i <= 5; i++)
    for (let j = -1; j <= 1; j++) {
      const kx = (i / 6) * len * 0.42;
      const ky = j * r * 0.5;
      if ((kx / (len / 2)) ** 2 + (ky / r) ** 2 > 0.8) continue;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 0.2, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.strokeStyle = "rgba(90,40,10,0.65)";
  ctx.lineWidth = r * 0.2;
  for (const k of [-0.25, 0.1]) {
    ctx.beginPath();
    ctx.moveTo(k * len, -r);
    ctx.lineTo(k * len + r * 0.5, r);
    ctx.stroke();
  }
  // Husk leaves at the end.
  ctx.fillStyle = "#7fbf5a";
  ctx.beginPath();
  ctx.moveTo(len / 2 - r * 0.4, 0);
  ctx.quadraticCurveTo(len / 2 + r * 1.2, -r * 1.4, len / 2 + r * 2, -r * 0.4);
  ctx.quadraticCurveTo(len / 2 + r * 0.8, r * 0.2, len / 2 - r * 0.4, 0);
  ctx.fill();
  ctx.restore();
}

function skewer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  r: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = "#c89b5e";
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.moveTo(-len / 2 - r * 1.2, 0);
  ctx.lineTo(len / 2 + r * 0.6, 0);
  ctx.stroke();
  const bits = [
    "#e23b3b",
    "#f2c230",
    "#5aa845",
    "#8a5a3c",
    "#f08a2a",
    "#e23b3b",
    "#5aa845",
  ];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const bx = -len / 2 + (i + 0.5) * (len / n);
    ctx.fillStyle = bits[i % bits.length];
    ctx.beginPath();
    ctx.roundRect(bx - r * 0.75, -r, r * 1.5, r * 2, r * 0.45);
    ctx.fill();
    ctx.fillStyle = "rgba(40,15,5,0.35)";
    ctx.fillRect(bx - r * 0.1, -r, r * 0.2, r * 2);
  }
  ctx.restore();
}

function smoke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  u: number,
  rnd: () => number,
) {
  for (let k = 0; k < 7; k++) {
    const t = k / 7;
    const px = x + Math.sin(t * 5 + rnd()) * 26 * u;
    const py = y - t * height;
    const r = (18 + t * 40) * u;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(255,255,255,${0.42 * (1 - t)})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
}

// The hotplate along the bottom. Returns its top edge.
function hotplate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plateH: number,
  u: number,
  rnd: () => number,
) {
  const top = h - plateH;
  const surf = plateH * 0.42;
  const front = top + surf;
  // Lawn behind, with tufts.
  const lawnTop = top - 70 * u;
  ctx.fillStyle = L.LAWN;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, lawnTop + 20 * u);
  ctx.quadraticCurveTo(w * 0.3, lawnTop - 20 * u, w * 0.6, lawnTop + 6 * u);
  ctx.quadraticCurveTo(w * 0.85, lawnTop + 24 * u, w, lawnTop);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = L.LAWN_DARK;
  ctx.lineWidth = 3 * u;
  for (let x = 10 * u; x < w; x += 22 * u) {
    const y = lawnTop + 34 * u + rnd() * 26 * u;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5 * u, y - 14 * u);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 5 * u, y - 14 * u);
    ctx.stroke();
  }
  // The plate: dark steel seen from above, glowing at the edge.
  const glow = ctx.createLinearGradient(0, front - 8 * u, 0, front + 30 * u);
  glow.addColorStop(0, "rgba(255,120,40,0)");
  glow.addColorStop(0.4, "rgba(255,120,40,0.65)");
  glow.addColorStop(1, "rgba(255,120,40,0)");
  const sg = ctx.createLinearGradient(0, top, 0, front);
  sg.addColorStop(0, "#3a4150");
  sg.addColorStop(1, "#262b36");
  ctx.fillStyle = sg;
  ctx.fillRect(0, top, w, surf);
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 3 * u;
  for (let y = top + 12 * u; y < front - 4 * u; y += 16 * u) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#596173";
  ctx.fillRect(0, top, w, 6 * u);
  // Front panel.
  const fg = ctx.createLinearGradient(0, front, 0, h);
  fg.addColorStop(0, "#2b303c");
  fg.addColorStop(1, STEEL);
  ctx.fillStyle = fg;
  ctx.fillRect(0, front, w, h - front);
  ctx.fillStyle = glow;
  ctx.fillRect(0, front - 8 * u, w, 38 * u);
  ctx.fillStyle = "#8a93a6";
  ctx.fillRect(0, front, w, 4 * u);
  // Knobs on the panel, both ends.
  for (const kx of [60 * u, 130 * u, w - 130 * u, w - 60 * u]) {
    const ky = front + (h - front) * 0.46;
    ctx.fillStyle = "#0d1017";
    ctx.beginPath();
    ctx.arc(kx, ky, 22 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c4cad6";
    ctx.beginPath();
    ctx.arc(kx, ky, 15 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0d1017";
    ctx.fillRect(kx - 3 * u, ky - 13 * u, 6 * u, 13 * u);
  }
  // Food on the plate.
  const mid = top + surf * 0.52;
  const step = 150 * u;
  let i = 0;
  for (let x = 70 * u; x < w - 40 * u; x += step, i++) {
    const kind = i % 3;
    const jitter = (rnd() - 0.5) * 0.12;
    if (kind === 0) {
      snag(ctx, x, mid - surf * 0.14, 110 * u, 15 * u, jitter);
      snag(ctx, x + 10 * u, mid + surf * 0.18, 110 * u, 15 * u, jitter + 0.05);
    } else if (kind === 1) corn(ctx, x, mid, 100 * u, 21 * u, jitter);
    else skewer(ctx, x, mid, 105 * u, 15 * u, jitter);
    if (i % 2 === 0) smoke(ctx, x + 10 * u, top - 10 * u, 140 * u, u, rnd);
  }
  return { top, front, lawnTop };
}

// With no photo: a kettle BBQ with food and smoke.
function kettle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  u: number,
  rnd: () => number,
) {
  const rimY = cy - r * 0.1;
  // Sun-burst sticker behind it.
  ctx.fillStyle = L.dark
    ? L.TAG === NAVY
      ? "rgba(7,17,48,0.18)"
      : "rgba(255,217,15,0.16)"
    : "rgba(255,255,255,0.4)";
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const rr = i % 2 ? r * 1.04 : r * 1.15;
    const x = cx + Math.cos(a) * rr;
    const y = cy - r * 0.2 + Math.sin(a) * rr;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  // Legs.
  ctx.strokeStyle = "#11141b";
  ctx.lineWidth = r * 0.06;
  ctx.lineCap = "round";
  for (const [dx, ex] of [
    [-0.5, -0.85],
    [0.5, 0.85],
    [0, 0],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * r, rimY + r * 0.6);
    ctx.lineTo(cx + ex * r, rimY + r * 1.35);
    ctx.stroke();
  }
  // Wheels.
  ctx.fillStyle = "#11141b";
  for (const ex of [-0.85, 0.85]) {
    ctx.beginPath();
    ctx.arc(cx + ex * r, rimY + r * 1.35, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bowl.
  const bg = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  bg.addColorStop(0, "#0d1017");
  bg.addColorStop(0.35, "#3a4150");
  bg.addColorStop(1, "#0d1017");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(cx - r, rimY);
  ctx.bezierCurveTo(
    cx - r,
    rimY + r * 0.95,
    cx + r,
    rimY + r * 0.95,
    cx + r,
    rimY,
  );
  ctx.closePath();
  ctx.fill();
  // Tinsel draped round the bowl.
  ctx.strokeStyle = PINK;
  ctx.lineWidth = r * 0.06;
  ctx.setLineDash([r * 0.03, r * 0.02]);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.96, rimY + r * 0.15);
  ctx.quadraticCurveTo(cx - r * 0.45, rimY + r * 0.55, cx, rimY + r * 0.3);
  ctx.quadraticCurveTo(
    cx + r * 0.45,
    rimY + r * 0.55,
    cx + r * 0.96,
    rimY + r * 0.15,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  // Grill seen from above, then the food.
  ctx.fillStyle = "#596173";
  ctx.beginPath();
  ctx.ellipse(cx, rimY, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#262b36";
  ctx.beginPath();
  ctx.ellipse(cx, rimY, r * 0.94, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, rimY, r * 0.94, r * 0.26, 0, 0, Math.PI * 2);
  ctx.clip();
  const ember = ctx.createRadialGradient(cx, rimY, 0, cx, rimY, r);
  ember.addColorStop(0, "rgba(255,110,40,0.5)");
  ember.addColorStop(1, "rgba(255,110,40,0)");
  ctx.fillStyle = ember;
  ctx.fillRect(cx - r, rimY - r * 0.3, 2 * r, r * 0.6);
  ctx.strokeStyle = "rgba(200,205,215,0.55)";
  ctx.lineWidth = r * 0.015;
  for (let x = cx - r; x < cx + r; x += r * 0.09) {
    ctx.beginPath();
    ctx.moveTo(x, rimY - r * 0.3);
    ctx.lineTo(x, rimY + r * 0.3);
    ctx.stroke();
  }
  ctx.restore();
  snag(ctx, cx - r * 0.45, rimY - r * 0.06, r * 0.42, r * 0.065, 0.08);
  snag(ctx, cx - r * 0.42, rimY + r * 0.1, r * 0.42, r * 0.065, 0.12);
  corn(ctx, cx + r * 0.05, rimY - r * 0.02, r * 0.42, r * 0.085, -0.06);
  skewer(ctx, cx + r * 0.5, rimY + r * 0.06, r * 0.4, r * 0.065, 0.1);
  // Smoke.
  smoke(ctx, cx - r * 0.3, rimY - r * 0.1, r * 1.1, u * (r / (200 * u)), rnd);
  smoke(ctx, cx + r * 0.3, rimY - r * 0.1, r * 0.9, u * (r / (200 * u)), rnd);
}

// The photo as a snapshot pegged to a string.
function snapshot(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  u: number,
  empty: Colours | null,
  w: number,
) {
  const b = 18 * u;
  const fw = pw + 2 * b;
  const fh = ph + 2 * b;
  const y0 = cy - fh / 2;
  // The string line across.
  ctx.strokeStyle = L.dark ? "rgba(255,255,255,0.75)" : "rgba(7,17,48,0.7)";
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  ctx.moveTo(cx - w, y0 - 20 * u);
  ctx.quadraticCurveTo(cx, y0 + 20 * u, cx + w, y0 - 20 * u);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.025);
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 34 * u;
  ctx.shadowOffsetY = 16 * u;
  ctx.fillStyle = WHITE;
  ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
  ctx.shadowColor = "transparent";
  if (img) cover(ctx, img, -fw / 2 + b, -fh / 2 + b, pw, ph);
  else if (empty)
    drawPlaceholder(ctx, -fw / 2 + b, -fh / 2 + b, pw, ph, u, THEMES[empty]);
  // Two wooden pegs.
  for (const px of [-fw * 0.32, fw * 0.32]) {
    ctx.fillStyle = "#d9a66b";
    ctx.beginPath();
    ctx.roundRect(px - 11 * u, -fh / 2 - 34 * u, 22 * u, 74 * u, 5 * u);
    ctx.fill();
    ctx.fillStyle = "#b07d45";
    ctx.fillRect(px - 1.5 * u, -fh / 2 - 34 * u, 3 * u, 74 * u);
    ctx.fillStyle = "#9aa3b3";
    ctx.fillRect(px - 12 * u, -fh / 2 - 2 * u, 24 * u, 7 * u);
  }
  ctx.restore();
}

function logo(
  ctx: CanvasRenderingContext2D,
  mark: HTMLImageElement,
  x: number,
  y: number,
  m: number,
) {
  const tint = document.createElement("canvas");
  tint.width = tint.height = Math.round(m);
  const t2 = tint.getContext("2d")!;
  t2.drawImage(mark, 0, 0, m, m);
  t2.globalCompositeOperation = "source-in";
  t2.fillStyle = L.INK;
  t2.fillRect(0, 0, m, m);
  ctx.drawImage(tint, x, y);
  noteBrand(ctx, x, y, m, m);
}

export function drawBbq(canvas: HTMLCanvasElement, o: Options) {
  const { w, h, t } = o;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const wide = w / h > 1.3;
  const story = h > w * 1.6;
  const u = (wide ? h : w) / 1080;
  const colours = o.colours ?? "cyan";
  L = LOOKS[colours];
  const rnd = seeded(2412);
  const kicker = val(t.kicker).toUpperCase();
  const heading = val(t.heading);
  const script = val(t.script);
  const when = val(t.when).toUpperCase();
  const tagline = val(t.tagline).toUpperCase();
  const where = val(t.place);
  const footer = val(t.footer);
  const photo = o.shape === "none" ? null : o.photo;
  const box = o.shape !== "none" && !photo && !!o.placeholder;

  // Sky with sun rays from the top right corner.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, L.SKY_TOP);
  sky.addColorStop(1, L.SKY_BOTTOM);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const sx = w - 60 * u;
  const sy = (story ? 120 : 40) * u;
  ctx.fillStyle = L.RAYS;
  const far = Math.hypot(w, h) * 1.2;
  for (let i = 0; i < 18; i++) {
    const a0 = Math.PI * 0.5 + (i / 18) * Math.PI * 0.9;
    const a1 = a0 + (Math.PI * 0.9) / 36;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a0) * far, sy + Math.sin(a0) * far);
    ctx.lineTo(sx + Math.cos(a1) * far, sy + Math.sin(a1) * far);
    ctx.closePath();
    ctx.fill();
  }
  const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260 * u);
  sun.addColorStop(0, L.SUN);
  sun.addColorStop(0.45, L.SUN);
  sun.addColorStop(0.47, "rgba(255,255,255,0.35)");
  sun.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(sx - 260 * u, sy - 260 * u, 520 * u, 520 * u);
  grain(ctx, w, h);

  // Bunting across the top.
  const bt = (story ? 110 : 0) * u;
  bunting(ctx, -30 * u, bt + 10 * u, w * 0.56, bt + 40 * u, 70 * u, u, 0);
  bunting(ctx, w * 0.44, bt + 40 * u, w + 30 * u, bt + 4 * u, 80 * u, u, 2);

  // The hotplate along the bottom.
  const plateH = (wide ? 190 : story ? 300 : 210) * u;
  const { top: plateTop, front } = hotplate(ctx, w, h, plateH, u, rnd);

  const cx0 = wide ? 60 * u : 0;
  const colW = wide ? w * 0.5 - 60 * u : w;
  const cx = cx0 + colW / 2;
  const pad = 70 * u;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Footer on the front panel, between the knobs.
  if (footer) {
    const s = fitOne(
      ctx,
      footer,
      (n) => `${n}px ${SANS}`,
      26 * u,
      16 * u,
      w - 380 * u,
    );
    ctx.fillStyle = YELLOW;
    spaced(ctx, 2 * u);
    ctx.textBaseline = "middle";
    ctx.fillText(footer, w / 2, front + (h - front) * 0.46 + s * 0.04);
    ctx.textBaseline = "alphabetic";
    spaced(ctx, 0);
  }

  if (o.mark) logo(ctx, o.mark, 34 * u, bt + (wide ? 140 : 150) * u, 60 * u);

  // Words from the top down.
  let y = (wide ? 220 : story ? 380 : 212) * u;
  if (kicker) {
    const s = fitOne(
      ctx,
      kicker,
      (n) => `${n}px ${SANS}`,
      26 * u,
      16 * u,
      colW - 2 * pad,
    );
    spaced(ctx, 6 * u);
    ctx.fillStyle = L.INK;
    ctx.globalAlpha = 0.85;
    ctx.fillText(kicker, cx, y);
    ctx.globalAlpha = 1;
    spaced(ctx, 0);
    y += s;
  }
  if (heading) {
    const s = fitOne(
      ctx,
      heading,
      (n) => `${n}px ${HEAD}`,
      (wide ? 150 : story ? 160 : 140) * u,
      56 * u,
      colW - 2 * pad,
    );
    // Chunky with a hard drop shadow.
    ctx.fillStyle = L.dark ? "rgba(0,0,0,0.35)" : WHITE;
    ctx.fillText(heading, cx + 6 * u, y + s * 0.86 + 6 * u);
    ctx.fillStyle = L.INK;
    ctx.fillText(heading, cx, y + s * 0.86);
    y += s * 0.96;
  }
  if (script) {
    const s = fitOne(
      ctx,
      script,
      (n) => `${n}px ${SCRIPT}`,
      (wide ? 150 : story ? 170 : 150) * u,
      56 * u,
      (colW - 2 * pad) * 0.9,
    );
    ctx.save();
    ctx.translate(cx + 20 * u, y + s * 0.66);
    ctx.rotate(-0.07);
    ctx.lineJoin = "round";
    ctx.strokeStyle = L.dark ? NAVY : WHITE;
    ctx.lineWidth = 12 * u;
    ctx.strokeText(script, 0, 0);
    ctx.fillStyle = L.SCRIPT;
    ctx.fillText(script, 0, 0);
    ctx.restore();
    y += s * 0.84;
  }
  if (when) {
    y += 18 * u;
    const s = fitOne(
      ctx,
      when,
      (n) => `${n}px ${SANS}`,
      34 * u,
      18 * u,
      colW - 2 * pad - 60 * u,
    );
    spaced(ctx, 3 * u);
    const tw = ctx.measureText(when).width + 60 * u;
    const th = s * 1.95;
    ctx.save();
    ctx.translate(cx, y + th / 2);
    ctx.rotate(-0.025);
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 14 * u;
    ctx.shadowOffsetY = 6 * u;
    ctx.fillStyle = L.TAG;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -th / 2, tw, th, 10 * u);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = L.TAG_TEXT;
    ctx.textBaseline = "middle";
    ctx.fillText(when, 0, s * 0.04);
    ctx.textBaseline = "alphabetic";
    ctx.restore();
    spaced(ctx, 0);
    y += th;
  }

  // Place and the small line, from the lawn up.
  let bottom = plateTop - (wide ? 24 : story ? 40 : 22) * u;
  if (where) {
    const s = fitOne(
      ctx,
      where,
      (n) => `${n}px ${SANS}`,
      32 * u,
      18 * u,
      colW - 2 * pad - 80 * u,
    );
    const tw = ctx.measureText(where).width;
    const bw = tw + 90 * u;
    const bh = s * 1.9;
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, bottom - bh, bw, bh, bh / 2);
    ctx.fill();
    const px = cx - tw / 2 - 18 * u;
    const py = bottom - bh / 2;
    ctx.fillStyle = PINK;
    ctx.beginPath();
    ctx.arc(px, py - 4 * u, 11 * u, Math.PI, 0);
    ctx.lineTo(px, py + 14 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(px, py - 4 * u, 4 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(where, px + 22 * u, py + s * 0.04);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    bottom -= bh + 24 * u;
  }
  if (tagline) {
    const s = fitOne(
      ctx,
      tagline,
      (n) => `${n}px ${SANS}`,
      28 * u,
      16 * u,
      colW - 2 * pad,
    );
    spaced(ctx, 4 * u);
    ctx.fillStyle = L.INK;
    ctx.fillText(tagline, cx, bottom);
    spaced(ctx, 0);
    bottom -= s * 1.6;
  }

  // The picture.
  let mx0: number, mx1: number, my0: number, my1: number;
  if (wide) {
    mx0 = w * 0.52;
    mx1 = w - 50 * u;
    my0 = 200 * u;
    my1 = plateTop - 60 * u;
  } else {
    mx0 = 0;
    mx1 = w;
    my0 = y + 58 * u;
    my1 = bottom - 16 * u;
  }
  const roomW = mx1 - mx0;
  const roomH = my1 - my0;
  const mcx = (mx0 + mx1) / 2;
  const mcy = (my0 + my1) / 2;
  if (photo || box) {
    const ratio = o.shape === "portrait" ? 4 / 5 : 3 / 2;
    const extra = 36 * u;
    const pw = Math.max(
      80 * u,
      Math.min(roomW * (wide ? 0.9 : 0.82) - extra, (roomH - extra) * ratio),
    );
    snapshot(
      ctx,
      photo,
      mcx,
      mcy + 10 * u,
      pw,
      pw / ratio,
      u,
      box ? colours : null,
      roomW / 2 + 40 * u,
    );
  } else {
    const r = Math.max(60 * u, Math.min(roomW * 0.3, roomH * 0.39));
    kettle(ctx, mcx, mcy, r, u, rnd);
  }
}
