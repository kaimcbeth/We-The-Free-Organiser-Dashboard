// Another organisation's logo on a graphic (Kai, 3 Dec 2026: "an option in
// the graphic generator to stick in the logo of an external organisation",
// "alongside the wtf logo"). Each style notes where it drew the WTF logo
// (noteBrand in logo-badge.ts); the partner's logo goes beside it, facing
// into the picture, with an optional line or × between them. The logo comes
// from the device and is never uploaded; the last few are kept on this
// device so a regular partner is one tap away.

import { useRef, useState } from "react";
import { brandBox, type Box } from "./logo-badge";

export type PartnerBox = "none" | "white" | "navy";
export type Divider = "line" | "x" | "none";
export type PartnerLogo = {
  img: HTMLImageElement;
  size: number; // height compared with the WTF logo, 0.6–1.8
  box: PartnerBox;
  divider: Divider;
};

const BOXES: Record<PartnerBox, string> = {
  none: "Nothing",
  white: "White box",
  navy: "Navy box",
};
const DIVIDERS: Record<Divider, string> = {
  line: "Line",
  x: "×",
  none: "Nothing",
};
const NAVY = "#071130";
const MAX_RECENT = 5;

// Is the picture light around this box? (So the line or × can be seen.)
function lightAround(ctx: CanvasRenderingContext2D, b: Box) {
  try {
    const x = Math.max(0, Math.floor(b.x - b.h * 0.5));
    const y = Math.max(0, Math.floor(b.y));
    const w = Math.max(1, Math.min(ctx.canvas.width - x, Math.ceil(b.w + b.h)));
    const h = Math.max(1, Math.min(ctx.canvas.height - y, Math.ceil(b.h)));
    const d = ctx.getImageData(x, y, w, h).data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4 * 16) {
      sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      n++;
    }
    return n > 0 && sum / n > 150;
  } catch {
    return false;
  }
}

