// Plant-based athletes feed (Kai, 14 Dec 2026: "a resource that basically looks
// like an instagram feed but has pictures of vegan athletes that I can scroll
// down through"; then "this should all be plant-based athletes"). Public page /athletes, rows in `vegan_athletes` (0315).
// God / Community Manager add posts on the page itself (photo, name, sport,
// a bit about them, their Instagram). Photos go in the public `athletes`
// bucket; a photo_path starting with "/" is a file in public/ (the first
// posts were added that way).

export type Athlete = {
  id: string;
  name: string;
  sport: string;
  caption: string;
  instagram: string | null;
  photo_path: string;
  photo_w: number | null;
  photo_h: number | null;
  photo_credit: string | null;
  hidden: boolean;
  posted_at: string;
};

export const ATHLETE_COLUMNS =
  "id, name, sport, caption, instagram, photo_path, photo_w, photo_h, photo_credit, hidden, posted_at";

export const ATHLETES_BUCKET = "athletes";

export function athletePhotoUrl(path: string, supabaseUrl: string) {
  if (path.startsWith("/") || path.startsWith("http")) return path;
  return `${supabaseUrl}/storage/v1/object/public/${ATHLETES_BUCKET}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

// "@nimai_delgado", "instagram.com/nimai_delgado/" → "nimai_delgado".
export function cleanHandle(raw: string) {
  const h = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : null;
}

export const instagramUrl = (handle: string) =>
  `https://www.instagram.com/${handle}/`;

// Newest first, like a feed.
export const sortAthletes = (list: Athlete[]) =>
  [...list].sort((a, b) => b.posted_at.localeCompare(a.posted_at));
