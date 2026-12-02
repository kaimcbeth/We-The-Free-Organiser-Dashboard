// Stock photo search for the graphic maker (Kai, 2 Dec 2026: "the ability
// to search basic stock photos … ie for a pickleball event"). Server only.
// Pexels when PEXELS_API_KEY is set on Vercel (Pexels stopped giving out new
// keys, 2 Dec 2026), else Pixabay when PIXABAY_API_KEY is set (free, instant
// key, no credit needed), else Openverse with only CC0 / public domain
// photos (no key, no credit needed, very hit and miss).

export type StockPhoto = {
  id: string; // "pexels:123", "pixabay:123" or "openverse:<uuid>"
  thumb: string;
  width: number;
  height: number;
  credit: string; // photographer, shown small under the results
};

const PEXELS = "https://api.pexels.com/v1";
const OPENVERSE = "https://api.openverse.org/v1/images";
const PIXABAY = "https://pixabay.com/api/";
const UA = "WTF Movement Hub (https://wtf-movement-hub.vercel.app)";

export const stockSource = () =>
  process.env.PEXELS_API_KEY
    ? "Pexels"
    : process.env.PIXABAY_API_KEY
      ? "Pixabay"
      : "Openverse";

type PixabayPhoto = {
  id: number;
  webformatURL: string;
  largeImageURL: string;
  imageWidth: number;
  imageHeight: number;
  user: string;
};

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  photographer: string;
  src: { medium: string; large2x: string };
};
type OpenversePhoto = {
  id: string;
  url: string;
  thumbnail: string;
  width: number | null;
  height: number | null;
  creator: string | null;
};

async function pexels(q: string, key: string): Promise<StockPhoto[]> {
  const r = await fetch(
    `${PEXELS}/search?query=${encodeURIComponent(q)}&per_page=24`,
    { headers: { Authorization: key }, next: { revalidate: 3600 } },
  );
  if (!r.ok) throw new Error(`pexels ${r.status}`);
  const j = (await r.json()) as { photos: PexelsPhoto[] };
  return j.photos.map((p) => ({
    id: `pexels:${p.id}`,
    thumb: p.src.medium,
    width: p.width,
    height: p.height,
    credit: p.photographer,
  }));
}

async function pixabay(
  q: string,
  key: string,
  type: "photo" | "illustration",
): Promise<StockPhoto[]> {
  const r = await fetch(
    `${PIXABAY}?key=${key}&q=${encodeURIComponent(q)}&image_type=${type}&safesearch=true&per_page=24`,
    { next: { revalidate: 86400 } }, // Pixabay asks for 24 h caching
  );
  if (!r.ok) throw new Error(`pixabay ${r.status}`);
  const j = (await r.json()) as { hits: PixabayPhoto[] };
  return j.hits.map((p) => ({
    id: `pixabay:${p.id}`,
    thumb: p.webformatURL,
    width: p.imageWidth,
    height: p.imageHeight,
    credit: p.user,
  }));
}

async function openverse(q: string): Promise<StockPhoto[]> {
  const r = await fetch(
    `${OPENVERSE}/?q=${encodeURIComponent(q)}&license=cc0,pdm&category=photograph&mature=false&page_size=20`,
    { headers: { "User-Agent": UA }, next: { revalidate: 3600 } },
  );
  if (!r.ok) throw new Error(`openverse ${r.status}`);
  const j = (await r.json()) as { results: OpenversePhoto[] };
  return j.results.map((p) => ({
    id: `openverse:${p.id}`,
    thumb: p.thumbnail,
    width: p.width ?? 0,
    height: p.height ?? 0,
    credit: p.creator ?? "",
  }));
}

// The main source first; when it has only a few (Kai, 2 Dec 2026: just 2
// for "pickleball" on Pixabay), Pixabay's illustrations and then Openverse
// fill it up (both free, no credit needed).
export async function searchStock(q: string): Promise<StockPhoto[]> {
  const pex = process.env.PEXELS_API_KEY;
  const pix = process.env.PIXABAY_API_KEY;
  const steps: (() => Promise<StockPhoto[]>)[] = [];
  if (pex) steps.push(() => pexels(q, pex));
  if (pix) {
    steps.push(() => pixabay(q, pix, "photo"));
    steps.push(() => pixabay(q, pix, "illustration"));
  }
  steps.push(() => openverse(q));
  const out: StockPhoto[] = [];
  const seen = new Set<string>();
  let failed = 0;
  for (const step of steps) {
    const got = await step().catch(() => {
      failed++;
      return [] as StockPhoto[];
    });
    for (const p of got)
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push(p);
      }
    if (out.length >= 12) break;
  }
  if (!out.length && failed === steps.length)
    throw new Error("all sources failed");
  return out.slice(0, 36);
}

// The full-size image URL for a result id, looked up again on the server so
// the image route can't be used to fetch any address.
export async function stockImageUrl(id: string): Promise<string | null> {
  const [source, ref] = id.split(":");
  if (source === "pexels" && /^\d+$/.test(ref ?? "")) {
    const key = process.env.PEXELS_API_KEY;
    if (!key) return null;
    const r = await fetch(`${PEXELS}/photos/${ref}`, {
      headers: { Authorization: key },
    });
    if (!r.ok) return null;
    return ((await r.json()) as PexelsPhoto).src.large2x;
  }
  if (source === "pixabay" && /^\d+$/.test(ref ?? "")) {
    const key = process.env.PIXABAY_API_KEY;
    if (!key) return null;
    const r = await fetch(`${PIXABAY}?key=${key}&id=${ref}`, {
      next: { revalidate: 86400 },
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { hits: PixabayPhoto[] };
    return j.hits[0]?.largeImageURL ?? null;
  }
  if (source === "openverse" && /^[0-9a-f-]{36}$/i.test(ref ?? "")) {
    const r = await fetch(`${OPENVERSE}/${ref}/`, {
      headers: { "User-Agent": UA },
    });
    if (!r.ok) return null;
    const p = (await r.json()) as OpenversePhoto;
    // The original file (CC0 or public domain).
    return p.url?.startsWith("https://") ? p.url : null;
  }
  return null;
}
