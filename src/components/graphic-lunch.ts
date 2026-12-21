import { noteBrand } from "./logo-badge";
// Graphic maker style "Candlelight" (Kai, 21 Dec 2026: "a good graphic
// generator template (all formats) for a Christmas lunch (in doors)"; all
// formats = post, story and cover, each with a landscape photo, a portrait
// photo or no photo). A candlelit dining room: striped wallpaper, a pine
// garland with warm fairy lights and baubles swagged across the top, a
// serif heading with a script word, the date and time on a ribbon, the
// photo in a gold picture frame hung on the wall (or, with no photo, a
// friends in paper crowns round a table), and the lunch table along the bottom: tablecloth, runner,
// plates, glasses, crackers and candles. No snow (it's summer for most of
// our communities).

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

const SERIF = '"WTF Lunch Serif", Georgia, serif';
const SCRIPT = '"WTF Lunch Script", "Brush Script MT", cursive';
const SANS = '"WTF Lunch Sans", "Helvetica Neue", Arial, sans-serif';

const NAVY = "#071130";
const PINK = "#ff47b9";
const YELLOW = "#ffd90f";
const CYAN = "#2fd9df";
const CREAM = "#fff4e0";
const PINES = ["#173f2b", "#22583b", "#2f7049", "#3e8a59"];

type Look = {
  WALL: string; // wallpaper
  WALL_TOP: string; // darker at the top
  INK: string; // heading and words on the wall
  SCRIPT: string; // the script word
  RIBBON: string; // the date ribbon and the table runner
  RIBBON_TEXT: string;
  SOFT: string; // quieter words on the wall
  dark: boolean;
};
const LOOKS: Record<Colours, Look> = {
  navy: {
    WALL: "#0e1c44",
    WALL_TOP: "#040a1e",
    INK: CREAM,
    SCRIPT: YELLOW,
    RIBBON: PINK,
    RIBBON_TEXT: NAVY,
    SOFT: "rgba(255,244,224,0.82)",
    dark: true,
  },
  pink: {
    WALL: "#ff5cc1",
    WALL_TOP: "#d81e93",
    INK: "#ffffff",
    SCRIPT: YELLOW,
    RIBBON: NAVY,
    RIBBON_TEXT: "#ffffff",
    SOFT: "rgba(255,255,255,0.9)",
    dark: true,
  },
  yellow: {
    WALL: "#ffe03a",
    WALL_TOP: "#f5c400",
    INK: NAVY,
    SCRIPT: "#c8007f",
    RIBBON: PINK,
    RIBBON_TEXT: NAVY,
    SOFT: "rgba(7,17,48,0.78)",
    dark: false,
  },
  cyan: {
    WALL: "#45dde2",
    WALL_TOP: "#14b3b9",
    INK: NAVY,
    SCRIPT: "#c8007f",
    RIBBON: NAVY,
    RIBBON_TEXT: "#ffffff",
    SOFT: "rgba(7,17,48,0.78)",
    dark: false,
  },
};
let L = LOOKS.navy;

let fontsReady: Promise<void> | null = null;
export function loadLunchFonts() {
  fontsReady ??= Promise.all([
    new FontFace("WTF Lunch Serif", "url(/fonts/gloock.woff2)").load(),
    new FontFace("WTF Lunch Script", "url(/fonts/pacifico.woff2)").load(),
    new FontFace("WTF Lunch Sans", "url(/fonts/poppins-semibold.woff2)").load(),
  ])
    .then((faces) => faces.forEach((f) => document.fonts.add(f)))
    .catch(() => {
      fontsReady = null;
    });
  return fontsReady;
}

// Christmas lunches (and dinners) indoors open on this style; ones in a
// park stay on Golden Hour, BBQs go to Backyard.
export const isChristmasLunch = (title: string) =>
  /christmas|xmas/i.test(title) &&
  /lunch|dinner|feast|banquet/i.test(title) &&
  !/\bpark\b|picnic|bbq|barbecue|barbie/i.test(title);

const MEALS = /\s+(lunch|dinner|feast|banquet|brunch|potluck|party|social)$/i;

export function lunchFields(
  e: PhotoStyleEvent,
  tz: string,
  recap: boolean,
  handle: string | null,
): TextField[] {
  const short = shortTitle(e.title, e.community);
  // "Vegan Christmas Lunch" → "Vegan Christmas" + "Lunch".
  const m = short.match(MEALS);
  let heading = m ? short.slice(0, m.index).trim() : short;
  let script = m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : "";
  if (!heading) {
    heading = "Christmas";
    script = "Lunch";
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
        : "A vegan feast · Bring a plate to share",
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

// The same "random" every time, so redraws don't jump about.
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

// A warm glowing dot (fairy light, candle flame halo).
function glowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  core: string,
  halo: string,
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
  g.addColorStop(0, halo);
  g.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Bushy pine along a path of points.
function pine(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  thick: number,
  rnd: () => number,
) {
  ctx.lineCap = "round";
  for (let pass = 0; pass < PINES.length; pass++) {
    ctx.strokeStyle = PINES[pass];
    ctx.lineWidth = Math.max(1.5, thick * 0.07);
    ctx.beginPath();
    for (const p of pts) {
      const n = 5;
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2;
        const len = thick * (0.35 + rnd() * 0.55) * (1 - pass * 0.12);
        const ox = (rnd() - 0.5) * thick * 0.25;
        const oy = (rnd() - 0.5) * thick * 0.25;
        ctx.moveTo(p.x + ox, p.y + oy);
        ctx.lineTo(p.x + ox + Math.cos(a) * len, p.y + oy + Math.sin(a) * len);
      }
    }
    ctx.stroke();
  }
}

const BAUBLES = [PINK, YELLOW, CYAN, "#ffffff"];

function bauble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colour: string,
  u: number,
) {
  ctx.fillStyle = "#c9a227";
  ctx.fillRect(x - r * 0.28, y - r - 8 * u, r * 0.56, 10 * u);
  const g = ctx.createRadialGradient(
    x - r * 0.35,
    y - r * 0.35,
    r * 0.1,
    x,
    y,
    r,
  );
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.25, colour);
  g.addColorStop(1, shade(colour));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// A darker tone of a brand colour, for shading.
