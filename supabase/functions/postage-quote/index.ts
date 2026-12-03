// Australia Post postage for spare gear between communities (Kai, 3 Dec 2026:
// "Postage estimate given location and size", live quotes from Australia
// Post). Uses the Postage Assessment Calculator (retail prices) with the
// Edge Function secret AUSPOST_PAC_KEY.
//
// POST (signed in; signed out only a listing's quote or a place-name postcode):
//   { action: "postcode", team: <team id> } or { action: "postcode", q: "Parramatta" }
//     → { postcode, place } (Australia Post's place search, exact name first)
//   { action: "quote", to: "4215", listing: <spare_gear id>, qty: 2 }
//   { action: "quote", to: "4215", from: "2000", dims: {l, w, h, kg}, qty: 2 }
//     → { cost, service, days, parcel: {l, w, h, kg} } or { error }
// Several items go in one parcel: length and width stay, height and weight
// are multiplied by how many.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const PAC = "https://digitalapi.auspost.com.au";
const MAX_LENGTH = 105; // cm, Australia Post's limit for a parcel's longest side
const MAX_KG = 22;
const MAX_CUBIC = 0.25; // m³

type Dims = { l: number; w: number; h: number; kg: number };

async function pac(path: string, key: string) {
  const res = await fetch(PAC + path, { headers: { "AUTH-KEY": key } });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text);
  } catch {
    // not JSON (e.g. an HTML error page)
  }
  return { ok: res.ok, status: res.status, body, text };
}

function parcel(d: Dims, qty: number): Dims {
  const n = Math.max(1, Math.min(999, Math.round(qty)));
  const sides = [d.l, d.w].sort((a, b) => b - a);
  return {
    l: Math.ceil(sides[0]),
    w: Math.ceil(sides[1]),
    h: Math.ceil(d.h * n),
    kg: Math.round(d.kg * n * 100) / 100,
  };
}

function tooBig(p: Dims): string | null {
  const longest = Math.max(p.l, p.w, p.h);
  if (longest > MAX_LENGTH)
    return `Too long to post: Australia Post takes parcels up to ${MAX_LENGTH} cm on the longest side (this is ${longest} cm).`;
  if (p.kg > MAX_KG)
    return `Too heavy to post in one parcel: Australia Post takes up to ${MAX_KG} kg (this is ${p.kg} kg).`;
  if ((p.l * p.w * p.h) / 1_000_000 > MAX_CUBIC)
    return "Too big to post in one parcel. Try fewer at a time.";
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const key = Deno.env.get("AUSPOST_PAC_KEY");
    if (!key)
      return json({ error: "Australia Post prices aren't switched on yet." });
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });
    const { data: me } = await asUser.auth.getUser();
    const input = await req.json().catch(() => ({}));
    // The public Build Your Kit demo (Kai, 3 Dec 2026): signed-out visitors
    // can price real listings and look up a postcode by place name, nothing
    // else.
    if (
      !me?.user &&
      !(input.action === "quote" && input.listing && !input.dims) &&
      !(input.action === "postcode" && input.q && !input.team)
    )
      return json({ error: "Sign in first." }, 401);

    if (input.action === "postcode") {
      // Australia Post's place search (the app tries the community's map
      // location in the browser first: OpenStreetMap services refuse
      // Supabase's servers). Exact name first: it lists North Parramatta
      // before Parramatta, and has no "Gold Coast".
      let q = String(input.q ?? "").trim().slice(0, 60);
      if (!q && input.team) {
        const admin = createClient(
          url,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        );
        const { data: t } = await admin
          .from("teams")
          .select("name")
          .eq("id", input.team)
          .maybeSingle();
        q = String(t?.name ?? "").split(",")[0].trim();
      }
      if (!q) return json({ error: "Which place?" });
      const r = await pac(
        `/postcode/search.json?q=${encodeURIComponent(q)}&excludePostBoxFlag=true`,
        key,
      );
      const raw = (r.body as { localities?: { locality?: unknown } })
        .localities?.locality;
      const list = (Array.isArray(raw) ? raw : raw ? [raw] : []) as {
        location?: string;
        postcode?: number | string;
        state?: string;
        category?: string;
      }[];
      const area = list.filter((l) => /delivery area/i.test(l.category ?? ""));
      const best =
        area.find((l) => l.location?.toLowerCase() === q.toLowerCase()) ??
        area[0] ??
        list[0];
      if (!best?.postcode) return json({ error: "Couldn't find a postcode." });
      return json({
        postcode: String(best.postcode).padStart(4, "0"),
        place: `${best.location ?? q}${best.state ? ` ${best.state}` : ""}`,
      });
    }

    if (input.action !== "quote") return json({ error: "Unknown action." });
    const to = String(input.to ?? "");
    if (!/^\d{4}$/.test(to)) return json({ error: "Add a 4-digit postcode." });
    let from = String(input.from ?? "");
    let dims: Dims | null = input.dims
      ? {
          l: Number(input.dims.l),
          w: Number(input.dims.w),
          h: Number(input.dims.h),
          kg: Number(input.dims.kg),
        }
      : null;
    if (input.listing) {
      // The listing's own size and postcode (read with the service role: the
      // table is closed to everyone else).
      const admin = createClient(
        url,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data: s } = await admin
        .from("spare_gear")
        .select("from_postcode, length_cm, width_cm, height_cm, weight_kg")
        .eq("id", input.listing)
        .maybeSingle();
      if (!s) return json({ error: "That spare gear isn't on offer any more." });
      from = s.from_postcode;
      dims = {
        l: Number(s.length_cm),
        w: Number(s.width_cm),
        h: Number(s.height_cm),
        kg: Number(s.weight_kg),
      };
    }
    if (!/^\d{4}$/.test(from)) return json({ error: "Add the postcode it's posted from." });
    if (!dims || [dims.l, dims.w, dims.h, dims.kg].some((n) => !(n > 0)))
      return json({ error: "Add the parcel's size and weight." });
    const p = parcel(dims, Number(input.qty ?? 1));
    const big = tooBig(p);
    if (big) return json({ error: big, parcel: p });

    const q = new URLSearchParams({
      from_postcode: from,
      to_postcode: to,
      length: String(p.l),
      width: String(p.w),
      height: String(p.h),
      weight: String(Math.max(0.01, p.kg)),
      service_code: "AUS_PARCEL_REGULAR",
    });
    const r = await pac(`/postage/parcel/domestic/calculate.json?${q}`, key);
    const result = (r.body as {
      postage_result?: {
        total_cost?: string;
        service?: string;
        delivery_time?: string;
      };
    }).postage_result;
    if (!r.ok || !result?.total_cost) {
      const msg = (r.body as { error?: { errorMessage?: string } }).error
        ?.errorMessage;
      console.log("PAC quote failed", r.status, r.text.slice(0, 300));
      return json({
        error: msg ?? "Australia Post couldn't price this one just now.",
        parcel: p,
      });
    }
    return json({
      cost: Number(result.total_cost),
      service: result.service ?? "Parcel Post",
      days: result.delivery_time ?? null,
      parcel: p,
    });
  } catch (e) {
    console.log("postage-quote error", e);
    return json({ error: "Couldn't get a postage price just now." }, 500);
  }
});
