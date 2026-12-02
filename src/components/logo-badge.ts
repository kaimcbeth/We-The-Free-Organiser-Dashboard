// The We The Free logo on its navy badge (rounded on the left, slanted on
// the right), so it reads on any background: light colours, photos, grain.

const NAVY = "#0b1330";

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
  return w;
}