function shade(c: string) {
  return (
    (
      {
        [PINK]: "#9e0068",
        [YELLOW]: "#b88700",
        [CYAN]: "#08787d",
        "#ffffff": "#b9c0cc",
        [NAVY]: "#000000",
      } as Record<string, string>
    )[c] ?? c
  );
}

function bow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  colour: string,
) {
  ctx.fillStyle = colour;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * s * 1.1, y - s * 0.9, x + side * s, y);
    ctx.quadraticCurveTo(x + side * s * 1.1, y + s * 0.8, x, y);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * s * 0.55, y + s * 1.3);
    ctx.lineTo(x + side * s * 0.25, y + s * 1.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = shade(colour);
  ctx.beginPath();
  ctx.arc(x, y, s * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

// Garland swagged across the top, with lights and baubles.
function garland(
  ctx: CanvasRenderingContext2D,
  w: number,
  top: number,
  u: number,
  rnd: () => number,
) {
  const swags = Math.max(2, Math.round(w / (430 * u)));
  const sag = 95 * u;
  const pts: { x: number; y: number }[] = [];
  const lightsAt: { x: number; y: number }[] = [];
  for (let i = 0; i < swags; i++) {
    const x0 = (i / swags) * w;
    const x1 = ((i + 1) / swags) * w;
    const steps = Math.round((x1 - x0) / (9 * u));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = x0 + (x1 - x0) * t;
      const y = top + 4 * sag * t * (1 - t);
      pts.push({ x, y });
      if (k % 7 === 3) lightsAt.push({ x, y: y + (rnd() - 0.3) * 18 * u });
    }
  }
  // Shadow on the wall.
  ctx.save();
  ctx.translate(0, 14 * u);
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 50 * u;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
  pine(ctx, pts, 46 * u, rnd);
  lightsAt.forEach((p, i) =>
    glowDot(
      ctx,
      p.x,
      p.y,
      5.5 * u,
      i % 3 === 0 ? "#fff6d0" : "#ffe08a",
      "rgba(255,210,110,0.5)",
    ),
  );
  // A bauble hanging from the middle of each swag, a bow where they meet.
  for (let i = 0; i < swags; i++) {
    const x = ((i + 0.5) / swags) * w;
    const y = top + sag;
    // The middle one hangs short, clear of the words.
    const drop = (i % 2 ? 12 : 40) * u;
    ctx.strokeStyle = "rgba(201,162,39,0.9)";
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + drop);
    ctx.stroke();
    bauble(ctx, x, y + drop + 24 * u, 22 * u, BAUBLES[i % BAUBLES.length], u);
  }
  for (let i = 1; i < swags; i++)
    bow(
      ctx,
      (i / swags) * w,
      top + 4 * u,
      26 * u,
      L.RIBBON === NAVY ? PINK : L.RIBBON,
    );
}

