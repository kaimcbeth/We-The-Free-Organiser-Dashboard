// "New" tags on Resources (Kai, 13 Nov 2026): a card added in the last
// NEW_DAYS days shows a tag until that person opens it (resource_seen, 0235).
// Add a line here whenever a resource is added.

export const NEW_DAYS = 30;

export const RESOURCE_ADDED: Record<string, string> = {
  features: "2026-12-14",
  savings: "2026-12-14",
  athletes: "2026-12-14",
  facts: "2026-12-07",
  whatsapp: "2026-12-02",
  hangouts: "2026-11-13",
  chatstats: "2026-12-08",
  pdrs: "2026-11-26",
  meetings: "2026-11-26",
  "grant-payments": "2026-12-03",
  vcard: "2026-12-04",
  equipment: "2026-11-11", // Build Your Kit
  social: "2026-11-05",
  "engagement-pod": "2026-11-05",
  "/resources/team-fundraising-guide-2025.pdf": "2026-11-05",
  ibc: "2026-10-31",
  prizes: "2026-10-30",
  "movie-player": "2026-10-30",
};

export function isFresh(key: string, today = new Date()) {
  const added = RESOURCE_ADDED[key];
  if (!added) return false;
  const days =
    (today.getTime() - new Date(`${added}T00:00:00`).getTime()) / 86400000;
  return days >= 0 && days < NEW_DAYS;
}
