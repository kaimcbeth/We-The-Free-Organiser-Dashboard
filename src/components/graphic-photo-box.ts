// The photo box every graphic maker style shares (Kai, 2 Dec 2026: every
// style gets Landscape photo / Portrait photo / No photo, and an empty box
// you can drop, paste or click a photo into).

import { cover } from "@/components/graphic-poster";
import { alpha, type Theme } from "@/components/graphic-colours";

export type PhotoShape = "landscape" | "portrait" | "none";

const SANS = '"WTF Retro Sans", "Helvetica Neue", Arial, sans-serif';
const NAVY = "#071130";

// The empty box: pale, dashed edge, a picture icon and what to do.
export function drawPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  u: number,
  theme: Theme,
  radius = 0,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = theme.dark
    ? "rgba(255,255,255,0.9)"
    : alpha("#ffffff", theme.bg === "#ffd90f" ? 0.55 : 0.8);
  ctx.fill();
  const inset = 10 * u;
  ctx.beginPath();
  ctx.roundRect(
    x + inset,
    y + inset,
    w - 2 * inset,
    h - 2 * inset,
    Math.max(0, radius - inset / 2),
  );
  ctx.setLineDash([18 * u, 12 * u]);
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = "rgba(7,17,48,0.45)";
  ctx.stroke();
  ctx.setLineDash([]);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h) * 0.14;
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
  ctx.fillText("Drop a photo here", cx, cy + s * 0.7, w - 4 * inset);
  ctx.font = `${fs * 0.72}px ${SANS}`;
  ctx.globalAlpha = 0.7;
  ctx.fillText(
    "or click to search photos · Ctrl+V to paste",
    cx,
    cy + s * 0.7 + fs * 1.4,
    w - 4 * inset,
  );
  ctx.restore();
}

// The photo cover-cropped into the box (rounded when radius > 0), or the
// placeholder when there's no photo yet and one is wanted.
export function photoOrBox(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  u: number,
  theme: Theme,
  placeholder: boolean,
  radius = 0,
) {
  if (img) {
    ctx.save();
    if (radius) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.clip();
    }
    cover(ctx, img, x, y, w, h);
    ctx.restore();
  } else if (placeholder) drawPlaceholder(ctx, x, y, w, h, u, theme, radius);
}

// A box of the chosen shape (landscape ≈ 3:2, portrait ≈ 4:5) inside the
// space a style has for its photo, centred; the space itself when the shape
// already fits it.
export function shapeIn(
  shape: PhotoShape,
  x: number,
  y: number,
  w: number,
  h: number,
  align: "center" | "top" | "bottom" = "center",
) {
  const want = shape === "portrait" ? 4 / 5 : 3 / 2;
  let bw = w;
  let bh = w / want;
  if (bh > h) {
    bh = h;
    bw = h * want;
  }
  const bx = x + (w - bw) / 2;
  const by =
    align === "top" ? y : align === "bottom" ? y + h - bh : y + (h - bh) / 2;
  return { x: bx, y: by, w: bw, h: bh };
}