// The date ribbon: a band with notched tails.
function ribbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  text: string,
  s: number,
  u: number,
) {
  spaced(ctx, 3 * u);
  const tw = ctx.measureText(text).width;
  spaced(ctx, 0);
  const bw = tw + 70 * u;
  const bh = s * 2;
  const tail = 46 * u;
  // Tails behind.
  ctx.fillStyle = shade(L.RIBBON === NAVY ? NAVY : L.RIBBON);
  if (L.RIBBON === NAVY) ctx.fillStyle = "#02061a";
  for (const side of [-1, 1]) {
    const ex = cx + side * (bw / 2 + tail);
    const ix = cx + side * (bw / 2 - 10 * u);
    ctx.beginPath();
    ctx.moveTo(ix, y + 12 * u);
    ctx.lineTo(ex, y + 12 * u);
    ctx.lineTo(ex - side * 22 * u, y + 12 * u + bh / 2);
    ctx.lineTo(ex, y + 12 * u + bh);
    ctx.lineTo(ix, y + 12 * u + bh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = L.RIBBON;
  ctx.fillRect(cx - bw / 2, y, bw, bh);
  ctx.strokeStyle =
    L.RIBBON === NAVY ? "rgba(255,217,15,0.8)" : "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2 * u;
  ctx.setLineDash([6 * u, 6 * u]);
  ctx.strokeRect(cx - bw / 2 + 8 * u, y + 8 * u, bw - 16 * u, bh - 16 * u);
  ctx.setLineDash([]);
  ctx.fillStyle = L.RIBBON_TEXT;
  ctx.textBaseline = "middle";
  spaced(ctx, 3 * u);
  ctx.fillText(text, cx, y + bh / 2 + s * 0.04);
  spaced(ctx, 0);
  ctx.textBaseline = "alphabetic";
  return bh + 12 * u;
}

// A gold picture frame hung from a nail.
function frame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  u: number,
  empty: Colours | null,
) {
  const mat = 16 * u;
  const fr = 34 * u;
  const ow = pw + 2 * (mat + fr);
  const oh = ph + 2 * (mat + fr);
  const x = cx - ow / 2;
  const y = cy - oh / 2;
  // Wire up to the nail.
  ctx.strokeStyle = "rgba(201,162,39,0.85)";
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  ctx.moveTo(x + ow * 0.22, y + fr * 0.5);
  ctx.lineTo(cx, y - 44 * u);
  ctx.lineTo(x + ow * 0.78, y + fr * 0.5);
  ctx.stroke();
  ctx.fillStyle = "#8a6a1c";
  ctx.beginPath();
  ctx.arc(cx, y - 44 * u, 6 * u, 0, Math.PI * 2);
  ctx.fill();
  // Frame with its shadow on the wall.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40 * u;
  ctx.shadowOffsetY = 20 * u;
  const g = ctx.createLinearGradient(x, y, x + ow, y + oh);
  g.addColorStop(0, "#f7dc7a");
  g.addColorStop(0.35, "#c9962a");
  g.addColorStop(0.6, "#f3cf63");
  g.addColorStop(1, "#8f6516");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, ow, oh);
  ctx.restore();
  // Bevels and a beaded line.
  ctx.strokeStyle = "rgba(255,246,200,0.7)";
  ctx.lineWidth = 3 * u;
  ctx.strokeRect(x + 5 * u, y + 5 * u, ow - 10 * u, oh - 10 * u);
  ctx.strokeStyle = "rgba(90,60,10,0.55)";
  ctx.strokeRect(
    x + fr - 5 * u,
    y + fr - 5 * u,
    ow - 2 * fr + 10 * u,
    oh - 2 * fr + 10 * u,
  );
  ctx.fillStyle = "rgba(255,240,180,0.85)";
  const bead = 14 * u;
  const bx0 = x + fr / 2;
  const by0 = y + fr / 2;
  const bx1 = x + ow - fr / 2;
  const by1 = y + oh - fr / 2;
  for (let bx = bx0; bx <= bx1; bx += bead) {
    for (const by of [by0, by1]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let by = by0 + bead; by < by1; by += bead) {
    for (const bx of [bx0, bx1]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Cream mat, then the photo.
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + fr, y + fr, ow - 2 * fr, oh - 2 * fr);
  const px = x + fr + mat;
  const py = y + fr + mat;
  if (img) cover(ctx, img, px, py, pw, ph);
  else if (empty) drawPlaceholder(ctx, px, py, pw, ph, u, THEMES[empty]);
  // Inner shadow from the mat.
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 4 * u;
  ctx.strokeRect(px + 2 * u, py + 2 * u, pw - 4 * u, ph - 4 * u);
  // A sprig and bow on the top corner.
  const rnd = seeded(7);
  const sp: { x: number; y: number }[] = [];
  for (let k = 0; k < 14; k++)
    sp.push({
      x: x + 10 * u + k * 9 * u,
      y: y + 10 * u + Math.sin(k / 3) * 6 * u,
    });
  pine(ctx, sp, 34 * u, rnd);
  bauble(ctx, x + 40 * u, y + 46 * u, 15 * u, PINK, u);
  bauble(ctx, x + 84 * u, y + 34 * u, 12 * u, YELLOW, u);
  bow(ctx, x + 18 * u, y + 18 * u, 22 * u, L.RIBBON === NAVY ? PINK : L.RIBBON);
}

// With no photo: friends in paper crowns round the lunch table, fitted
// into the box (bx, by, bw, bh).
type Diner = {
  skin: string;
  hair: string;
  top: string;
  crown: string;
  style: "short" | "long" | "bun" | "curly";
  back?: boolean;
  raise?: -1 | 1;
  rounded?: boolean; // round the bottom of the jumper
};

function wineGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  g: number,
  drink: string,
) {
  // Bowl.
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.moveTo(x - g * 0.5, y - g * 0.55);
  ctx.lineTo(x + g * 0.5, y - g * 0.55);
  ctx.quadraticCurveTo(x + g * 0.5, y + g * 0.35, x, y + g * 0.38);
  ctx.quadraticCurveTo(x - g * 0.5, y + g * 0.35, x - g * 0.5, y - g * 0.55);
  ctx.fill();
  ctx.fillStyle = drink;
  ctx.beginPath();
  ctx.moveTo(x - g * 0.46, y - g * 0.1);
  ctx.lineTo(x + g * 0.46, y - g * 0.1);
  ctx.quadraticCurveTo(x + g * 0.46, y + g * 0.32, x, y + g * 0.34);
  ctx.quadraticCurveTo(x - g * 0.46, y + g * 0.32, x - g * 0.46, y - g * 0.1);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = g * 0.07;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y + g * 0.38);
  ctx.lineTo(x, y + g * 0.85);
  ctx.moveTo(x - g * 0.25, y + g * 0.88);
  ctx.lineTo(x + g * 0.25, y + g * 0.88);
  ctx.stroke();
}

