// Spare gear between communities (Kai, 3 Dec 2026; 0270, Edge Function
// postage-quote, plan in Project doc claude/spare_gear_plan.md).
import { createClient } from "@/lib/supabase/client";

export type Parcel = { l: number; w: number; h: number; kg: number };

// One item's parcel (cm, kg) for each piece of equipment (Kai: "I set a
// standard size and weight for every equipment item … the giving team can
// change it"). Soft things (bags, covers) are sized folded up. Keys are inventory keys ("signs:best") or item keys; several
// of one item stack (height and weight × how many).
export const PARCELS: Record<string, Parcel> = {
  "table:budget": { l: 95, w: 76, h: 9, kg: 14 }, // 6ft trestle, folded in half
  "table:best": { l: 75, w: 22, h: 16, kg: 6 }, // Kings roll-up, in its bag
  "signs:best": { l: 85, w: 60, h: 1, kg: 0.7 }, // A1 corflute
  "signs:diy": { l: 60, w: 43, h: 1, kg: 0.4 }, // A2 foam board
  headphones: { l: 20, w: 18, h: 8, kg: 0.3 },
  viewing_devices: { l: 40, w: 30, h: 6, kg: 2.2 }, // laptop, padded
  "table_banner:best": { l: 40, w: 30, h: 5, kg: 0.6 }, // folded fabric
  "table_banner:diy": { l: 60, w: 43, h: 3, kg: 0.8 },
  sign_carry_bag: { l: 35, w: 25, h: 4, kg: 0.4 }, // soft: folded
  headphone_splitters: { l: 10, w: 8, h: 2, kg: 0.05 },
  kit_bag: { l: 40, w: 30, h: 10, kg: 1.2 }, // soft: squashed flat
  "a_frame:budget": { l: 92, w: 62, h: 6, kg: 6 },
  "a_frame:best": { l: 92, w: 62, h: 6, kg: 7 },
  "standup_banner:budget": { l: 88, w: 12, h: 12, kg: 3.5 },
  "standup_banner:best": { l: 90, w: 15, h: 15, kg: 4 },
  hand_trolley: { l: 75, w: 45, h: 12, kg: 7 },
  sign_pole_bag: { l: 25, w: 15, h: 3, kg: 0.2 }, // soft: folded (Kai, 3 Dec 2026)
  video_player_box: { l: 33, w: 33, h: 6, kg: 0.6 },
  reaction_tv: { l: 82, w: 52, h: 12, kg: 5.5 },
  spring_clamps: { l: 18, w: 10, h: 4, kg: 0.15 },
  sign_clamps: { l: 15, w: 10, h: 5, kg: 0.2 },
  power_station: { l: 30, w: 22, h: 22, kg: 3.6 },
  lanyards: { l: 15, w: 10, h: 0.3, kg: 0.03 },
  vr_headset: { l: 25, w: 20, h: 15, kg: 0.7 },
  lav_mic: { l: 12, w: 8, h: 4, kg: 0.1 },
  video_station_covers: { l: 30, w: 25, h: 3, kg: 0.4 }, // soft: folded
  media_wall: { l: 95, w: 22, h: 22, kg: 7 },
  sign_poles: { l: 120, w: 8, h: 8, kg: 1.2 }, // too long for Australia Post
  bell: { l: 12, w: 12, h: 10, kg: 0.3 },
};
const FALLBACK: Parcel = { l: 30, w: 20, h: 10, kg: 1 };

// Sizes a community can offer separately (Kai, 3 Dec 2026: "both a1, a2 and
// a0 signs"). The size goes in the listing's name: "Handheld Signs (A1)".
// 5 mm corflute / foam board. A0 is longer than Australia Post takes.
export const SIZES: Record<string, { label: string; parcel: Parcel }[]> = {
  signs: [
    { label: "A2", parcel: { l: 60, w: 43, h: 0.6, kg: 0.35 } },
    { label: "A1", parcel: { l: 85, w: 60, h: 0.6, kg: 0.7 } },
    { label: "A0", parcel: { l: 119, w: 85, h: 0.6, kg: 1.4 } },
  ],
};
export const sizeOf = (name: string) => name.match(/\(([^)]+)\)$/)?.[1] ?? null;

