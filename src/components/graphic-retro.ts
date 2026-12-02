// Style 11 in the graphic maker (Kai, 2 Dec 2026: book covers as design
// inspiration, first a retro paperback; "should have wtf branding though").
// WTF yellow with grain, a chunky soft serif heading in navy with a thick
// white outline and a pink offset shadow, spaced capitals underneath, the
// date in a pink serif bottom left and the details small bottom right.
// Photo versions (landscape / portrait) put the photo in a white-bordered
// frame with the same pink offset; no photo = words only.

import { cover, grain } from "@/components/graphic-poster";
import {
  fmt,
  place,
  shortTitle,
  timeRange,
  where,
  type PhotoStyleEvent,
  type TextField,
  type Texts,
} from "@/components/graphic-photo-styles";
import type { XmasPhoto } from "@/components/graphic-christmas";

const CHUNKY = '"WTF Retro Chunky", "Cooper Black", Georgia, serif';
const SERIF = '"WTF Retro Serif", Georgia, serif';
const SANS = '"WTF Retro Sans", "Helvetica Neue", Arial, sans-serif';

const YELLOW = "#ffd90f";
const NAVY = "#071130";
const PINK = "#ff47b9";
const PINK_INK = "#c8007f";
const WHITE = "#ffffff";
const CYAN = "#2fd9df";

// Colour choices (Kai, 2 Dec 2026: "more colour options"), WTF colours only.
export type RetroLook = {
  label: string;
  swatch: [string, string];
  bg: string;
  head: string; // heading letters
  outline: string; // heading outline
  shadow: string; // heading shadow, photo block, badge offset
  text: string; // tagline, details, footer
  date: string;
  sheen: number; // strength of the paper sheen
};
export type RetroColours = "yellow" | "pink" | "cyan" | "navy" | "cream";
export const RETRO_LOOKS: Record<RetroColours, RetroLook> = {
  yellow: {
    label: "Yellow",
    swatch: [YELLOW, PINK],
    bg: YELLOW,
    head: NAVY,
    outline: WHITE,
    shadow: PINK,
    text: NAVY,
    date: PINK_INK,
    sheen: 1,
  },
  pink: {
    label: "Pink",
    swatch: [PINK, YELLOW],
    bg: PINK,
    head: NAVY,
    outline: WHITE,
    shadow: YELLOW,
    text: NAVY,
    date: WHITE,
    sheen: 0.8,
  },
  cyan: {
    label: "Cyan",
    swatch: [CYAN, PINK],
    bg: CYAN,
    head: NAVY,
    outline: WHITE,
    shadow: PINK,
    text: NAVY,
    date: PINK_INK,
    sheen: 0.8,
  },
  navy: {
    label: "Navy",
    swatch: [NAVY, PINK],
    bg: NAVY,
    head: PINK,
    outline: WHITE,
    shadow: YELLOW,
    text: WHITE,
    date: YELLOW,
    sheen: 0.4,
  },
  cream: {
    label: "Cream",
    swatch: ["#fff3dc", PINK],
    bg: "#fff3dc",
    head: PINK,
    outline: WHITE,
    shadow: NAVY,
    text: NAVY,
    date: PINK_INK,
    sheen: 0.6,
  },
};
// The look being drawn (set at the start of drawRetro).
let L: RetroLook = RETRO_LOOKS.yellow;

let fontsReady: Promise<void> | null = null;
export function loadRetroFonts() {
  fontsReady ??= Promise.all([
    new FontFace(
      "WTF Retro Chunky",
      "url(/fonts/fraunces-soft-black.woff2)",
    ).load(),
    new FontFace("WTF Retro Serif", "url(/fonts/gloock.woff2)").load(),
    new FontFace("WTF Retro Sans", "url(/fonts/poppins-semibold.woff2)").load(),
  ])
    .then((faces) => faces.forEach((f) => document.fonts.add(f)))
    .catch(() => {
      fontsReady = null;
    });
  return fontsReady;
}