function diner(
  ctx: CanvasRenderingContext2D,
  x: number,
  yS: number, // top of the shoulders
  s: number, // half the shoulder width
  bottom: number,
  p: Diner,
) {
  const hr = s * 0.64;
  const hy = yS - 0.16 * s - hr;
  // Long hair falls behind the shoulders.
  ctx.fillStyle = p.hair;
  if (p.style === "long") {
    ctx.beginPath();
    ctx.roundRect(
      x - hr * 1.12,
      hy - hr * 0.4,
      hr * 2.24,
      yS + 0.7 * s - (hy - hr * 0.4),
      hr * 0.9,
    );
    ctx.fill();
  }
  // Christmas jumper.
  ctx.fillStyle = p.top;
  ctx.beginPath();
  ctx.roundRect(x - s, yS, 2 * s, bottom - yS, [
    s * 0.75,
    s * 0.75,
    p.rounded ? s * 0.4 : 0,
    p.rounded ? s * 0.4 : 0,
  ]);
  ctx.fill();
  if (!p.back) {
    const zy = yS + 0.62 * s;
    const z = s * 0.2;
    ctx.fillStyle = "rgba(255,244,224,0.92)";
    ctx.beginPath();
    for (let zx = x - s * 0.9; zx < x + s * 0.9 - z / 2; zx += z) {
      ctx.moveTo(zx, zy);
      ctx.lineTo(zx + z / 2, zy - z * 0.7);
      ctx.lineTo(zx + z, zy);
    }
    ctx.fill();
    for (let dx = -0.6; dx <= 0.61; dx += 0.3) {
      ctx.beginPath();
      ctx.arc(x + dx * s, zy + s * 0.22, s * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    // Neck.
    ctx.fillStyle = p.skin;
    ctx.fillRect(x - hr * 0.28, hy + hr * 0.5, hr * 0.56, yS - hy - hr * 0.3);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.beginPath();
    ctx.ellipse(x, yS + s * 0.04, hr * 0.42, s * 0.12, 0, 0, Math.PI);
    ctx.fill();
  }
  if (p.back) {
    // Seen from behind: ears, then the back of the head.
    ctx.fillStyle = p.skin;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + d * hr * 0.98, hy + hr * 0.1, hr * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(x, hy, hr * 1.02, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(x, hy - hr * 0.06, hr * 1.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.ellipse(x, hy + hr * 0.12, hr * 0.88, hr * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fringe.
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.ellipse(
      x + hr * 0.12,
      hy - hr * 0.5,
      hr * 0.96,
      hr * 0.45,
      -0.12,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = p.hair;
  if (p.style === "bun") {
    ctx.beginPath();
    ctx.arc(x, hy - hr * 1.1, hr * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.style === "curly")
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.95 + (k / 8) * 1.1);
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(a) * hr * 1.02,
        hy - hr * 0.06 + Math.sin(a) * hr * 1.02,
        hr * 0.3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  if (p.style === "long" && p.back) {
    ctx.beginPath();
    ctx.roundRect(x - hr * 1.02, hy, hr * 2.04, hr * 1.7, [
      0,
      0,
      hr * 0.8,
      hr * 0.8,
    ]);
    ctx.fill();
  }
  if (!p.back) {
    // Happy closed eyes, a smile, rosy cheeks.
    ctx.strokeStyle = "#2a1a12";
    ctx.lineWidth = hr * 0.1;
    ctx.lineCap = "round";
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        x + d * hr * 0.34,
        hy + hr * 0.16,
        hr * 0.14,
        Math.PI * 1.1,
        Math.PI * 1.9,
      );
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, hy + hr * 0.36, hr * 0.26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,90,120,0.35)";
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + d * hr * 0.55, hy + hr * 0.42, hr * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Paper crown from a cracker.
  const cw = hr * 1.5;
  const ch = hr * 0.52;
  const cb = hy - hr * 0.62;
  ctx.fillStyle = p.crown;
  ctx.beginPath();
  ctx.moveTo(x - cw / 2, cb);
  ctx.lineTo(x - cw / 2, cb - ch);
  for (let k = 1; k <= 6; k++)
    ctx.lineTo(x - cw / 2 + (k * cw) / 6, k % 2 ? cb - ch * 0.4 : cb - ch);
  ctx.lineTo(x + cw / 2, cb);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(x - cw / 2, cb - ch * 0.28, cw, ch * 0.28);
  // A glass raised for a toast.
  if (p.raise) {
    const d = p.raise;
    const hx = x + d * s * 1.2;
    const hhy = yS - s * 1.05;
    ctx.strokeStyle = p.top;
    ctx.lineWidth = s * 0.42;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + d * s * 0.7, yS + s * 0.4);
    ctx.lineTo(hx, hhy + s * 0.2);
    ctx.stroke();
    wineGlass(ctx, hx + d * s * 0.05, hhy - s * 0.42, s * 0.62, "#c2304a");
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(hx, hhy + s * 0.02, s * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }
}

function feast(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
) {
  // The scene is about 0.88 wide by 0.47 tall (in scene widths): fit it.
  const w = Math.min(bw / 0.88, bh / 0.47);
  const cx = bx + bw / 2;
  const ty = by + (bh - 0.47 * w) / 2 + 0.27 * w;
  const rx = w * 0.36;
  const ry = w * 0.1;
  const glow = ctx.createRadialGradient(cx, ty - ry, 0, cx, ty - ry, w * 0.5);
  glow.addColorStop(
    0,
    L.dark ? "rgba(255,196,110,0.32)" : "rgba(255,255,255,0.4)",
  );
  glow.addColorStop(1, "rgba(255,196,110,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - w * 0.5, ty - ry - w * 0.5, w, w);

  const s = w * 0.058;
  const backY = ty - ry - s * 0.95;
  const SKIN = [
    "#f3cfb1",
    "#c68658",
    "#8d5a3b",
    "#e8b48c",
    "#5e3a24",
    "#f6d9c2",
    "#a86c45",
    "#d9a07a",
  ];
  const HAIR = [
    "#2a1a12",
    "#e3b04b",
    "#1a1a1a",
    "#a8452b",
    "#6b3e1f",
    "#1a1a1a",
    "#d8d2c4",
    "#3b2618",
  ];
  const TOPS = [
    "#d8424a",
    "#2f7049",
    PINK,
    "#1d9aa0",
    "#d8424a",
    "#e0a31a",
    "#2f7049",
    "#7a4fd6",
  ];
  const CROWNS = [YELLOW, PINK, CYAN, "#7ee08a"];
  const STYLES: Diner["style"][] = [
    "short",
    "long",
    "curly",
    "bun",
    "short",
    "long",
    "short",
    "curly",
  ];
  const who = (i: number, extra: Partial<Diner> = {}): Diner => ({
    skin: SKIN[i],
    hair: HAIR[i],
    top: TOPS[i],
    crown: CROWNS[i % CROWNS.length],
    style: STYLES[i],
    ...extra,
  });

  // Ends of the table, then the back row.
  diner(
    ctx,
    cx - rx * 0.98,
    ty - ry * 0.55 - s * 0.9,
    s * 1.05,
    ty + ry * 0.55,
    who(6, { rounded: true }),
  );
  diner(
    ctx,
    cx + rx * 0.98,
    ty - ry * 0.55 - s * 0.9,
    s * 1.05,
    ty + ry * 0.55,
    who(7, { rounded: true }),
  );
  const backs = [-0.72, -0.25, 0.25, 0.72];
  backs.forEach((f, i) =>
    diner(
      ctx,
      cx + f * rx,
      backY,
      s,
      ty,
      who(i, i === 1 ? { raise: 1 } : i === 2 ? { raise: -1 } : {}),
    ),
  );
  // Clink.
  ctx.strokeStyle = "rgba(255,240,180,0.9)";
  ctx.lineWidth = w * 0.003;
  for (const a of [-2.3, -1.57, -0.84]) {
    ctx.beginPath();
    ctx.moveTo(
      cx + Math.cos(a) * s * 0.55,
      backY - s * 1.6 + Math.sin(a) * s * 0.55,
    );
    ctx.lineTo(
      cx + Math.cos(a) * s * 0.9,
      backY - s * 1.6 + Math.sin(a) * s * 0.9,
    );
    ctx.stroke();
  }

  // The table: shadow, cloth with its drop, runner.
  const drop = ry * 0.32;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(cx, ty + drop + ry * 0.4, rx * 1.05, ry * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e6d3b3";
  ctx.beginPath();
  ctx.ellipse(cx, ty + drop, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - rx, ty, rx * 2, drop);
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.ellipse(cx, ty, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(216,66,74,0.85)";
  ctx.beginPath();
  ctx.ellipse(cx, ty, rx * 0.9, ry * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Plates in front of each seat.
  const plate = (px: number, py: number, k: number) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(px, py, s * 0.62, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(201,150,42,0.7)";
    ctx.lineWidth = s * 0.04;
    ctx.beginPath();
    ctx.ellipse(px, py, s * 0.46, s * 0.14, 0, 0, Math.PI * 2);
    ctx.stroke();
    const food = ["#3e8a59", "#f08a24", "#c2304a", "#e0a31a"];
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = food[(j + k) % 4];
      ctx.beginPath();
      ctx.ellipse(
        px + (j - 1.5) * s * 0.18,
        py - s * 0.02 * (j % 2),
        s * 0.1,
        s * 0.06,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  };
  backs.forEach((f, i) => plate(cx + f * rx, ty - ry * 0.52, i));
  plate(cx - rx * 0.78, ty + ry * 0.05, 1);
  plate(cx + rx * 0.78, ty + ry * 0.05, 2);
  // Hands on the table.
  ctx.fillStyle = SKIN[0];
  backs.forEach((f, i) => {
    ctx.fillStyle = SKIN[i];
    for (const d of i === 1 ? [-1] : i === 2 ? [1] : [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        cx + f * rx + d * s * 0.72,
        ty - ry * 0.62,
        s * 0.17,
        s * 0.11,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
  // Roast veg platter, salad bowl, candles in the middle.
  ctx.fillStyle = "#b07a3a";
  ctx.beginPath();
  ctx.ellipse(cx, ty + ry * 0.05, s * 1.25, s * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(cx, ty, s * 1.15, s * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  const veg = ["#f08a24", "#e0a31a", "#3e8a59", "#c2304a", "#8a4b2a"];
  for (let j = 0; j < 14; j++) {
    ctx.fillStyle = veg[j % veg.length];
    const a = j * 2.4;
    const rr = (j % 4) / 4;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(a) * s * 0.8 * rr,
      ty - s * 0.04 + Math.sin(a) * s * 0.18 * rr,
      s * 0.14,
      s * 0.09,
      a,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  for (const d of [-1, 1]) {
    const bx = cx + d * s * 2.2;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(bx, ty + ry * 0.1, s * 0.5, s * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3e8a59";
    ctx.beginPath();
    ctx.ellipse(bx, ty + ry * 0.05, s * 0.42, s * 0.2, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#c2304a";
    ctx.beginPath();
    ctx.arc(bx + s * 0.12, ty + ry * 0.0 - s * 0.08, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    // Candle.
    const kx = cx + d * s * 1.35;
    const ky = ty - ry * 0.25;
    ctx.fillStyle = CREAM;
    ctx.fillRect(kx - s * 0.09, ky - s * 0.9, s * 0.18, s * 0.9);
    ctx.fillStyle = "#c9962a";
    ctx.beginPath();
    ctx.ellipse(kx, ky, s * 0.22, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    glowDot(ctx, kx, ky - s * 1.02, s * 0.1, "#fff2c4", "rgba(255,200,90,0.8)");
  }
}

function candle(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  cw: number,
  ch: number,
  colour: string,
  u: number,
) {
  const top = base - ch;
  const g = ctx.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
  g.addColorStop(0, shade(colour));
  g.addColorStop(0.35, colour);
  g.addColorStop(1, shade(colour));
  ctx.fillStyle = g;
  ctx.fillRect(x - cw / 2, top, cw, ch);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(x, top, cw / 2, cw * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wick, glow, flame.
  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = 2 * u;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, top - 8 * u);
  ctx.stroke();
  const fy = top - 26 * u;
  const halo = ctx.createRadialGradient(x, fy, 0, x, fy, 120 * u);
  halo.addColorStop(0, "rgba(255,200,90,0.45)");
  halo.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(x - 120 * u, fy - 120 * u, 240 * u, 240 * u);
  ctx.fillStyle = "#ffb627";
  ctx.beginPath();
  ctx.moveTo(x, fy - 26 * u);
  ctx.quadraticCurveTo(x + 13 * u, fy + 2 * u, x, fy + 16 * u);
  ctx.quadraticCurveTo(x - 13 * u, fy + 2 * u, x, fy - 26 * u);
  ctx.fill();
  ctx.fillStyle = "#fff6c8";
  ctx.beginPath();
  ctx.ellipse(x, fy + 6 * u, 4.5 * u, 9 * u, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The lunch table along the bottom. Returns the y of its back edge.
function table(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tableH: number,
  u: number,
  rnd: () => number,
  candlesTo: number, // how far in from each side the candles reach
) {
  const top = h - tableH;
  const surf = tableH * 0.36;
  const front = top + surf;
  // Shadow on the wall behind the table.
  const sh = ctx.createLinearGradient(0, top - 50 * u, 0, top);
  sh.addColorStop(0, "rgba(0,0,0,0)");
  sh.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = sh;
  ctx.fillRect(0, top - 50 * u, w, 50 * u);
  // Tabletop (cloth seen from above), lighter at the back.
  const tg = ctx.createLinearGradient(0, top, 0, front);
  tg.addColorStop(0, "#efe1c6");
  tg.addColorStop(1, CREAM);
  ctx.fillStyle = tg;
  ctx.fillRect(0, top, w, surf);
  // Runner along the middle with gold edges.
  const ry = top + surf * 0.3;
  const rh = surf * 0.42;
  ctx.fillStyle = L.RIBBON === NAVY ? "#16245a" : L.RIBBON;
  ctx.fillRect(0, ry, w, rh);
  ctx.fillStyle = "#e0b83a";
  ctx.fillRect(0, ry, w, 3 * u);
  ctx.fillRect(0, ry + rh - 3 * u, w, 3 * u);
  // The cloth hanging down at the front, with soft folds.
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, front, w, h - front);
  const fold = 120 * u;
  for (let x = 0; x < w; x += fold) {
    const f = ctx.createLinearGradient(x, 0, x + fold, 0);
    f.addColorStop(0, "rgba(120,90,40,0)");
    f.addColorStop(0.5, "rgba(120,90,40,0.12)");
    f.addColorStop(1, "rgba(120,90,40,0)");
    ctx.fillStyle = f;
    ctx.fillRect(x, front, fold, h - front);
  }
  const edge = ctx.createLinearGradient(0, front, 0, front + 24 * u);
  edge.addColorStop(0, "rgba(120,90,40,0.25)");
  edge.addColorStop(1, "rgba(120,90,40,0)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, front, w, 24 * u);
  // An embroidered band near the top of the drop.
  const band = front + 26 * u;
  ctx.fillStyle = L.RIBBON === NAVY ? PINK : L.RIBBON;
  ctx.fillRect(0, band, w, 8 * u);
  ctx.fillStyle = "#2f7049";
  for (let x = 14 * u; x < w; x += 34 * u) {
    ctx.beginPath();
    ctx.moveTo(x, band + 16 * u);
    ctx.lineTo(x + 8 * u, band + 26 * u);
    ctx.lineTo(x, band + 36 * u);
    ctx.lineTo(x - 8 * u, band + 26 * u);
    ctx.closePath();
    ctx.fill();
  }

  // Place settings across the middle: plate, food, glass; crackers between.
  const midY = top + surf * 0.52;
  const start = candlesTo + 40 * u;
  const end = w - candlesTo - 40 * u;
  const room = end - start;
  const n = Math.max(2, Math.floor(room / (210 * u)));
  const step = room / n;
  const plateR = Math.min(78 * u, step * 0.34);
  for (let i = 0; i < n; i++) {
    const x = start + step * (i + 0.5);
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.beginPath();
    ctx.ellipse(x, midY + 6 * u, plateR, plateR * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(x, midY, plateR, plateR * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(201,162,39,0.8)";
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.ellipse(x, midY, plateR * 0.78, plateR * 0.23, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Roast veg and greens.
    const bits = ["#e8742f", "#f2b33d", "#7fbf5a", "#a8324a", "#4f9a4a"];
    for (let k = 0; k < 7; k++) {
      ctx.fillStyle = bits[k % bits.length];
      ctx.beginPath();
      ctx.ellipse(
        x + (rnd() - 0.5) * plateR * 0.95,
        midY - plateR * 0.06 + (rnd() - 0.5) * plateR * 0.16,
        plateR * (0.1 + rnd() * 0.06),
        plateR * 0.06,
        rnd() * 0.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    // A glass behind and to the right.
    const gx = x + plateR * 0.95;
    const gy = top + surf * 0.32;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(gx - 13 * u, gy - 58 * u);
    ctx.lineTo(gx + 13 * u, gy - 58 * u);
    ctx.quadraticCurveTo(gx + 14 * u, gy - 26 * u, gx + 2 * u, gy - 22 * u);
    ctx.lineTo(gx + 2 * u, gy - 4 * u);
    ctx.lineTo(gx + 10 * u, gy);
    ctx.lineTo(gx - 10 * u, gy);
    ctx.lineTo(gx - 2 * u, gy - 4 * u);
    ctx.lineTo(gx - 2 * u, gy - 22 * u);
    ctx.quadraticCurveTo(gx - 14 * u, gy - 26 * u, gx - 13 * u, gy - 58 * u);
    ctx.fill();
    ctx.fillStyle = "rgba(255,71,185,0.55)";
    ctx.beginPath();
    ctx.moveTo(gx - 12 * u, gy - 44 * u);
    ctx.lineTo(gx + 12 * u, gy - 44 * u);
    ctx.quadraticCurveTo(gx + 12 * u, gy - 26 * u, gx, gy - 24 * u);
    ctx.quadraticCurveTo(gx - 12 * u, gy - 26 * u, gx - 12 * u, gy - 44 * u);
    ctx.fill();
    // A cracker in front of every other plate.
    if (i % 2 === 0) {
      const cx = x - plateR * 0.25;
      const cy = top + surf * 0.88;
      const c = BAUBLES[(i / 2) % 3];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.12);
      ctx.fillStyle = c;
      ctx.fillRect(-34 * u, -8 * u, 68 * u, 16 * u);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 34 * u, -6 * u);
        ctx.lineTo(side * 52 * u, -11 * u);
        ctx.lineTo(side * 52 * u, 11 * u);
        ctx.lineTo(side * 34 * u, 6 * u);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#e0b83a";
      ctx.fillRect(-24 * u, -8 * u, 5 * u, 16 * u);
      ctx.fillRect(19 * u, -8 * u, 5 * u, 16 * u);
      ctx.restore();
    }
  }
  return top;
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

export function drawLunch(canvas: HTMLCanvasElement, o: Options) {
  const { w, h, t } = o;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const wide = w / h > 1.3;
  const story = h > w * 1.6;
  const u = (wide ? h : w) / 1080;
  const colours = o.colours ?? "navy";
  L = LOOKS[colours];
  const rnd = seeded(2512);
  const kicker = val(t.kicker).toUpperCase();
  const heading = val(t.heading);
  const script = val(t.script);
  const when = val(t.when).toUpperCase();
  const tagline = val(t.tagline).toUpperCase();
  const where = val(t.place);
  const footer = val(t.footer);
  const photo = o.shape === "none" ? null : o.photo;
  const box = o.shape !== "none" && !photo && !!o.placeholder;

  // Wallpaper: soft stripes and little dots, darker at the top, a warm
  // candlelit glow low down.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, L.WALL_TOP);
  bg.addColorStop(0.55, L.WALL);
  bg.addColorStop(1, L.WALL);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const stripe = 64 * u;
  ctx.fillStyle = L.dark ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.16)";
  for (let x = 0; x < w; x += stripe * 2) ctx.fillRect(x, 0, stripe, h);
  ctx.fillStyle = L.dark ? "rgba(255,217,15,0.07)" : "rgba(7,17,48,0.06)";
  for (let x = stripe; x < w; x += stripe * 2)
    for (let y = 30 * u; y < h; y += 60 * u) {
      ctx.beginPath();
      ctx.arc(
        x + stripe / 2,
        y + ((x / stripe) % 4 === 1 ? 30 * u : 0),
        4 * u,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  const warm = ctx.createRadialGradient(
    w / 2,
    h,
    0,
    w / 2,
    h,
    Math.max(w, h) * 0.75,
  );
  warm.addColorStop(
    0,
    L.dark ? "rgba(255,170,70,0.3)" : "rgba(255,190,90,0.25)",
  );
  warm.addColorStop(1, "rgba(255,170,70,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, w, h);
  // Darker corners.
  const vig = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.4,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.8,
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, L.dark ? "rgba(0,0,0,0.4)" : "rgba(0,0,0,0.12)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h);

  const lt = (story ? 110 : 0) * u;
  garland(ctx, w, lt - 6 * u, u, rnd);

  // The table and its candles along the bottom.
  const tableH = (wide ? 200 : story ? 320 : 215) * u;
  const candleZone = (wide ? 230 : 170) * u;
  const tableTop = table(ctx, w, h, tableH, u, rnd, candleZone);
  const cand: [number, number, string][] = [
    [0.3, 1.0, CREAM],
    [0.62, 0.74, PINK],
    [0.92, 0.52, CREAM],
  ];
  const candleBase = tableTop + tableH * 0.36 * 0.55;
  for (const side of [0, 1])
    for (const [f, hf, c] of cand) {
      const x = side ? w - f * candleZone : f * candleZone;
      candle(
        ctx,
        x,
        candleBase,
        36 * u,
        (wide ? 200 : story ? 260 : 220) * u * hf,
        c,
        u,
      );
    }
  // A sprig of pine at the candles' feet.
  for (const side of [0, 1]) {
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k < 22; k++) {
      const x = 14 * u + k * ((candleZone - 10 * u) / 22);
      pts.push({
        x: side ? w - x : x,
        y: candleBase + Math.sin(k / 2) * 5 * u,
      });
    }
    pine(ctx, pts, 34 * u, rnd);
  }

  // The footer on the hanging cloth.
  const cx0 = wide ? 60 * u : 0;
  const colW = wide ? w * 0.5 - 60 * u : w;
  const cx = cx0 + colW / 2;
  const pad = 70 * u;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (footer) {
    const s = fitOne(
      ctx,
      footer,
      (n) => `${n}px ${SANS}`,
      26 * u,
      16 * u,
      w - 2 * pad - 60 * u,
    );
    const fw = ctx.measureText(footer).width + 56 * u;
    const fh = s * 1.9;
    const front = tableTop + tableH * 0.36;
    const fy = front + (h - front) * (story ? 0.48 : 0.56) - fh / 2;
    ctx.fillStyle = NAVY;
    ctx.beginPath();
    ctx.roundRect(w / 2 - fw / 2, fy, fw, fh, fh / 2);
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.textBaseline = "middle";
    ctx.fillText(footer, w / 2, fy + fh / 2 + s * 0.04);
    ctx.textBaseline = "alphabetic";
  }

  if (o.mark) logo(ctx, o.mark, 34 * u, lt + (wide ? 150 : 160) * u, 60 * u);

  // Words from the top down.
  let y = (wide ? 230 : story ? 380 : 212) * u;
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
    ctx.fillStyle = L.SOFT;
    ctx.fillText(kicker, cx, y);
    spaced(ctx, 0);
    y += s;
  }
  if (heading) {
    const s = fitOne(
      ctx,
      heading,
      (n) => `${n}px ${SERIF}`,
      (wide ? 140 : story ? 150 : 132) * u,
      56 * u,
      colW - 2 * pad,
    );
    ctx.fillStyle = L.INK;
    if (L.dark) {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 16 * u;
      ctx.shadowOffsetY = 4 * u;
    }
    ctx.fillText(heading, cx, y + s * 0.84);
    ctx.shadowColor = "transparent";
    y += s * 0.94;
  }
  if (script) {
    const s = fitOne(
      ctx,
      script,
      (n) => `${n}px ${SCRIPT}`,
      (wide ? 120 : story ? 130 : 112) * u,
      48 * u,
      (colW - 2 * pad) * 0.9,
    );
    ctx.save();
    ctx.translate(cx + 16 * u, y + s * 0.8);
    ctx.rotate(-0.05);
    ctx.fillStyle = L.SCRIPT;
    ctx.shadowColor = L.dark ? "rgba(255,201,77,0.5)" : "rgba(255,255,255,0.6)";
    ctx.shadowBlur = 22 * u;
    ctx.fillText(script, 0, 0);
    ctx.restore();
    y += s * 1.18;
  }
  if (when) {
    y += 14 * u;
    const s = fitOne(
      ctx,
      when,
      (n) => `${n}px ${SANS}`,
      34 * u,
      18 * u,
      colW - 2 * pad - 120 * u,
    );
    y += ribbon(ctx, cx, y, when, s, u);
  }

  // Place and the small line, from the table up.
  let bottom = tableTop - (wide ? 40 : story ? 50 : 28) * u;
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
    ctx.fillStyle = CREAM;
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
    ctx.fillStyle = CREAM;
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

  // The picture on the wall.
  let mx0: number, mx1: number, my0: number, my1: number;
  if (wide) {
    mx0 = w * 0.52;
    mx1 = w - candleZone - 10 * u;
    my0 = 230 * u;
    my1 = tableTop - 40 * u;
  } else {
    mx0 = 0;
    mx1 = w;
    my0 = y + 62 * u; // room for the wire and nail
    my1 = bottom - 16 * u;
  }
  const roomW = mx1 - mx0;
  const roomH = my1 - my0;
  const mcx = (mx0 + mx1) / 2;
  const mcy = (my0 + my1) / 2;
  if (photo || box) {
    const ratio = o.shape === "portrait" ? 4 / 5 : 3 / 2;
    const extra = 2 * (16 + 34) * u;
    const pw = Math.max(
      80 * u,
      Math.min(
        roomW * (wide ? 0.88 : 0.82) - extra,
        (roomH - extra - 20 * u) * ratio,
      ),
    );
    frame(
      ctx,
      photo,
      mcx,
      mcy + 10 * u,
      pw,
      pw / ratio,
      u,
      box ? colours : null,
    );
  } else {
    // No photo: friends in paper crowns round the table.
    feast(ctx, mx0, my0 - 20 * u, roomW, roomH + 20 * u);
  }
}
