// The We The Free logo on its navy badge (rounded on the left, slanted on
// the right), so it reads on any background: light colours, photos, grain.

const NAVY = "#0b1330";

// Where the WTF logo ended up on each canvas, in canvas pixels, so a partner
// organisation's logo can be put beside it (Kai, 3 Dec 2026). Every style
// calls noteBrand where it draws the logo.
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  below?: boolean; // the style has words beside the logo: go underneath
};
const brand = new WeakMap<HTMLCanvasElement, Box>();

export function noteBrand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  below = false,
) {
  const t = ctx.getTransform();
  const a = t.transformPoint({ x, y });
  const b = t.transformPoint({ x: x + w, y: y + h });
  brand.set(ctx.canvas as HTMLCanvasElement, {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
    below,
  });
}
export const brandBox = (c: HTMLCanvasElement) => brand.get(c) ?? null;
export const clearBrand = (c: HTMLCanvasElement) => brand.delete(c);

// Draws the badge with its top-left corner at (x, y), h tall. Returns its width.
export function drawLogoBadge(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  x: number,
  y: number,
  h: number,
): number {
  const logoH = h * 0.74;
  const logoW = (logo.width / logo.height) * logoH;
  const left = h * 0.17;
  const slant = h * 0.3;
  const w = left + logoW + h * 0.07 + slant;

  const rBig = h * 0.34;
  const rSmall = h * 0.12;
  ctx.save();
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.moveTo(x + rBig, y);
  ctx.arcTo(x + w, y, x + w - slant, y + h, rSmall);
  ctx.arcTo(x + w - slant, y + h, x, y + h, rSmall);
  ctx.arcTo(x, y + h, x, y, rBig);
  ctx.arcTo(x, y, x + w, y, rBig);
  ctx.closePath();
  ctx.fill();
  ctx.drawImage(logo, x + left, y + (h - logoH) / 2, logoW, logoH);
  ctx.restore();
  noteBrand(ctx, x, y, w, h);
  return w;
}