export function retroFields(
  e: PhotoStyleEvent,
  tz: string,
  recap: boolean,
  handle: string | null,
): TextField[] {
  const city = (e.community ?? "")
    .replace(/^(we the free|wtf)\s+/i, "")
    .split(",")[0]
    .trim();
  const suburb = where(e).split(", ").pop() ?? "";
  return [
    {
      key: "heading",
      label: "Heading",
      value: shortTitle(e.title, e.community),
      wide: true,
    },
    {
      key: "tagline",
      label: "Line under it",
      value: recap
        ? "Thank you for coming"
        : `${e.typeName ?? "A We The Free event"}. Everyone is welcome.`,
      wide: true,
    },
    {
      key: "date",
      label: "Date",
      value: fmt(e.startsAt, tz, {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).replace(",", ""),
    },
    { key: "time", label: "Time", value: recap ? "" : timeRange(e, tz) },
    {
      key: "place",
      label: "Place",
      value: [place(e), suburb].filter(Boolean).join(", "),
      wide: true,
    },
    {
      key: "footer",
      label: "Bottom line",
      value: [
        `We The Free ${city}`.trim(),
        handle ? `@${handle}` : "",
        "www.activism.wtf",
      ]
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
  // No photo yet: draw a "drop a photo here" box in its place (preview).
  placeholder?: boolean;
  look?: RetroColours;
};

const val = (s: string | undefined) => (s ?? "").trim();

function spaced(ctx: CanvasRenderingContext2D, px: number) {
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
    `${px}px`;
}

// Greedy word wrap at the current font.
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !line) line = t;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// The biggest heading size whose lines fit the box (max lines, height).
function fitHeading(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxH: number,
  maxLines: number,
  start: number,
) {
  for (let s = start; s >= 40; s -= 4) {
    ctx.font = `${s}px ${CHUNKY}`;
    // Room for the outline and shadow on the right.
    const lines = wrap(ctx, text, maxW - s * 0.12);
    const tooWide = lines.some((l) => ctx.measureText(l).width > maxW);
    if (lines.length <= maxLines && lines.length * s * 0.98 <= maxH && !tooWide)
      return { size: s, lines };
  }
  ctx.font = `40px ${CHUNKY}`;
  return { size: 40, lines: wrap(ctx, text, maxW) };
}

// Navy letters, thick white outline, pink offset shadow (also outlined).
function heading(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  size: number,
  x: number,
  y: number,
  align: CanvasTextAlign = "left",
) {
  ctx.save();
  ctx.font = `${size}px ${CHUNKY}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  const lead = size * 0.98;
  const dx = -size * 0.07;
  const dy = size * 0.11;
  const stroke = size * 0.13;
  lines.forEach((l, i) => {
    const by = y + size * 0.8 + i * lead;
    // Shadow: white outline, then pink.
    ctx.lineWidth = stroke;
    ctx.strokeStyle = L.outline;
    ctx.strokeText(l, x + dx, by + dy);
    ctx.fillStyle = L.shadow;
    ctx.fillText(l, x + dx, by + dy);
  });
  lines.forEach((l, i) => {
    const by = y + size * 0.8 + i * lead;
    ctx.lineWidth = stroke;
    ctx.strokeStyle = L.outline;
    ctx.strokeText(l, x, by);
    ctx.fillStyle = L.head;
    ctx.fillText(l, x, by);
  });
  ctx.restore();
  return lines.length * lead + dy + stroke / 2;
}

// Spaced capitals, wrapped; returns the height used.
function caps(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  colour?: string,
  maxLines = 3,
) {
  if (!text) return 0;
  ctx.save();
  ctx.font = `${size}px ${SANS}`;
  spaced(ctx, size * 0.12);
  ctx.fillStyle = colour ?? L.text;
  ctx.textBaseline = "top";
  const lines = wrap(ctx, text.toUpperCase(), maxW).slice(0, maxLines);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * 1.32));
  ctx.restore();
  return lines.length * size * 1.32;
}

// Rounded photo with a white border and the pink offset block behind.
function framed(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  u: number,
) {
  const r = 26 * u;
  const off = 18 * u;
  ctx.save();
  ctx.fillStyle = L.shadow;
  ctx.beginPath();
  ctx.roundRect(x - off, y + off, w, h, r);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  const b = 12 * u;
  ctx.beginPath();
  ctx.roundRect(x + b, y + b, w - 2 * b, h - 2 * b, r - b / 2);
  if (img) {
    ctx.clip();
    cover(ctx, img, x + b, y + b, w - 2 * b, h - 2 * b);
  } else {
    // Placeholder: pale yellow, dashed edge, a picture icon and the words.
    ctx.fillStyle = L.bg === YELLOW ? "#fff6c2" : "rgba(255,255,255,0.85)";
    ctx.fill();
    ctx.setLineDash([18 * u, 12 * u]);
    ctx.lineWidth = 4 * u;
    ctx.strokeStyle = "rgba(7,17,48,0.45)";
    ctx.stroke();
    ctx.setLineDash([]);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const s = Math.min(w, h) * 0.16;
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 5 * u;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.roundRect(cx - s, cy - s * 1.1, s * 2, s * 1.5, 10 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.8, cy + s * 0.2);
    ctx.lineTo(cx - s * 0.2, cy - s * 0.4);
    ctx.lineTo(cx + s * 0.3, cy + s * 0.05);
    ctx.lineTo(cx + s * 0.5, cy - s * 0.15);
    ctx.lineTo(cx + s * 0.8, cy + s * 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * 0.45, cy - s * 0.65, s * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    const fs = Math.max(20 * u, Math.min(34 * u, w / 14));
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `${fs}px ${SANS}`;
    ctx.fillText("Drop a photo here", cx, cy + s * 0.7, w - 4 * b);
    ctx.font = `${fs * 0.72}px ${SANS}`;
    ctx.globalAlpha = 0.7;
    ctx.fillText(
      "or click to search photos · Ctrl+V to paste",
      cx,
      cy + s * 0.7 + fs * 1.4,
      w - 4 * b,
    );
  }
  ctx.restore();
}

// Bottom row: big pink serif date (two lines) left, details right.
function bottom(
  ctx: CanvasRenderingContext2D,
  t: Texts,
  x: number,
  right: number,
  base: number,
  u: number,
) {
  const date = val(t.date);
  const [d1, ...rest] = date.split(" ");
  const d2 = rest.join(" ");
  let size = 84 * u;
  const maxW = (right - x) * 0.58;
  ctx.save();
  for (; size > 40 * u; size -= 2 * u) {
    ctx.font = `${size}px ${SERIF}`;
    if (
      ctx.measureText(d1 ?? "").width <= maxW &&
      ctx.measureText(d2).width <= maxW
    )
      break;
  }
  ctx.fillStyle = L.date;
  ctx.textBaseline = "alphabetic";
  if (date) {
    if (d2) {
      ctx.fillText(d1, x, base - size * 0.95);
      ctx.fillText(d2, x, base);
    } else ctx.fillText(d1, x, base);
  }
  // Details, right aligned, small.
  const info = [val(t.time), val(t.place)].filter(Boolean);
  ctx.font = `${30 * u}px ${SANS}`;
  ctx.fillStyle = L.text;
  ctx.textAlign = "right";
  const lines = info.flatMap((s) => wrap(ctx, s, (right - x) * 0.36));
  lines
    .slice(-4)
    .reverse()
    .forEach((l, i) => ctx.fillText(l, right, base - i * 38 * u));
  ctx.restore();
  return date ? (d2 ? size * 1.9 : size) : lines.length * 38 * u;
}

function footer(
  ctx: CanvasRenderingContext2D,
  t: Texts,
  x: number,
  w: number,
  h: number,
  u: number,
) {
  const text = val(t.footer);
  if (!text) return 0;
  ctx.save();
  ctx.font = `${22 * u}px ${SANS}`;
  spaced(ctx, 3 * u);
  ctx.fillStyle = L.text;
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 0.8;
  ctx.fillText(text.toUpperCase(), x, h - 44 * u, w);
  ctx.restore();
  return 60 * u;
}

export function drawRetro(canvas: HTMLCanvasElement, o: Options) {
  const { w, h, t } = o;
  L = RETRO_LOOKS[o.look ?? "yellow"];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const wide = w > h;
  const u = (wide ? h : w) / 1080;
  const pad = 72 * u;

  // Yellow with a soft paper sheen and grain.
  ctx.fillStyle = L.bg;
  ctx.fillRect(0, 0, w, h);
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, `rgba(255,255,255,${0.18 * L.sheen})`);
  sheen.addColorStop(0.5, "rgba(255,255,255,0)");
  sheen.addColorStop(1, `rgba(255,150,0,${0.12 * L.sheen})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h);

  // WTF mark, full colour on a navy badge, top right.
  const markSize = 120 * u;
  const badge = () => {
    if (!o.mark) return;
    const cx = w - pad - markSize / 2;
    const cy = pad * 0.8 + markSize / 2;
    ctx.save();
    ctx.fillStyle = L.bg === NAVY ? PINK : L.shadow;
    ctx.beginPath();
    ctx.arc(cx - 6 * u, cy + 8 * u, markSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 6 * u;
    ctx.beginPath();
    ctx.arc(cx, cy, markSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const m = markSize * 0.72;
    ctx.drawImage(o.mark, cx - m / 2, cy - m / 2, m, m);
    ctx.restore();
  };
  badge();

  const photo = o.shape === "none" ? null : o.photo;
  const want = o.shape !== "none" && (!!o.photo || !!o.placeholder);
  const footH = footer(ctx, t, pad, w - 2 * pad, h, u);
  const base = h - 44 * u - footH - 24 * u; // bottom row baseline

  if (wide) {
    // Words left, photo right (when there is one).
    const photoW = want ? (o.shape === "portrait" ? w * 0.27 : w * 0.4) : 0;
    const textW = w - 2 * pad - (want ? photoW + pad : markSize + pad);
    const top = pad * 1.1;
    const f = fitHeading(
      ctx,
      val(t.heading),
      textW,
      h * (want ? 0.5 : 0.56),
      3,
      260 * u,
    );
    const hh = heading(ctx, f.lines, f.size, pad, top);
    caps(ctx, val(t.tagline), pad, top + hh + 26 * u, textW, 30 * u);
    bottom(ctx, t, pad, pad + textW, base, u);
    if (want) {
      const ph = h - 2 * pad - 40 * u;
      const pw = o.shape === "portrait" ? Math.min(photoW, ph * 0.8) : photoW;
      framed(
        ctx,
        photo,
        w - pad - pw,
        pad + markSize * 0.2 + 20 * u,
        pw,
        ph - markSize * 0.2,
        u,
      );
      badge(); // over the photo's corner
    }
    return;
  }

  const textW = w - 2 * pad;
  const top = pad * 0.8 + markSize + 28 * u;
  const story = h / w > 1.5;

  if (!want) {
    // Words only: a huge heading fills the top half.
    const f = fitHeading(
      ctx,
      val(t.heading),
      textW,
      h * (story ? 0.48 : 0.42),
      4,
      (story ? 300 : 260) * u,
    );
    // Centre heading + tagline in the room above the date.
    const tagSize = (story ? 42 : 36) * u;
    ctx.font = `${tagSize}px ${SANS}`;
    const tagLines = val(t.tagline)
      ? Math.min(3, wrap(ctx, val(t.tagline).toUpperCase(), textW * 0.9).length)
      : 0;
    const lead = f.size * 0.98;
    const block =
      f.lines.length * lead + f.size * 0.2 + 40 * u + tagLines * tagSize * 1.32;
    const room = base - 200 * u - top;
    const y0 = top + Math.max(0, (room - block) / 2) * (story ? 1 : 0.4);
    const hh = heading(ctx, f.lines, f.size, pad, y0);
    caps(ctx, val(t.tagline), pad, y0 + hh + 40 * u, textW * 0.9, tagSize);
    bottom(ctx, t, pad, w - pad, base, u);
    return;
  }

  if (o.shape === "portrait") {
    // Heading top; then the tagline left beside a tall photo right.
    const f = fitHeading(ctx, val(t.heading), textW, h * 0.27, 3, 200 * u);
    const hh = heading(ctx, f.lines, f.size, pad, top);
    const py = top + hh + 34 * u;
    const avail = base - 150 * u - py;
    const pw = Math.min(w * 0.5, avail * 0.8);
    const ph = Math.min(avail, pw * 1.25);
    framed(ctx, photo, w - pad - pw, py, pw, ph, u);
    caps(
      ctx,
      val(t.tagline),
      pad,
      py + 10 * u,
      w - 3 * pad - pw - 18 * u,
      32 * u,
      undefined,
      6,
    );
    bottom(ctx, t, pad, w - pad, base, u);
    return;
  }

  // Landscape: heading, wide photo, tagline, bottom row.
  const f = fitHeading(
    ctx,
    val(t.heading),
    textW,
    h * (story ? 0.24 : 0.22),
    3,
    190 * u,
  );
  const hh = heading(ctx, f.lines, f.size, pad, top);
  const py = top + hh + 30 * u;
  const tagH = val(t.tagline) ? 2 * 32 * u * 1.32 + 40 * u : 0;
  const avail = base - 150 * u - tagH - py;
  const pw = textW - 18 * u;
  const ph = Math.min(avail, pw * (story ? 1.0 : 0.72));
  framed(ctx, photo, pad + 18 * u, py, pw, ph, u);
  caps(ctx, val(t.tagline), pad, py + ph + 44 * u, textW, 32 * u, undefined, 2);
  bottom(ctx, t, pad, w - pad, base, u);
}