export const parcelFor = (invKey: string, itemKey: string): Parcel =>
  PARCELS[invKey] ?? PARCELS[itemKey] ?? FALLBACK;

// Never offered: aerosols can't go by post.
export const NOT_POSTABLE = new Set(["disinfectant_spray"]);

export type SpareCondition = "like_new" | "good" | "well_used";
export const SPARE_CONDITIONS: { id: SpareCondition; label: string }[] = [
  { id: "like_new", label: "Like new" },
  { id: "good", label: "Good" },
  { id: "well_used", label: "Well used" },
];
export const conditionLabel = (c: string) =>
  SPARE_CONDITIONS.find((x) => x.id === c)?.label ?? c;

// The community's own offer (my_spare_gear).
export type MyListing = {
  id: string;
  item_key: string;
  inv_key: string;
  version: string | null;
  name: string;
  quantity: number;
  condition: SpareCondition;
  note: string | null;
  from_postcode: string;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  weight_kg: number;
  available: number;
  claims: {
    id: string;
    quantity: number;
    status: "held" | "sent";
    to: string;
    claimed_at: string;
    sent_at: string | null;
  }[];
};

// Another community's offer (spare_gear_available).
export type SpareListing = {
  id: string;
  item_key: string;
  inv_key: string;
  version: string | null;
  name: string;
  condition: SpareCondition;
  note: string | null;
  from: string;
  available: number;
};

// This community's picks from others (my_spare_claims).
export type MyClaim = {
  id: string;
  listing: string;
  item_key: string;
  inv_key: string;
  name: string;
  quantity: number;
  status: "held" | "sent" | "arrived";
  from: string;
  postage: number | null;
  tracking: string | null;
  claimed_at: string;
  sent_at: string | null;
  arrived_at: string | null;
  overdue: boolean;
};

export type Quote = {
  cost?: number;
  service?: string;
  days?: string | null;
  error?: string;
};

export const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;

export async function quote(body: {
  to: string;
  qty: number;
  listing?: string;
  from?: string;
  dims?: Parcel;
}): Promise<Quote> {
  const { data, error } = await createClient().functions.invoke(
    "postage-quote",
    { body: { action: "quote", ...body } },
  );
  if (error) return { error: "Couldn't get a postage price just now." };
  return data as Quote;
}

// The community's postcode, for postage estimates before there's an address:
// its map location (OpenStreetMap's Photon, from the browser), else
// Australia Post's place search on its name. Kept on this device.
const PC_KEY = (team: string) => `wtf-community-postcode-${team}`;
export function savedPostcode(team: string): string | null {
  try {
    return localStorage.getItem(PC_KEY(team));
  } catch {
    return null;
  }
}
export function savePostcode(team: string, pc: string) {
  try {
    localStorage.setItem(PC_KEY(team), pc);
  } catch {
    // private browsing: fine
  }
}
export async function communityPostcode(team: string): Promise<string | null> {
  const saved = savedPostcode(team);
  if (saved) return saved;
  const supabase = createClient();
  const { data: t } = await supabase
    .from("teams")
    .select("lat, lng")
    .eq("id", team)
    .maybeSingle();
  if (t?.lat != null && t?.lng != null) {
    try {
      const r = await fetch(
        `https://photon.komoot.io/reverse?lat=${t.lat}&lon=${t.lng}&limit=1`,
      );
      const g = await r.json();
      const pc = String(g?.features?.[0]?.properties?.postcode ?? "").match(
        /\b\d{4}\b/,
      )?.[0];
      if (pc) {
        savePostcode(team, pc);
        return pc;
      }
    } catch {
      // fall back to Australia Post
    }
  }
  const { data } = await supabase.functions.invoke("postage-quote", {
    body: { action: "postcode", team },
  });
  const pc = (data as { postcode?: string } | null)?.postcode ?? null;
  if (pc) savePostcode(team, pc);
  return pc;
}
