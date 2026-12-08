import { EQUIPMENT_GUIDE } from "@/lib/resources";

// Every equipment item's share link (/gear/<key>) for the AI's resource list
// (Kai, 8 Dec 2026: "This auto reply should send the direct link"). Read by
// the desk-reply and desk-assistant Edge Functions, so it always matches the
// equipment guide. Public: nothing here that /gear doesn't already show.

const HUB = "https://wtf-movement-hub.vercel.app";

// Words people use that aren't in the item's own name.
const EXTRA: Record<string, string> = {
  table: "trestle folding fold",
  signs: "sign placard placards board handheld",
  headphones: "headphone earphones headset audio",
  viewing_devices: "laptop laptops screen device computer tablet",
  table_banner: "tablecloth table cloth cover throw banner front",
  sign_carry_bag: "bag carry signs",
  headphone_splitters: "splitter adapter audio",
  kit_bag: "backpack bag",
  a_frame: "aframe sandwich board",
  standup_banner: "pull up pullup roll up rollup banner",
  hand_trolley: "trolley cart",
  sign_pole_bag: "pole bag",
  video_player_box: "box player",
  reaction_tv: "tv television screen camera",
  disinfectant_spray: "spray wipes clean cleaning",
  spring_clamps: "clamp clamps",
  sign_clamps: "clamp clamps",
  power_station: "battery power bluetti charger",
  vr_headset: "vr virtual reality headset",
  lav_mic: "microphone mic lapel",
  video_station_covers: "cover covers station stretch",
  media_wall: "backdrop media wall photo",
  sign_poles: "pole poles stick",
};

const plain = (t: string) =>
  t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");
const firstSentence = (t: string) => {
  const s = plain(t).trim();
  const m = s.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : s).trim();
};

export function GET() {
  const links = [];
  for (const g of EQUIPMENT_GUIDE)
    for (const i of [...g.items, ...g.upgrades]) {
      const opts = i.options ?? [];
      links.push({
        title: `${i.name} (equipment guide)`,
        url: `${HUB}/gear/${i.key}`,
        about: firstSentence(i.about) || null,
        keywords: [
          i.name,
          i.key.replace(/_/g, " "),
          ...opts.map((o) => `${o.label} ${o.product ?? ""}`),
          EXTRA[i.key] ?? "",
          "equipment gear",
        ]
          .join(" ")
          .toLowerCase(),
      });
    }
  return Response.json(links, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
