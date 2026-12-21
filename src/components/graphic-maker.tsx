"use client";

import { clearBrand, drawLogoBadge, noteBrand } from "./logo-badge";
import {
  drawPartnerLogo,
  PartnerLogoControls,
  type PartnerLogo,
} from "@/components/partner-logo";
import { SaveToPlanner } from "@/components/save-to-planner";
import { StockPhotoSearch } from "@/components/stock-photo-search";
import { useEffect, useMemo, useRef, useState } from "react";
import { PhotoUploader } from "@/components/photo-uploader";
import { CarouselMaker } from "@/components/carousel-maker";
import { Sheet } from "@/components/sheet";
import { createClient } from "@/lib/supabase/client";
import {
  loadEventPhotos,
  loadPromoPhotos,
  type EventPhoto,
  type PhotoTag,
} from "@/lib/event-photos";
import {
  TagFilter,
  matchesFilter,
  type PhotoFilter,
} from "@/components/photo-tile";
import {
  christmasFields,
  drawChristmas,
  isChristmas,
  loadChristmasFonts,
  XMAS_PHOTO,
  type XmasPhoto,
} from "@/components/graphic-christmas";
import {
  drawRetro,
  loadRetroFonts,
  retroFields,
} from "@/components/graphic-retro";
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
  cover,
  drawPoster,
  frameOf,
  loadPosterFonts,
  nudgeFrame,
  photoAt,
  setFrame,
  posterDefaults,
  posterText,
} from "@/components/graphic-poster";
import {
  bigPhotoFields,
  detailsFields,
  drawBigPhoto,
  drawPhotoDetails,
  loadPhotoStyleFonts,
  type TextField,
  type Texts,
} from "@/components/graphic-photo-styles";
import {
  drawStripes,
  loadStripesFonts,
  stripesFields,
} from "@/components/graphic-stripes";
import {
  drawSynthwave,
  loadSynthwaveFonts,
  isNewYear,
  synthwaveFields,
} from "@/components/graphic-synthwave";
import {
  COLOUR_KEYS,
  THEMES,
  alpha,
  type Colours,
} from "@/components/graphic-colours";
import {
  drawPlaceholder,
  type PhotoShape,
} from "@/components/graphic-photo-box";

// Event graphics, drawn in the browser on a canvas from the event's details
// and the community's own photos, in We The Free colours, downloaded as PNG.

export type GraphicEvent = {
  title: string;
  startsAt: string;
  endsAt: string | null;
  venue: string | null;
  address: string | null;
  typeName: string | null;
  community: string | null;
  teamId?: string;
  eventId?: string;
};

export type GraphicSize = "post" | "story" | "cover";
const SIZES: Record<GraphicSize, { label: string; w: number; h: number }> = {
  post: { label: "Instagram post", w: 1080, h: 1350 },
  story: { label: "Story", w: 1080, h: 1920 },
  cover: { label: "Facebook event cover", w: 1920, h: 1005 },
};
type Template = "promo" | "recap";
type Style =
  | "classic"
  | "poster"
  | "bigphoto"
  | "details"
  | "stripes"
  | "synthwave"
  | "synthphoto"
  | "christmas"
  | "park"
  | "lunch"
  | "bbq"
  | "retro";
// Names in a dropdown (Kai, 2 Dec 2026: "so many templates now … a dropdown
// list and give them names instead of the numbers"; on 5 Nov the chip names
// had been swapped for numbers).
const STYLES: Record<Style, string> = {
  retro: "Paperback", // bold retro book cover
  classic: "Twilight", // photo with a navy fade
  poster: "Headliner", // navy poster, circled date
  bigphoto: "Gallery", // full-bleed photo, serif heading
  details: "Postcard", // photo on top, details underneath
  stripes: "Rally", // sideways heading, stripes
  synthwave: "Midnight Drive", // neon sunset and grid; a picked photo goes in the sun
  synthphoto: "Midnight Drive", // merged into synthwave (Kai, 2 Dec 2026); not offered
  christmas: "Tinsel", // red and cream Christmas party
  park: "Golden Hour", // evening picnic, festoon lights
  lunch: "Candlelight", // Christmas lunch indoors (Kai, 21 Dec 2026)
  bbq: "Backyard", // Christmas BBQ outside (Kai, 21 Dec 2026)
};
// Dropdown order: one list (Kai, 2 Dec 2026: no Everyday / Seasonal groups;
// Ember dropped the same day: "Scrap ember style outright").
const STYLE_ORDER: Style[] = [
  "retro",
  "classic",
  "poster",
  "bigphoto",
  "details",
  "stripes",
  "synthwave",
  "christmas",
  "lunch",
  "bbq",
  "park",
];
// Every style comes in the four brand colours (Kai, 2 Dec 2026); each starts
// on the one closest to its original look until a colour is picked.
const STYLE_COLOURS: Record<Style, Colours> = {
  retro: "yellow",
  classic: "navy",
  poster: "navy",
  bigphoto: "yellow",
  details: "navy",
  stripes: "navy",
  synthwave: "pink",
  synthphoto: "pink",
  christmas: "pink",
  park: "navy",
  lunch: "navy",
  bbq: "cyan",
};

