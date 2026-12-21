// An event's main promo poster (Kai, 26 Nov 2026: "Always put the main promo
// poster at the end of the carousel"). The same style the graphic maker
// opens on for that event: synthwave for New Year's Eve, Backyard for a
// Christmas BBQ, Candlelight for a Christmas lunch indoors, Christmas,
// dinner in the park, else Paperback (yellow; was the "Coming soon"
// Ember poster until Kai scrapped it, 2 Dec 2026). No photo, so it can be
// drawn straight away; post size (1080×1350).
import type { PhotoStyleEvent } from "@/components/graphic-photo-styles";
import {
  drawSynthwave,
  isNewYear,
  loadSynthwaveFonts,
  synthwaveFields,
} from "@/components/graphic-synthwave";
import {
  christmasFields,
  drawChristmas,
  isChristmas,
  loadChristmasFonts,
} from "@/components/graphic-christmas";
import {
  drawPark,
  isPark,
  loadParkFonts,
  parkFields,
} from "@/components/graphic-park";
import {
  drawLunch,
  isChristmasLunch,
  loadLunchFonts,
  lunchFields,
} from "@/components/graphic-lunch";
import {
  bbqFields,
  drawBbq,
  isChristmasBbq,
  loadBbqFonts,
} from "@/components/graphic-bbq";
import {
  drawRetro,
  loadRetroFonts,
  retroFields,
} from "@/components/graphic-retro";

type Kind = "synthwave" | "bbq" | "lunch" | "christmas" | "park" | "retro";

const kindOf = (title: string): Kind =>
  isNewYear(title)
    ? "synthwave"
    : isChristmasBbq(title)
      ? "bbq"
      : isChristmasLunch(title)
        ? "lunch"
        : isChristmas(title)
          ? "christmas"
          : isPark(title)
            ? "park"
            : "retro";

export function loadMainPosterFonts(title: string) {
  const k = kindOf(title);
  return (
    k === "synthwave"
      ? loadSynthwaveFonts()
      : k === "bbq"
        ? loadBbqFonts()
        : k === "lunch"
          ? loadLunchFonts()
          : k === "christmas"
            ? loadChristmasFonts()
            : k === "park"
              ? loadParkFonts()
              : loadRetroFonts()
  ) as Promise<void> | null;
}

const texts = (fields: { key: string; value: string }[]) =>
  Object.fromEntries(fields.map((f) => [f.key, f.value]));

export function drawMainPoster(
  canvas: HTMLCanvasElement,
  e: PhotoStyleEvent,
  tz: string,
  handle: string | null,
  mark: HTMLImageElement | null,
  w = 1080,
  h = 1350,
) {
  const k = kindOf(e.title);
  if (k === "synthwave")
    drawSynthwave(canvas, {
      w,
      h,
      t: texts(synthwaveFields(e, tz, false, handle)),
      mark,
      photo: null,
    });
  else if (k === "bbq")
    drawBbq(canvas, {
      w,
      h,
      t: texts(bbqFields(e, tz, false, handle)),
      mark,
      photo: null,
      shape: "none",
    });
  else if (k === "lunch")
    drawLunch(canvas, {
      w,
      h,
      t: texts(lunchFields(e, tz, false, handle)),
      mark,
      photo: null,
      shape: "none",
    });
  else if (k === "christmas")
    drawChristmas(canvas, {
      w,
      h,
      t: texts(christmasFields(e, tz, false, handle)),
      mark,
      photo: null,
      shape: "none",
    });
  else if (k === "park")
    drawPark(canvas, {
      w,
      h,
      t: texts(parkFields(e, tz, false, handle)),
      mark,
      photo: null,
      shape: "none",
    });
  else
    drawRetro(canvas, {
      w,
      h,
      t: texts(retroFields(e, tz, false, handle)),
      mark,
      photo: null,
      shape: "none",
      look: "yellow",
    });
}