/** Draws the partner logo beside the WTF logo on a finished graphic. */
export function drawPartnerLogo(canvas: HTMLCanvasElement, p: PartnerLogo) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !p.img.naturalWidth) return;
  const W = canvas.width;
  const H = canvas.height;
  const u = W / 1080;
  const edge = 28 * u;
  // No WTF logo drawn (still loading): act as if it sat at the top left.
  const b: Box = brandBox(canvas) ?? { x: 44 * u, y: 44 * u, w: 0, h: 90 * u };

  // Small round marks would make a wordmark tiny: at least 84 px tall.
  let ph = Math.max(b.h, 84 * u) * p.size;
  let pw = (p.img.naturalWidth / p.img.naturalHeight) * ph;
  const maxW = W * 0.4;
  if (pw > maxW) {
    ph *= maxW / pw;
    pw = maxW;
  }
  const pad = p.box === "none" ? 0 : Math.max(10 * u, ph * 0.16);
  const fw = pw + pad * 2;
  const fh = ph + pad * 2;
  const gap = Math.max(16 * u, b.h * 0.3);
  const space = p.divider === "none" ? gap : gap * 2;

  // Beside it, facing into the picture; the other side, else underneath.
  const facing = b.x + b.w / 2 < W / 2 ? "right" : "left";
  const rightX = b.x + b.w + space;
  const leftX = b.x - space - fw;
  const fitsRight = rightX + fw <= W - edge;
  const fitsLeft = leftX >= edge;
  const side: "right" | "left" | "below" = b.below
    ? "below"
    : facing === "right"
      ? fitsRight
        ? "right"
        : fitsLeft
          ? "left"
          : "below"
      : fitsLeft
        ? "left"
        : fitsRight
          ? "right"
          : "below";
  let x: number;
  let y: number;
  if (side === "below") {
    y = b.y + b.h + gap * 0.6;
    x = facing === "right" ? b.x : b.x + b.w - fw;
    if (y + fh > H - edge) {
      y = b.y - gap * 0.6 - fh; // above, when it's at the bottom
    }
  } else {
    x = side === "right" ? rightX : leftX;
    y = b.y + b.h / 2 - fh / 2;
  }
  x = Math.max(edge, Math.min(W - edge - fw, x));
  y = Math.max(edge, Math.min(H - edge - fh, y));

  ctx.save();
  // The line or × between the two logos.
  if (p.divider !== "none" && side !== "below") {
    const mx = side === "right" ? b.x + b.w + gap : b.x - gap;
    const my = b.y + b.h / 2;
    ctx.strokeStyle = lightAround(ctx, b) ? NAVY : "#ffffff";
    ctx.lineCap = "round";
    if (p.divider === "line") {
      ctx.lineWidth = Math.max(2, 3 * u);
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(mx, my - b.h * 0.36);
      ctx.lineTo(mx, my + b.h * 0.36);
      ctx.stroke();
    } else {
      const r = Math.min(gap * 0.45, b.h * 0.16);
      ctx.lineWidth = Math.max(2, 4 * u);
      ctx.beginPath();
      ctx.moveTo(mx - r, my - r);
      ctx.lineTo(mx + r, my + r);
      ctx.moveTo(mx + r, my - r);
      ctx.lineTo(mx - r, my + r);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (p.box !== "none") {
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 14 * u;
    ctx.shadowOffsetY = 3 * u;
    ctx.fillStyle = p.box === "white" ? "#ffffff" : NAVY;
    ctx.beginPath();
    ctx.roundRect(x, y, fw, fh, Math.min(fh * 0.3, 22 * u));
    ctx.fill();
    ctx.shadowColor = "transparent";
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 10 * u;
  }
  ctx.drawImage(p.img, x + pad, y + pad, pw, ph);
  ctx.restore();
}

// ---- Recent logos, kept on this device ----

type Saved = { name: string; url: string };
const keyFor = (teamId?: string | null) =>
  `wtf-partner-logos-${teamId ?? "any"}`;

function readRecent(teamId?: string | null): Saved[] {
  try {
    const raw = localStorage.getItem(keyFor(teamId));
    const list = raw ? (JSON.parse(raw) as Saved[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function writeRecent(teamId: string | null | undefined, list: Saved[]) {
  // Drop the oldest until it fits (localStorage is only a few MB).
  for (let n = list.length; n > 0; n--) {
    try {
      localStorage.setItem(keyFor(teamId), JSON.stringify(list.slice(0, n)));
      return;
    } catch {
      /* too big: try fewer */
    }
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** A smaller PNG copy (keeps transparency) to remember the logo by. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const chip = (on: boolean) =>
  `rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
    on
      ? "bg-navy text-white ring-navy"
      : "bg-white text-stone-500 ring-stone-300"
  }`;

/** The controls under the graphic maker's Photo chips. */
export function PartnerLogoControls({
  teamId,
  value,
  onChange,
}: {
  teamId?: string | null;
  value: PartnerLogo | null;
  onChange: (v: PartnerLogo | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<Saved[]>([]);
  const [current, setCurrent] = useState<string | null>(null); // its data URL
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  // Settings carry over when the logo is swapped.
  const opts = useRef<Omit<PartnerLogo, "img">>({
    size: 1,
    box: "none",
    divider: "line",
  });

  function show() {
    setRecent(readRecent(teamId));
    setOpen(true);
  }

  async function pick(url: string) {
    try {
      const img = await loadImage(url);
      setCurrent(url);
      setError("");
      onChange({ img, ...opts.current });
    } catch {
      setError("That logo couldn't be opened.");
    }
  }

  async function add(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setError("Pick an image file (PNG works best).");
      return;
    }
    try {
      const url = await shrink(f);
      const name = f.name.replace(/\.[^.]+$/, "");
      const list = [
        { name, url },
        ...readRecent(teamId).filter((s) => s.url !== url),
      ].slice(0, MAX_RECENT);
      writeRecent(teamId, list);
      setRecent(list);
      await pick(url);
    } catch {
      setError("That logo couldn't be opened.");
    }
  }

  function forget(url: string) {
    const list = readRecent(teamId).filter((s) => s.url !== url);
    writeRecent(teamId, list);
    setRecent(list);
  }

  function set(patch: Partial<Omit<PartnerLogo, "img">>) {
    opts.current = { ...opts.current, ...patch };
    if (value) onChange({ ...value, ...patch });
  }

  if (!open && !value)
    return (
      <button
        type="button"
        onClick={show}
        className="mt-2 text-xs font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-navy"
      >
        + Add a partner organisation&apos;s logo
      </button>
    );

  return (
    <div className="mt-2 rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-navy">Partner logo</span>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setCurrent(null);
            setOpen(false);
          }}
          className="text-xs text-stone-400 hover:text-navy"
        >
          Remove
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          add(f);
        }}
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {recent.map((s) => (
          <span key={s.url} className="relative">
            <button
              type="button"
              title={s.name}
              onClick={() => pick(s.url)}
              className={`flex h-10 w-14 items-center justify-center rounded-lg bg-white p-1 ring-1 ${
                current === s.url ? "ring-2 ring-pink" : "ring-stone-300"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.url} alt={s.name} className="max-h-full max-w-full" />
            </button>
            <button
              type="button"
              aria-label={`Forget ${s.name}`}
              onClick={() => forget(s.url)}
              className="absolute -right-1.5 -top-1.5 h-4 w-4 rounded-full bg-white text-[10px] leading-4 text-stone-400 ring-1 ring-stone-300 hover:text-navy"
            >
              ×
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="h-10 rounded-lg bg-white px-3 text-xs font-medium text-navy border border-dashed border-stone-300 hover:border-navy"
        >
          {recent.length ? "Another logo" : "Choose a logo"}
        </button>
      </div>
      {!recent.length && (
        <p className="mt-1 text-xs text-stone-400">
          A PNG with a see-through background looks best. It stays on this
          device and isn&apos;t uploaded.
        </p>
      )}
      {error && <p className="mt-1 text-xs text-pink-ink">{error}</p>}
      {value && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500">
            Between the logos
            {(Object.keys(DIVIDERS) as Divider[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => set({ divider: d })}
                className={chip(value.divider === d)}
              >
                {DIVIDERS[d]}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500">
            Behind their logo
            {(Object.keys(BOXES) as PartnerBox[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => set({ box: b })}
                className={chip(value.box === b)}
              >
                {BOXES[b]}
              </button>
            ))}
          </div>
          <label className="mt-1.5 flex items-center gap-2 text-xs font-medium text-stone-500">
            Size
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={value.size}
              onChange={(e) => set({ size: Number(e.target.value) })}
              className="w-40 accent-pink"
            />
          </label>
          <p className="mt-1 text-xs text-stone-400">
            It sits beside the We The Free logo. Pick a box if their logo
            doesn&apos;t show up on the background.
          </p>
        </>
      )}
    </div>
  );
}