function lines(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // so the canvas can still be downloaded
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = url;
  });

function fmtDate(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
}
function fmtTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(" ", "")
    .toLowerCase();
}

function draw(
  canvas: HTMLCanvasElement,
  e: GraphicEvent,
  size: GraphicSize,
  tz: string,
  template: Template,
  imgs: HTMLImageElement[],
  logo: HTMLImageElement | null,
  t: Texts,
  o: { shape: PhotoShape; placeholder: boolean; colours: Colours },
) {
  const T = THEMES[o.colours];
  const { w, h } = SIZES[size];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const font =
    getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const wide = size === "cover";
  const pad = Math.round(w * (wide ? 0.05 : 0.08));
  const u = Math.min(w, h) / 1080;

  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, w, h);

  // Photo area: top part (post/story) or right part (cover).
  // Landscape: a wide band (post/story) or the right half (cover);
  // portrait: taller, or a narrower column on covers.
  const tall = o.shape === "portrait";
  const hasPhoto = imgs.length > 0;
  const wantsPhoto = o.shape !== "none";
  const photo = wide
    ? { x: w * (tall ? 0.64 : 0.45), y: 0, w: w * (tall ? 0.36 : 0.55), h }
    : {
        x: 0,
        y: 0,
        w,
        h:
          h *
          (tall
            ? size === "story"
              ? 0.62
              : 0.64
            : size === "story"
              ? 0.42
              : 0.5),
      };
  if (!hasPhoto && o.placeholder)
    drawPlaceholder(
      ctx,
      photo.x + (wide ? 0 : 0),
      photo.y,
      photo.w,
      photo.h - (wide ? 0 : 60 * u),
      u,
      T,
    );
  if (hasPhoto) {
    if (template === "recap" && imgs.length > 1) {
      // A little grid of the event's photos.
      const n = Math.min(4, imgs.length);
      const cols = n === 2 ? 2 : n >= 3 ? 2 : 1;
      const rows = Math.ceil(n / cols);
      const gap = 6 * u;
      const cw = (photo.w - gap * (cols - 1)) / cols;
      const ch = (photo.h - gap * (rows - 1)) / rows;
      for (let i = 0; i < n; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const spanAll = n === 3 && i === 2; // last of three fills the row
        cover(
          ctx,
          imgs[i],
          photo.x + c * (cw + gap),
          photo.y + r * (ch + gap),
          spanAll ? photo.w : cw,
          ch,
        );
      }
    } else cover(ctx, imgs[0], photo.x, photo.y, photo.w, photo.h);
    // Fade into navy so the text stays readable.
    const g = wide
      ? ctx.createLinearGradient(photo.x, 0, photo.x + photo.w * 0.45, 0)
      : ctx.createLinearGradient(0, photo.h * 0.55, 0, photo.h);
    g.addColorStop(0, wide ? T.bg : alpha(T.bg, 0));
    g.addColorStop(1, wide ? alpha(T.bg, 0) : T.bg);
    ctx.fillStyle = g;
    if (wide) ctx.fillRect(photo.x, 0, photo.w * 0.45, h);
    else ctx.fillRect(0, photo.h * 0.55, w, photo.h * 0.45 + 2);
    // Darken the top a touch for the logo.
    const top = ctx.createLinearGradient(0, 0, 0, 220 * u);
    top.addColorStop(0, alpha(T.bg, 0.55));
    top.addColorStop(1, alpha(T.bg, 0));
    ctx.fillStyle = top;
    ctx.fillRect(wide ? photo.x : 0, 0, wide ? photo.w : w, 220 * u);
  } else if (!wantsPhoto) {
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.arc(w * 0.92, h * 0.08, 260 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = T.accent2;
    ctx.beginPath();
    ctx.arc(w * 0.04, h * 0.98, 200 * u, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brand: the logo, with the community name beside it.
  ctx.textBaseline = "top";
  const logoH = (logo ? 100 : 84) * u;
  let nameX = pad;
  if (logo) {
    // On its navy badge, so it reads over photos and light colours.
    nameX = pad + drawLogoBadge(ctx, logo, pad, pad, logoH) + 20 * u;
  } else {
    ctx.fillStyle = T.accentText;
    ctx.font = `800 ${34 * u}px ${font}`;
    ctx.fillText("WE THE FREE", pad, pad);
  }
  const community = t.community?.trim();
  if (community) {
    ctx.fillStyle = T.fg;
    ctx.font = `600 ${30 * u}px ${font}`;
    if (logo) {
      ctx.textBaseline = "middle";
      ctx.fillText(community, nameX, pad + logoH / 2);
      // The name is part of the brand block: a partner logo goes after it.
      noteBrand(
        ctx,
        pad,
        pad,
        nameX - pad + ctx.measureText(community).width,
        logoH,
      );
      ctx.textBaseline = "top";
    } else ctx.fillText(community, pad, pad + 44 * u);
  }

  // Where the text starts.
  let y =
    wantsPhoto && !wide
      ? photo.h - 40 * u
      : Math.max(wide ? 0 : h * 0.2, pad + 120 * u);
  const textW = (wide && wantsPhoto ? photo.x : w) - pad * 2;
  ctx.fillStyle = T.accentText;
  ctx.fillRect(pad, y, 120 * u, 14 * u);
  y += 50 * u;

  const kicker = t.kicker?.trim().toUpperCase();
  const title = t.title?.trim() ?? "";
  if (kicker) {
    ctx.fillStyle = T.dark ? T.accent2 : T.fg;
    ctx.font = `700 ${36 * u}px ${font}`;
    ctx.fillText(kicker, pad, y);
    y += 60 * u;
  }

  const titleSize = (wide ? 96 : size === "story" ? 116 : 100) * u;
  ctx.fillStyle = T.fg;
  ctx.font = `800 ${titleSize}px ${font}`;
  for (const l of lines(ctx, title, textW).slice(0, 3)) {
    ctx.fillText(l, pad, y);
    y += titleSize * 1.05;
  }

  y += 24 * u;
  if (t.date?.trim()) {
    ctx.fillStyle = T.accentText;
    ctx.font = `700 ${50 * u}px ${font}`;
    ctx.fillText(t.date.trim(), pad, y);
    y += 64 * u;
  }
  ctx.fillStyle = T.fg;
  ctx.font = `500 ${44 * u}px ${font}`;
  if (t.time?.trim()) {
    ctx.fillText(t.time.trim(), pad, y);
    y += 58 * u;
  }
  if (t.place?.trim())
    for (const l of lines(ctx, t.place.trim(), textW).slice(0, 2)) {
      ctx.fillText(l, pad, y);
      y += 56 * u;
    }

  ctx.fillStyle = T.soft;
  ctx.font = `600 ${34 * u}px ${font}`;
  ctx.textBaseline = "bottom";
  const foot = t.footer?.trim() ?? "";
  if (foot)
    ctx.fillText(
      foot,
      wide ? pad : w - pad - ctx.measureText(foot).width,
      h - pad,
    );
}

// What the Classic style says, unless the organiser changes it.
function classicFields(
  e: GraphicEvent,
  tz: string,
  template: Template,
): TextField[] {
  // Movie Challenge promos: "3 Minute Movie Challenge" above "Vegan Outreach",
  // rather than the event type and the calendar title.
  const movie =
    template === "promo" && e.typeName?.toLowerCase() === "movie challenge";
  const promo = template === "promo";
  return [
    { key: "community", label: "Beside the logo", value: e.community ?? "" },
    {
      key: "kicker",
      label: "Small heading",
      value: !promo
        ? "Thanks for coming!"
        : movie
          ? "3 Minute Movie Challenge"
          : (e.typeName ?? ""),
    },
    {
      key: "title",
      label: "Title",
      value: movie ? "Vegan Outreach" : e.title,
      wide: true,
    },
    { key: "date", label: "Date", value: fmtDate(e.startsAt, tz) },
    {
      key: "time",
      label: "Time",
      value: !promo
        ? ""
        : e.endsAt
          ? `${fmtTime(e.startsAt, tz)} – ${fmtTime(e.endsAt, tz)}`
          : fmtTime(e.startsAt, tz),
    },
    {
      key: "place",
      label: "Place",
      value: promo ? (e.venue ?? e.address ?? "") : "",
    },
    { key: "footer", label: "Bottom corner", value: "activism.wtf" },
  ];
}

// What the Poster style says, unless the organiser changes it.
function posterFields(
  e: GraphicEvent,
  tz: string,
  template: Template,
): TextField[] {
  const p = posterText(e, tz, template === "recap", "", "");
  const d = posterDefaults(e, template === "recap");
  return [
    { key: "heading", label: "Heading", value: d.heading, wide: true },
    { key: "tagline", label: "Tagline", value: p.tagline },
    { key: "badge1", label: "In the ring, top", value: p.badge[0] },
    { key: "badge2", label: "In the ring, bottom", value: p.badge[1] },
    { key: "left", label: "Time", value: p.left ?? "" },
    { key: "right", label: "Place", value: p.right ?? "" },
    { key: "footer", label: "Bottom line", value: p.footer ?? "", wide: true },
  ];
}

// A photo picked from the device (no community, or not an event's own
// photos): used straight from the browser, never uploaded.
function devicePhoto(file: File, n: number): EventPhoto {
  return {
    id: `device-${Date.now()}-${n}`,
    url: URL.createObjectURL(file),
    votes: 0,
    year: new Date().getFullYear(),
    noPromo: false,
    eventId: null,
    takenYear: null,
    takenMonth: null,
    caption: null,
    tags: [],
    cropped: false,
    eventKind: null,
  };
}

export function GraphicMaker({
  event,
  tz,
  initialSize = "post",
  initialTemplate,
  label,
  className = "text-xs font-medium text-pink-ink hover:underline",
  carousel = false,
  photo,
  startOpen = false,
  onClose,
  planDay,
  initialEdits,
}: {
  planDay?: string; // suggested planner day (an action's due date)
  initialEdits?: Record<string, string>; // "style.key" → words ("" = left off)
  event: GraphicEvent;
  tz: string;
  initialSize?: GraphicSize;
  initialTemplate?: Template;
  label?: string;
  className?: string;
  carousel?: boolean; // a carousel of the event's photos instead of one graphic
  photo?: EventPhoto; // started from a Photo Hub photo: use it
  startOpen?: boolean; // opened straight away (no button)
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  const [size, setSize] = useState<GraphicSize>(initialSize);
  // Past events start on "Thanks for coming", upcoming ones on "Promote it".
  const [template, setTemplate] = useState<Template>(
    () =>
      initialTemplate ??
      (Date.parse(event.startsAt) < Date.now() ? "recap" : "promo"),
  );
  const [promoPhotos, setPromoPhotos] = useState<EventPhoto[]>([]);
  const [ownPhotos, setOwnPhotos] = useState<EventPhoto[]>([]);
  const [chosen, setChosen] = useState<string | null>(photo?.id ?? null); // photo id, "" = none
  const [tag, setTag] = useState<PhotoFilter>(null);
  const [imgs, setImgs] = useState<HTMLImageElement[]>([]);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [mark, setMark] = useState<HTMLImageElement | null>(null);
  // New Year's events open on the synthwave style.
  const [style, setStyle] = useState<Style>(() =>
    isNewYear(event.title)
      ? "synthwave"
      : isChristmasBbq(event.title)
        ? "bbq"
        : isChristmasLunch(event.title)
          ? "lunch"
          : isChristmas(event.title)
            ? "christmas"
            : isPark(event.title)
              ? "park"
              : "classic",
  );
  const [picked, setPicked] = useState<Colours | null>(null);
  const colours = picked ?? STYLE_COLOURS[style];
  const setColours = setPicked;
  // Landscape / Portrait / No photo, for every style.
  const [xmasPhoto, setXmasPhoto] = useState<XmasPhoto>(() =>
    isNewYear(event.title) ? "none" : "landscape",
  );
  const [fonts, setFonts] = useState(0); // bumped when a style's fonts load
  // Words the organiser has changed, keyed "style.field" ("" = left off).
  const [edits, setEdits] = useState<Record<string, string>>(
    () => initialEdits ?? {},
  );
  const [handle, setHandle] = useState<string | null>(null);
  const [reload, setReload] = useState(0); // bumped after an upload
  // Moving and zooming photos (the frame lives on each image).
  const [frameTick, setFrameTick] = useState(0);
  // Another organisation's logo drawn over any style (from the device).
  const [partner, setPartner] = useState<PartnerLogo | null>(null);
  const [active, setActive] = useState(0); // photo the zoom slider works on
  const dragRef = useRef<{
    img: HTMLImageElement;
    x: number;
    y: number;
  } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  // Load the community's photos when the panel opens.
  useEffect(() => {
    if (!open || !event.teamId) return;
    const supabase = createClient();
    let live = true;
    Promise.all([
      loadPromoPhotos(supabase, event.teamId),
      event.eventId
        ? loadEventPhotos(supabase, event.eventId)
        : Promise.resolve([]),
    ]).then(([promo, own]) => {
      if (!live) return;
      // A photo picked in the Photo Hub comes first in both lists.
      const lead = (list: EventPhoto[]) =>
        photo ? [photo, ...list.filter((p) => p.id !== photo.id)] : list;
      // Keep any photos picked from the device.
      const kept = (list: EventPhoto[]) =>
        list.filter((p) => p.id.startsWith("device-"));
      setPromoPhotos((was) => [...kept(was), ...lead(promo)]);
      const usable = lead(own.filter((p) => !p.noPromo));
      setOwnPhotos((was) => [...kept(was), ...usable]);
      // No photos from this event yet: nothing to thank people with.
      if (usable.length === 0) setTemplate("promo");
    });
    return () => {
      live = false;
    };
  }, [open, event.teamId, event.eventId, reload, photo]);

  // Which photos the current template uses.
  const all = template === "recap" ? ownPhotos : promoPhotos;
  const pool = all.filter((p) => matchesFilter(p, tag));
  const pickId = chosen === null ? (pool[0]?.id ?? "") : chosen;
  const urls =
    template === "recap"
      ? pickId
        ? [
            pool.find((p) => p.id === pickId)?.url,
            ...pool.filter((p) => p.id !== pickId).map((p) => p.url),
          ]
            .filter((u): u is string => !!u)
            .slice(0, 4)
        : []
      : pickId
        ? [pool.find((p) => p.id === pickId)?.url].filter(
            (u): u is string => !!u,
          )
        : [];
  const urlKey = urls.join("|");

  useEffect(() => {
    let live = true;
    Promise.all(urlKey ? urlKey.split("|").map(loadImage) : [])
      .then((loaded) => live && setImgs(loaded))
      .catch(() => live && setImgs([]));
    return () => {
      live = false;
    };
  }, [urlKey]);

  useEffect(() => {
    if (!open || logo) return;
    let live = true;
    loadImage("/brand/wtf-logo.png")
      .then((l) => live && setLogo(l))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, logo]);

  useEffect(() => {
    if (!open || style === "classic") return;
    let live = true;
    const load =
      style === "poster"
        ? loadPosterFonts()
        : style === "stripes"
          ? loadStripesFonts()
          : style === "synthwave" || style === "synthphoto"
            ? loadSynthwaveFonts()
            : style === "christmas"
              ? loadChristmasFonts()
              : style === "park"
                ? loadParkFonts()
                : style === "lunch"
                  ? loadLunchFonts()
                  : style === "bbq"
                    ? loadBbqFonts()
                    : style === "retro"
                      ? loadRetroFonts()
                      : loadPhotoStyleFonts();
    load.then(() => live && setFonts((n) => n + 1));
    if (!mark)
      loadImage("/brand/wtf-mark.png")
        .then((m) => live && setMark(m))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, style, mark]);

  // The community's Instagram username, for the photo styles.
  useEffect(() => {
    if (!open || !event.teamId) return;
    let live = true;
    createClient()
      .from("teams")
      .select("instagram_handle")
      .eq("id", event.teamId)
      .maybeSingle()
      .then(({ data }) => live && setHandle(data?.instagram_handle ?? null));
    return () => {
      live = false;
    };
  }, [open, event.teamId]);

  const recap = template === "recap";
  const fields = useMemo(
    () =>
      style === "classic"
        ? classicFields(event, tz, template)
        : style === "poster"
          ? posterFields(event, tz, template)
          : style === "bigphoto"
            ? bigPhotoFields(event, tz, recap, handle)
            : style === "stripes"
              ? stripesFields(event, tz, recap, handle)
              : style === "synthwave" || style === "synthphoto"
                ? synthwaveFields(event, tz, recap, handle)
                : style === "christmas"
                  ? christmasFields(event, tz, recap, handle)
                  : style === "park"
                    ? parkFields(event, tz, recap, handle)
                    : style === "lunch"
                      ? lunchFields(event, tz, recap, handle)
                      : style === "bbq"
                        ? bbqFields(event, tz, recap, handle)
                        : style === "retro"
                          ? retroFields(event, tz, recap, handle)
                          : detailsFields(event, tz, recap, handle),
    [style, event, tz, template, recap, handle],
  );
  const texts = useMemo(
    () =>
      Object.fromEntries(
        fields.map((f) => [f.key, edits[`${style}.${f.key}`] ?? f.value]),
      ) as Texts,
    [fields, edits, style],
  );
  const edited = fields.some((f) => `${style}.${f.key}` in edits);

  useEffect(() => {
    if (!open || !canvas.current) return;
    const { w, h } = SIZES[size];
    // The same photo choice and colours for every style.
    const shape: PhotoShape = xmasPhoto;
    const pics = shape === "none" ? [] : imgs;
    const photo = pics[0] ?? null;
    const placeholder = shape !== "none" && !photo;
    clearBrand(canvas.current);
    const common = { w, h, t: texts, mark, photo, shape, placeholder, colours };
    if (style === "christmas") {
      drawChristmas(canvas.current, common);
    } else if (style === "retro") {
      drawRetro(canvas.current, { ...common, look: colours });
    } else if (style === "park") {
      drawPark(canvas.current, common);
    } else if (style === "lunch") {
      drawLunch(canvas.current, common);
    } else if (style === "bbq") {
      drawBbq(canvas.current, common);
    } else if (style === "synthwave" || style === "synthphoto") {
      drawSynthwave(canvas.current, common);
    } else if (style === "stripes") {
      drawStripes(canvas.current, common);
    } else if (style === "bigphoto" || style === "details") {
      (style === "bigphoto" ? drawBigPhoto : drawPhotoDetails)(
        canvas.current,
        common,
      );
    } else if (style === "poster") {
      const o = (k: string) => texts[k]?.trim() ?? "";
      drawPoster(canvas.current, {
        w,
        h,
        text: {
          heading: o("heading").toUpperCase(),
          tagline: o("tagline"),
          badge: [o("badge1").toUpperCase(), o("badge2").toUpperCase()],
          left: o("left") || null,
          right: o("right").toUpperCase() || null,
          footer: o("footer").toUpperCase() || null,
        },
        imgs: pics,
        logo,
        mark,
        font:
          getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
        shape,
        placeholder,
        colours,
      });
    } else
      draw(canvas.current, event, size, tz, template, pics, logo, texts, {
        shape,
        placeholder,
        colours,
      });
    if (partner) drawPartnerLogo(canvas.current, partner);
  }, [
    open,
    partner,
    size,
    event,
    tz,
    template,
    imgs,
    logo,
    style,
    fonts,
    mark,
    texts,
    colours,
    frameTick,
    xmasPhoto,
  ]);

  // Every style has Landscape / Portrait / No photo.
  const shaped = true;
  const xmasNoPhoto = !shaped || xmasPhoto === "none";
  // A photo shape but no photo yet: the preview shows a placeholder you can
  // click, drop on or paste into.
  const waitingPhoto = shaped && xmasPhoto !== "none" && !imgs[0];
  // Photos dropped, pasted or picked straight onto the preview (Kai, 2 Dec
  // 2026): used from the device, never uploaded.
  const fileInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const addDeviceFiles = (list: Iterable<File>) => {
    const files = [...list].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    const added = files.map((f, n) => devicePhoto(f, n));
    setPromoPhotos((was) => [...added, ...was]);
    setOwnPhotos((was) => [...added, ...was]);
    setTag(null);
    setChosen(added[0].id);
    if (xmasPhoto === "none") setXmasPhoto("landscape");
  };
  // Ctrl/Cmd + V anywhere while the maker is open.
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) =>
        f.type.startsWith("image/"),
      );
      if (!files.length) return;
      e.preventDefault();
      addDeviceFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const framed = imgs.length > 0 && !xmasNoPhoto;
  const activeImg = imgs[Math.min(active, imgs.length - 1)] ?? null;
  const activeFrame = activeImg ? frameOf(activeImg) : null;
  // Canvas pixels for a point on the shown (scaled) preview.
  function toCanvas(e: { clientX: number; clientY: number }) {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  }
  function pickAt(e: { clientX: number; clientY: number }) {
    const p = toCanvas(e);
    const hit = photoAt(imgs, canvas.current!, p.x, p.y) ?? activeImg;
    if (hit) setActive(imgs.indexOf(hit));
    return hit;
  }
  function zoomBy(img: HTMLImageElement, zoom: number) {
    const f = frameOf(img);
    setFrame(img, { ...f, zoom: Math.max(1, Math.min(4, zoom)) });
    setFrameTick((t) => t + 1);
  }
  const input =
    "mt-1 block w-full rounded-lg bg-white px-2.5 py-1.5 text-sm text-navy ring-1 ring-stone-300 placeholder:text-stone-400";

  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  // Copy the picture, to paste straight into WhatsApp, Instagram or Facebook.
  async function copy() {
    const c = canvas.current;
    if (!c) return;
    try {
      // Safari wants the ClipboardItem made straight away, with a promise.
      const png = new Promise<Blob>((resolve, reject) =>
        c.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("no image"))),
          "image/png",
        ),
      );
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png }),
      ]);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(""), 2500);
  }

  function download() {
    if (!canvas.current) return;
    const a = document.createElement("a");
    a.href = canvas.current.toDataURL("image/png");
    const slug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.download = `${slug}-${template}${style === "classic" ? "" : `-${style}`}-${size}.png`;
    a.click();
  }

  return (
    <>
      {!startOpen && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={className}
        >
          {label ?? (carousel ? "Make carousel" : "Make graphic")}
        </button>
      )}
      {open && (
        <Sheet title={carousel ? "Carousel" : "Event graphic"} onClose={close}>
          {carousel && ownPhotos.length === 0 ? (
            <p className="mt-1 text-sm text-stone-600">
              Add photos from this event and you can make a carousel from them.
            </p>
          ) : carousel ? (
            <CarouselMaker
              key={ownPhotos.map((p) => p.id).join()}
              photos={ownPhotos}
              title={event.title}
              teamId={event.teamId}
              eventId={event.eventId}
            />
          ) : (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-xs font-medium text-stone-500">
                  Style
                </span>
                <select
                  value={style}
                  onChange={(e) => {
                    const s = e.target.value as Style;
                    setStyle(s);
                  }}
                  className="rounded-lg bg-white px-2.5 py-1 text-sm font-medium text-navy ring-1 ring-stone-300"
                >
                  {STYLE_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STYLES[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SIZES) as GraphicSize[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                      size === s
                        ? "bg-pink/20 text-pink-ink ring-pink/40"
                        : "bg-white text-stone-500 ring-stone-300"
                    }`}
                  >
                    {SIZES[s].label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500">
                Colours
                {COLOUR_KEYS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColours(c)}
                    className={`flex items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2.5 text-xs font-medium ring-1 ${
                      colours === c
                        ? "bg-navy text-white ring-navy"
                        : "bg-white text-stone-500 ring-stone-300"
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                      style={{ background: THEMES[c].swatch[0] }}
                    />
                    {THEMES[c].label}
                  </button>
                ))}
              </div>
              {shaped && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500">
                  Photo
                  {(Object.keys(XMAS_PHOTO) as XmasPhoto[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setXmasPhoto(p)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                        xmasPhoto === p
                          ? "bg-navy text-white ring-navy"
                          : "bg-white text-stone-500 ring-stone-300"
                      }`}
                    >
                      {XMAS_PHOTO[p]}
                    </button>
                  ))}
                </div>
              )}
              <PartnerLogoControls
                teamId={event.teamId}
                value={partner}
                onChange={setPartner}
              />

              <div
                className={`relative mt-3 flex justify-center rounded-2xl p-3 ${dropping ? "bg-pink/20 ring-2 ring-pink" : "bg-stone-100"}`}
                onDragOver={(e) => {
                  if (![...e.dataTransfer.types].includes("Files")) return;
                  e.preventDefault();
                  setDropping(true);
                }}
                onDragLeave={() => setDropping(false)}
                onDrop={(e) => {
                  if (!e.dataTransfer.files.length) return;
                  e.preventDefault();
                  setDropping(false);
                  addDeviceFiles(e.dataTransfer.files);
                }}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = "";
                    addDeviceFiles(files);
                  }}
                />
                <canvas
                  ref={canvas}
                  onClick={() => {
                    if (waitingPhoto) setStockOpen(true);
                  }}
                  onPointerDown={(e) => {
                    if (!framed) return;
                    const img = pickAt(e);
                    if (!img) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragRef.current = { img, x: e.clientX, y: e.clientY };
                  }}
                  onPointerMove={(e) => {
                    const d = dragRef.current;
                    if (!d) return;
                    const { k } = toCanvas(e);
                    nudgeFrame(
                      d.img,
                      (e.clientX - d.x) * k,
                      (e.clientY - d.y) * k,
                    );
                    d.x = e.clientX;
                    d.y = e.clientY;
                    setFrameTick((t) => t + 1);
                  }}
                  onPointerUp={() => (dragRef.current = null)}
                  onPointerCancel={() => (dragRef.current = null)}
                  className={`max-h-[48vh] w-auto max-w-full rounded-lg shadow ${
                    waitingPhoto
                      ? "cursor-pointer"
                      : framed
                        ? "cursor-grab touch-none active:cursor-grabbing"
                        : ""
                  }`}
                />
              </div>
              {stockOpen ? (
                <StockPhotoSearch
                  onPick={(f) => addDeviceFiles([f])}
                  onDevice={() => {
                    setStockOpen(false);
                    fileInput.current?.click();
                  }}
                  onClose={() => setStockOpen(false)}
                />
              ) : (
                <p className="mt-2 text-center text-xs text-stone-500">
                  <button
                    type="button"
                    onClick={() => setStockOpen(true)}
                    className="font-semibold text-pink-ink hover:underline"
                  >
                    Search stock photos
                  </button>{" "}
                  · or drop, paste (Ctrl+V) or{" "}
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="hover:text-navy hover:underline"
                  >
                    choose a photo
                  </button>
                </p>
              )}
              {framed && activeImg && activeFrame && (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                  <span>
                    Drag the photo to move it
                    {imgs.length > 1
                      ? ` (photo ${imgs.indexOf(activeImg) + 1})`
                      : ""}
                  </span>
                  <label className="flex items-center gap-1.5">
                    Size
                    <input
                      type="range"
                      min={1}
                      max={4}
                      step={0.05}
                      value={activeFrame.zoom}
                      onChange={(e) =>
                        zoomBy(activeImg, Number(e.target.value))
                      }
                      className="w-28 accent-pink"
                    />
                  </label>
                  {(activeFrame.zoom !== 1 ||
                    activeFrame.x !== 0 ||
                    activeFrame.y !== 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFrame(activeImg, null);
                        setFrameTick((t) => t + 1);
                      }}
                      className="hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
              )}

              {all.length > 0 && !xmasNoPhoto && (
                <div className="mt-3">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-stone-500">
                      {template === "recap" ? "Lead photo" : "Photo"}
                    </p>
                    <TagFilter
                      photos={all}
                      value={tag}
                      onChange={(t) => {
                        setTag(t);
                        setChosen(null);
                      }}
                      small
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {template === "promo" && (
                      <button
                        type="button"
                        onClick={() => setChosen("")}
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-navy text-[10px] font-semibold text-white ring-2 ${pickId === "" ? "ring-pink" : "ring-transparent"}`}
                      >
                        No photo
                      </button>
                    )}
                    {pool.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setChosen(p.id)}
                        className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg ring-2 ${pickId === p.id ? "ring-pink" : "ring-transparent"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                        <img
                          src={p.thumb ?? p.url}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {p.votes > 0 && (
                          <span className="absolute left-0.5 top-0.5 rounded bg-navy/70 px-1 text-[10px] font-semibold text-white">
                            ▲ {p.votes}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-xs font-medium text-stone-500">
                    Words (empty a box to leave it off)
                  </p>
                  {edited && (
                    <button
                      type="button"
                      onClick={() =>
                        setEdits((all) =>
                          Object.fromEntries(
                            Object.entries(all).filter(
                              ([k]) => !k.startsWith(`${style}.`),
                            ),
                          ),
                        )
                      }
                      className="text-xs text-stone-500 hover:underline"
                    >
                      Put the original words back
                    </button>
                  )}
                </div>
                <div className="grid gap-2 grid-cols-2">
                  {fields.map((f) => (
                    <label
                      key={f.key}
                      className={`text-xs font-medium text-stone-500 ${f.wide ? "col-span-2" : ""}`}
                    >
                      {f.label}
                      <input
                        value={texts[f.key] ?? ""}
                        onChange={(e) =>
                          setEdits((all) => ({
                            ...all,
                            [`${style}.${f.key}`]: e.target.value,
                          }))
                        }
                        placeholder="Left off"
                        maxLength={90}
                        className={input}
                      />
                    </label>
                  ))}
                </div>
              </div>

              {(style === "bigphoto" ||
                style === "details" ||
                style === "stripes" ||
                style === "synthwave" ||
                style === "synthphoto" ||
                style === "christmas" ||
                style === "park" ||
                style === "lunch" ||
                style === "bbq" ||
                style === "retro") &&
                !handle &&
                event.teamId && (
                  <p className="mt-2 text-xs text-stone-500">
                    Add your community&apos;s Instagram username in the Social
                    Media Hub and it goes on these by itself.
                  </p>
                )}

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={download}
                  className="flex-1 rounded-xl bg-pink px-4 py-2.5 font-semibold text-navy hover:bg-pink-strong"
                >
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={copy}
                  className="flex-1 rounded-xl bg-white px-4 py-2.5 font-semibold text-navy ring-1 ring-black/10 hover:bg-stone-50"
                >
                  {copied === "done"
                    ? "Copied"
                    : copied === "failed"
                      ? "Couldn't copy: use Download"
                      : "Copy image"}
                </button>
              </div>
              {event.teamId && (
                <div className="mt-2 flex justify-end">
                  <SaveToPlanner
                    teamId={event.teamId}
                    eventId={event.eventId}
                    day={planDay}
                    tz={tz}
                    platforms={
                      size === "story"
                        ? ["story"]
                        : size === "cover"
                          ? ["facebook"]
                          : ["instagram"]
                    }
                    getImage={() =>
                      new Promise<Blob | null>((resolve) =>
                        canvas.current
                          ? canvas.current.toBlob(resolve, "image/png")
                          : resolve(null),
                      )
                    }
                  />
                </div>
              )}
            </>
          )}
          {!(event.teamId && event.eventId) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <label className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-navy ring-1 ring-black/10 hover:bg-white">
                Use a photo from your device
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = "";
                    addDeviceFiles(files);
                  }}
                />
              </label>
              <span className="text-xs text-stone-500">
                Stays on this device: nothing is uploaded.
              </span>
            </div>
          )}
          {event.teamId && event.eventId && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <PhotoUploader
                teamId={event.teamId}
                eventId={event.eventId}
                label="Add photos"
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-navy ring-1 ring-black/10 hover:bg-white"
                onUploaded={() => setReload((n) => n + 1)}
              />
              {promoPhotos.length === 0 && template === "promo" && (
                <span className="text-xs text-stone-500">
                  Photos you add will appear here.
                </span>
              )}
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
