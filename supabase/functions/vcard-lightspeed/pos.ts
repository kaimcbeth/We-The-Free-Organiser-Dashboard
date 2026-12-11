// V-Card partner shops on tills other than Lightspeed Retail (Kai, 7 Dec 2026;
// 0278). These tills can't attach a customer from a scanned code, so the shop
// adds a $0 item "We The Free V-Card" with the barcode / SKU WTF-VCARD (the
// partner's customer_code). Scanning the member's card adds it to the sale; a
// sale counts when one of its lines is that item.
//
//   square                 Square + Square for Restaurants (OAuth; SQUARE_APPLICATION_ID,
//                          SQUARE_APPLICATION_SECRET, SQUARE_ENV=sandbox for testing)
//   shopify                Shopify POS (OAuth per shop; SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET)
//   lightspeed_restaurant  Lightspeed Restaurant O-Series, ex-Kounta (OAuth;
//                          KOUNTA_CLIENT_ID, KOUNTA_CLIENT_SECRET)
//   loyverse               access token the shop makes in its Back Office
//   eposnow                API key + secret the shop makes in its Back Office
//
// None of these have been tried against a real account yet: field names come
// from each API's docs and are read defensively.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { MonthTotals } from "./totals.ts";

export type Pos =
  | "square"
  | "shopify"
  | "lightspeed_restaurant"
  | "loyverse"
  | "eposnow";
export const POS_LIST: Pos[] = [
  "square",
  "shopify",
  "lightspeed_restaurant",
  "loyverse",
  "eposnow",
];
export const OAUTH_POS: Pos[] = ["square", "shopify", "lightspeed_restaurant"];

export type PosPartner = {
  id: string;
  pos: string;
  customer_code: string;
  timezone: string;
  pos_account: string | null;
  pos_item_id: string | null;
};

type Tok = {
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
};

const env = (k: string) => Deno.env.get(k);
const SQ_HOST =
  env("SQUARE_ENV") === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
const SHOPIFY_VERSION = "2025-10";

const num = (v: unknown) => {
  const n =
    typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : 0;
};
const cents = (n: number) => Math.round(n * 100) / 100;

// A line (or product) is the V-Card item when any of its text values is the
// code, or its name says "V-Card". Looks a few levels deep, so it works
// whatever the till calls the field (sku, barcode, code, product.name…).
export function isVCard(x: unknown, code: string, depth = 0): boolean {
  if (x == null || depth > 3) return false;
  if (typeof x === "string") {
    const s = x.trim().toLowerCase();
    return s === code.toLowerCase() || /\bv-?card\b/.test(s);
  }
  if (Array.isArray(x)) return x.some((v) => isVCard(v, code, depth + 1));
  if (typeof x === "object")
    return Object.values(x as Record<string, unknown>).some((v) =>
      isVCard(v, code, depth + 1),
    );
  return false;
}

export function posReady(pos: Pos) {
  if (pos === "square")
    return !!env("SQUARE_APPLICATION_ID") && !!env("SQUARE_APPLICATION_SECRET");
  if (pos === "shopify")
    return !!env("SHOPIFY_CLIENT_ID") && !!env("SHOPIFY_CLIENT_SECRET");
  if (pos === "lightspeed_restaurant")
    return !!env("KOUNTA_CLIENT_ID") && !!env("KOUNTA_CLIENT_SECRET");
  return true; // the shop brings its own key
}

// ---- Connecting (OAuth) ---------------------------------------------------

export function authorizeUrl(
  pos: Pos,
  token: string,
  self: string,
  shop?: string,
) {
  const state = `${pos}.${token}`;
  if (pos === "square") {
    const q = new URLSearchParams({
      client_id: env("SQUARE_APPLICATION_ID")!,
      scope: "MERCHANT_PROFILE_READ ORDERS_READ ITEMS_READ",
      session: "false",
      state,
      redirect_uri: self,
    });
    return `${SQ_HOST}/oauth2/authorize?${q}`;
  }
  if (pos === "shopify") {
    const q = new URLSearchParams({
      client_id: env("SHOPIFY_CLIENT_ID")!,
      scope: "read_orders,read_products",
      redirect_uri: self,
      state,
    });
    return `https://${shop}/admin/oauth/authorize?${q}`;
  }
  const q = new URLSearchParams({
    client_id: env("KOUNTA_CLIENT_ID")!,
    redirect_uri: self,
    response_type: "code",
    state,
  });
  return `https://my.kounta.com/authorize?${q}`;
}

// "myshop", "myshop.myshopify.com" or the admin URL → "myshop.myshopify.com"
export function shopDomain(input: string) {
  let s = input.trim().toLowerCase();
  const admin = s.match(/admin\.shopify\.com\/store\/([a-z0-9-]+)/);
  if (admin) s = admin[1];
  s = s.replace(/^https?:\/\//, "").split("/")[0];
  if (!s.endsWith(".myshopify.com")) s = `${s}.myshopify.com`;
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(s) ? s : null;
}

async function hmacHex(secret: string, text: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Shopify signs its callback; anything else is refused.
export async function shopifyCallbackOk(params: URLSearchParams) {
  const hmac = params.get("hmac");
  if (!hmac) return false;
  const rest = [...params.entries()]
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return (await hmacHex(env("SHOPIFY_CLIENT_SECRET")!, rest)) === hmac;
}

async function postJson(url: string, body: unknown, what: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token)
    throw new Error(
      `${what} ${res.status}: ${data.error_description ?? data.message ?? data.error ?? "no token"}`,
    );
  return data;
}

// Swap the callback's code for tokens. Returns what to save.
export async function exchangeCode(
  pos: Pos,
  code: string,
  self: string,
  shop?: string,
): Promise<Tok & { account: string | null }> {
  if (pos === "square") {
    const d = await postJson(
      `${SQ_HOST}/oauth2/token`,
      {
        client_id: env("SQUARE_APPLICATION_ID"),
        client_secret: env("SQUARE_APPLICATION_SECRET"),
        code,
        grant_type: "authorization_code",
        redirect_uri: self,
      },
      "Square token",
    );
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token ?? null,
      expires_at: d.expires_at ?? null,
      account: d.merchant_id ?? null,
    };
  }
  if (pos === "shopify") {
    const d = await postJson(
      `https://${shop}/admin/oauth/access_token`,
      {
        client_id: env("SHOPIFY_CLIENT_ID"),
        client_secret: env("SHOPIFY_CLIENT_SECRET"),
        code,
      },
      "Shopify token",
    );
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token ?? null,
      expires_at: d.expires_in
        ? new Date(Date.now() + d.expires_in * 1000).toISOString()
        : null,
      account: shop!,
    };
  }
  const d = await postJson(
    "https://api.kounta.com/v1/token.json",
    {
      client_id: env("KOUNTA_CLIENT_ID"),
      client_secret: env("KOUNTA_CLIENT_SECRET"),
      code,
      grant_type: "authorization_code",
      redirect_uri: self,
    },
    "Lightspeed Restaurant token",
  );
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token ?? null,
    expires_at: new Date(
      Date.now() + (d.expires_in ?? 3600) * 1000,
    ).toISOString(),
    account: null, // the company id, looked up below
  };
}

async function refresh(pos: Pos, t: Tok, shop: string | null): Promise<Tok> {
  if (!t.refresh_token)
    throw new Error("The connection has expired. Connect again.");
  if (pos === "square") {
    const d = await postJson(
      `${SQ_HOST}/oauth2/token`,
      {
        client_id: env("SQUARE_APPLICATION_ID"),
        client_secret: env("SQUARE_APPLICATION_SECRET"),
        refresh_token: t.refresh_token,
        grant_type: "refresh_token",
      },
      "Square refresh",
    );
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token ?? t.refresh_token,
      expires_at: d.expires_at ?? null,
    };
  }
  if (pos === "shopify") {
    const d = await postJson(
      `https://${shop}/admin/oauth/access_token`,
      {
        client_id: env("SHOPIFY_CLIENT_ID"),
        client_secret: env("SHOPIFY_CLIENT_SECRET"),
        grant_type: "refresh_token",
        refresh_token: t.refresh_token,
      },
      "Shopify refresh",
    );
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token ?? t.refresh_token,
      expires_at: d.expires_in
        ? new Date(Date.now() + d.expires_in * 1000).toISOString()
        : null,
    };
  }
  const d = await postJson(
    "https://api.kounta.com/v1/token.json",
    {
      client_id: env("KOUNTA_CLIENT_ID"),
      client_secret: env("KOUNTA_CLIENT_SECRET"),
      refresh_token: t.refresh_token,
      grant_type: "refresh_token",
    },
    "Lightspeed Restaurant refresh",
  );
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token ?? t.refresh_token,
    expires_at: new Date(
      Date.now() + (d.expires_in ?? 3600) * 1000,
    ).toISOString(),
  };
}

export async function saveToken(
  db: SupabaseClient,
  partnerId: string,
  pos: Pos,
  t: Tok,
) {
  const { error } = await db.from("vcard_pos_tokens").upsert({
    partner_id: partnerId,
    pos,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: t.expires_at,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

async function token(db: SupabaseClient, p: PosPartner): Promise<Tok> {
  const { data: t } = await db
    .from("vcard_pos_tokens")
    .select("access_token, refresh_token, expires_at")
    .eq("partner_id", p.id)
    .maybeSingle();
  if (!t) throw new Error("Not connected to the till yet.");
  const pos = p.pos as Pos;
  if (
    !OAUTH_POS.includes(pos) ||
    !t.expires_at ||
    new Date(t.expires_at).getTime() > Date.now() + 10 * 60_000
  )
    return t as Tok;
  const fresh = await refresh(pos, t as Tok, p.pos_account);
  await saveToken(db, p.id, pos, fresh);
  return fresh;
}

// ---- Calling the tills ----------------------------------------------------

async function call(
  url: string,
  init: RequestInit,
  what: string,
): Promise<{ body: any; headers: Headers }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if (res.status === 429 && attempt < 3) {
      const wait = Number(res.headers.get("Retry-After") ?? "5");
      await new Promise((r) => setTimeout(r, Math.min(wait, 30) * 1000));
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        body?.errors?.[0]?.detail ??
        body?.errors?.[0]?.message ??
        (typeof body?.errors === "string" ? body.errors : null) ??
        body?.message ??
        body?.error ??
        "";
      throw new Error(`${what} ${res.status}: ${msg}`.trim());
    }
    return { body, headers: res.headers };
  }
}

const sqHeaders = (tok: string) => ({
  Authorization: `Bearer ${tok}`,
  "Content-Type": "application/json",
  Accept: "application/json",
});
const sqApi = (path: string) => `${SQ_HOST}/v2${path}`;

const kounta = (path: string) => `https://api.kounta.com/v1${path}`;
const kHeaders = (tok: string) => ({
  Authorization: `Bearer ${tok}`,
  Accept: "application/json",
});

const LOYVERSE = "https://api.loyverse.com/v1.0";
const EPOS = "https://api.eposnowhq.com/api/v4";
const eposHeaders = (t: Tok) => ({
  Authorization: `Basic ${btoa(`${t.access_token}:${t.refresh_token ?? ""}`)}`,
  Accept: "application/json",
});

async function shopifyQuery(
  shop: string,
  tok: string,
  query: string,
  variables: Record<string, unknown>,
) {
  const { body } = await call(
    `https://${shop}/admin/api/${SHOPIFY_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": tok,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    },
    "Shopify",
  );
  if (body.errors?.length)
    throw new Error(`Shopify: ${body.errors[0].message ?? "query failed"}`);
  return body.data;
}

// Checks a key-based connection works (and finds the company for O-Series).
export async function checkConnection(pos: Pos, t: Tok) {
  if (pos === "loyverse") {
    await call(
      `${LOYVERSE}/merchant/`,
      { headers: { Authorization: `Bearer ${t.access_token}` } },
      "Loyverse",
    );
    return null;
  }
  if (pos === "eposnow") {
    await call(`${EPOS}/Device`, { headers: eposHeaders(t) }, "Epos Now");
    return null;
  }
  if (pos === "lightspeed_restaurant") {
    const { body } = await call(
      kounta("/companies/me.json"),
      { headers: kHeaders(t.access_token) },
      "Lightspeed Restaurant",
    );
    return body?.id != null ? String(body.id) : null;
  }
  return null;
}

// Looks for the $0 V-Card item, so the partner page can say it's set up.
export async function findItem(
  db: SupabaseClient,
  p: PosPartner,
): Promise<string | null> {
  const t = await token(db, p);
  const code = p.customer_code;
  let id: string | null = null;
  if (p.pos === "square") {
    const { body } = await call(
      sqApi("/catalog/search"),
      {
        method: "POST",
        headers: sqHeaders(t.access_token),
        body: JSON.stringify({
          object_types: ["ITEM_VARIATION"],
          query: {
            exact_query: { attribute_name: "sku", attribute_value: code },
          },
        }),
      },
      "Square",
    );
    id = body.objects?.[0]?.id ?? null;
    if (!id) {
      const { body: b2 } = await call(
        sqApi("/catalog/search-catalog-items"),
        {
          method: "POST",
          headers: sqHeaders(t.access_token),
          body: JSON.stringify({ text_filter: "V-Card", limit: 10 }),
        },
        "Square",
      );
      const item = (b2.items ?? []).find((i: unknown) => isVCard(i, code));
      id = item?.item_data?.variations?.[0]?.id ?? null;
    }
  } else if (p.pos === "shopify") {
    const d = await shopifyQuery(
      p.pos_account!,
      t.access_token,
      `query($q: String!) { productVariants(first: 1, query: $q) { nodes { id } } }`,
      { q: `sku:'${code}' OR barcode:'${code}'` },
    );
    id = d?.productVariants?.nodes?.[0]?.id ?? null;
  } else if (p.pos === "lightspeed_restaurant") {
    let url: string | null = kounta(
      `/companies/${p.pos_account}/products.json?limit=1000`,
    );
    for (let n = 0; url && n < 10 && !id; n++) {
      const { body, headers } = await call(
        url,
        { headers: kHeaders(t.access_token) },
        "Lightspeed Restaurant",
      );
      const list = Array.isArray(body) ? body : (body.products ?? []);
      const hit = list.find((x: unknown) => isVCard(x, code));
      if (hit?.id != null) id = String(hit.id);
      url = list.length ? headers.get("X-Next-Page") : null;
    }
  } else if (p.pos === "loyverse") {
    let cursor: string | null = null;
    for (let n = 0; n < 20 && !id; n++) {
      const q = new URLSearchParams({ limit: "250" });
      if (cursor) q.set("cursor", cursor);
      const { body } = await call(
        `${LOYVERSE}/items?${q}`,
        { headers: { Authorization: `Bearer ${t.access_token}` } },
        "Loyverse",
      );
      const hit = (body.items ?? []).find((x: unknown) => isVCard(x, code));
      if (hit?.id) id = String(hit.id);
      cursor = body.cursor ?? null;
      if (!cursor) break;
    }
  } else if (p.pos === "eposnow") {
    for (let page = 1; page <= 50 && !id; page++) {
      const { body } = await call(
        `${EPOS}/Product?page=${page}`,
        { headers: eposHeaders(t) },
        "Epos Now",
      );
      const list = Array.isArray(body) ? body : (body.Data ?? body.data ?? []);
      const hit = list.find((x: unknown) => isVCard(x, code));
      if (hit) id = String(hit.Id ?? hit.id);
      if (list.length < 200) break;
    }
  }
  await db.from("vcard_partners").update({ pos_item_id: id }).eq("id", p.id);
  return id;
}

// ---- The month's V-Card sales ---------------------------------------------

type Acc = { sales: number; refunds: number; price: number; tax: number };
const add = (a: Acc, exTax: number, tax: number) => {
  if (exTax < 0) a.refunds++;
  else a.sales++;
  a.price += exTax;
  a.tax += tax;
};
const done = (a: Acc): MonthTotals => ({
  sales: a.sales,
  refunds: a.refunds,
  spendExGst: cents(a.price),
  gst: cents(a.tax),
});

// Refunds may come back with positive or negative figures: take the sizes
// and make the whole thing negative for a refund.
const addSigned = (
  a: Acc,
  refund: boolean,
  total: number,
  tax: number,
  tip: number,
) => {
  const sign = refund ? -1 : 1;
  const t = Math.abs(tax);
  add(a, sign * (Math.abs(total) - t - Math.abs(tip)), sign * t);
};

// The sale a refund points back to, if the till says.
const refundSource = (o: any): string | null => {
  const v =
    o?.OriginalTransactionId ??
    o?.originalTransactionId ??
    o?.RefundedTransactionId ??
    o?.ParentTransactionId ??
    o?.refund_for ??
    o?.refunded_order_id ??
    o?.original_order_id ??
    o?.parent_id;
  return v == null || v === "" || v === 0 ? null : String(v);
};

// A line counts when it's the V-Card item (by id, else by its own words).
const lineHit = (line: any, p: PosPartner, ids: unknown[]) =>
  (p.pos_item_id != null && ids.some((i) => String(i) === p.pos_item_id)) ||
  isVCard(line, p.customer_code);

export async function monthTotals(
  db: SupabaseClient,
  p: PosPartner,
  from: Date,
  to: Date, // exclusive
): Promise<MonthTotals> {
  const t = await token(db, p);
  const a: Acc = { sales: 0, refunds: 0, price: 0, tax: 0 };

  if (p.pos === "square") {
    const { body: locs } = await call(
      sqApi("/locations"),
      { headers: sqHeaders(t.access_token) },
      "Square",
    );
    const ids = (locs.locations ?? [])
      .filter((l: any) => l.status !== "INACTIVE")
      .map((l: any) => l.id as string);
    const vcardOrders = new Map<string, boolean>();
    for (let i = 0; i < ids.length; i += 10) {
      let cursor: string | undefined;
      do {
        const { body } = await call(
          sqApi("/orders/search"),
          {
            method: "POST",
            headers: sqHeaders(t.access_token),
            body: JSON.stringify({
              location_ids: ids.slice(i, i + 10),
              cursor,
              limit: 500,
              query: {
                filter: {
                  state_filter: { states: ["COMPLETED"] },
                  date_time_filter: {
                    closed_at: {
                      start_at: from.toISOString(),
                      end_at: to.toISOString(),
                    },
                  },
                },
                sort: { sort_field: "CLOSED_AT", sort_order: "ASC" },
              },
            }),
          },
          "Square",
        );
        for (const o of body.orders ?? []) {
          const m = (x: any) => num(x?.amount) / 100;
          const hit = (lines: any[] | undefined) =>
            (lines ?? []).some((l: any) =>
              lineHit(l, p, [l.catalog_object_id]),
            );
          if (hit(o.line_items)) {
            if (o.id) vcardOrders.set(o.id, true);
            const tax = m(o.total_tax_money);
            add(a, m(o.total_money) - tax - m(o.total_tip_money), tax);
          }
          if (o.returns?.length) {
            // Staff refund the coffee, not the $0 V-Card line, so a return
            // counts when the V-Card is on it OR on the sale it came from.
            let isV = o.returns.some((r: any) => hit(r.return_line_items));
            if (!isV)
              for (const r of o.returns) {
                const src = r.source_order_id;
                if (!src) continue;
                if (!vcardOrders.has(src)) {
                  const { body: got } = await call(
                    sqApi("/orders/batch-retrieve"),
                    {
                      method: "POST",
                      headers: sqHeaders(t.access_token),
                      body: JSON.stringify({ order_ids: [src] }),
                    },
                    "Square",
                  );
                  vcardOrders.set(src, hit(got.orders?.[0]?.line_items));
                }
                if (vcardOrders.get(src)) isV = true;
              }
            if (isV) {
              const ra = o.return_amounts ?? {};
              const tax = m(ra.tax_money);
              add(a, -(m(ra.total_money) - tax - m(ra.tip_money)), -tax);
            }
          }
        }
        cursor = body.cursor;
      } while (cursor);
    }
    return done(a);
  }

  if (p.pos === "shopify") {
    // Orders search has no barcode filter; the item's SKU is the code.
    const q = `sku:'${p.customer_code}' processed_at:>='${from.toISOString()}' processed_at:<'${to.toISOString()}'`;
    let after: string | null = null;
    for (let n = 0; n < 200; n++) {
      const d = await shopifyQuery(
        p.pos_account!,
        t.access_token,
        `query($q: String!, $after: String) {
          orders(first: 20, after: $after, query: $q) {
            pageInfo { hasNextPage endCursor }
            nodes {
              cancelledAt test
              currentTotalPriceSet { shopMoney { amount } }
              currentTotalTaxSet { shopMoney { amount } }
              totalTipReceivedSet { shopMoney { amount } }
              totalRefundedSet { shopMoney { amount } }
              lineItems(first: 30) { nodes { sku name variant { id barcode } } }
            }
          }
        }`,
        { q, after },
      );
      for (const o of d?.orders?.nodes ?? []) {
        if (o.cancelledAt || o.test) continue;
        // the search should already have done this; make sure
        if (
          !(o.lineItems?.nodes ?? []).some((l: any) =>
            lineHit(l, p, [l.variant?.id]),
          )
        )
          continue;
        const tax = num(o.currentTotalTaxSet?.shopMoney?.amount);
        const ex =
          num(o.currentTotalPriceSet?.shopMoney?.amount) -
          tax -
          num(o.totalTipReceivedSet?.shopMoney?.amount);
        add(a, ex, tax);
        if (num(o.totalRefundedSet?.shopMoney?.amount) > 0) a.refunds++;
      }
      const pi = d?.orders?.pageInfo;
      if (!pi?.hasNextPage) break;
      after = pi.endCursor;
    }
    return done(a);
  }

  if (p.pos === "lightspeed_restaurant") {
    const q = new URLSearchParams({
      created_gte: from.toISOString(),
      created_lt: to.toISOString(),
      limit: "1000",
    });
    let url: string | null = kounta(
      `/companies/${p.pos_account}/orders.json?${q}`,
    );
    const ok = (o: any) => {
      const c = new Date(o.created_at ?? o.updated_at ?? 0).getTime();
      return c >= from.getTime() && c < to.getTime();
    };
    // V-Card orders by id, so a refund of only the coffee still counts
    const vcardOrders = new Map<string, boolean>();
    const kHit = (o: any) =>
      (o?.lines ?? []).some((l: any) =>
        lineHit(l, p, [l.product?.id, l.product_id]),
      );
    for (let n = 0; url && n < 100; n++) {
      const { body, headers } = await call(
        url,
        { headers: kHeaders(t.access_token) },
        "Lightspeed Restaurant",
      );
      const list = Array.isArray(body) ? body : (body.orders ?? []);
      for (const o0 of list) {
        if (!ok(o0)) continue;
        if (/cancel|void|delet/i.test(String(o0.status ?? ""))) continue;
        let o = o0;
        if (!Array.isArray(o.lines)) {
          // the list may leave the lines out: fetch the whole order
          const { body: full } = await call(
            kounta(`/companies/${p.pos_account}/orders/${o0.id}.json`),
            { headers: kHeaders(t.access_token) },
            "Lightspeed Restaurant",
          );
          o = full;
        }
        const total = num(o.total);
        const src = refundSource(o);
        const refund =
          total < 0 ||
          src != null ||
          /refund/i.test(String(o.status ?? o.type ?? ""));
        let isV = kHit(o);
        if (!isV && refund && src) {
          if (!vcardOrders.has(src)) {
            const { body: got } = await call(
              kounta(
                `/companies/${p.pos_account}/orders/${encodeURIComponent(src)}.json`,
              ),
              { headers: kHeaders(t.access_token) },
              "Lightspeed Restaurant",
            ).catch(() => ({ body: null }));
            vcardOrders.set(src, kHit(got));
          }
          isV = !!vcardOrders.get(src);
        }
        if (!isV) continue;
        if (!refund && o.id != null) vcardOrders.set(String(o.id), true);
        // O-Series totals are tax-inclusive
        addSigned(
          a,
          refund,
          total,
          num(o.total_tax ?? o.tax),
          num(o.tip ?? o.tips),
        );
      }
      url = list.length ? headers.get("X-Next-Page") : null;
    }
    return done(a);
  }

  if (p.pos === "loyverse") {
    const vcardReceipts = new Map<string, boolean>();
    let cursor: string | null = null;
    for (let n = 0; n < 400; n++) {
      const q = new URLSearchParams({
        created_at_min: from.toISOString(),
        created_at_max: new Date(to.getTime() - 1).toISOString(),
        limit: "250",
      });
      if (cursor) q.set("cursor", cursor);
      const { body } = await call(
        `${LOYVERSE}/receipts?${q}`,
        { headers: { Authorization: `Bearer ${t.access_token}` } },
        "Loyverse",
      );
      for (const r of body.receipts ?? []) {
        if (r.cancelled_at) continue;
        const hit = (x: any) =>
          (x?.line_items ?? []).some((l: any) =>
            lineHit(l, p, [l.item_id, l.variant_id]),
          );
        const refund = String(r.receipt_type).toUpperCase() === "REFUND";
        let isV = hit(r);
        if (!isV && refund && r.refund_for) {
          // a refund of the coffee only still counts if the sale had the V-Card
          const src = String(r.refund_for);
          if (!vcardReceipts.has(src)) {
            const { body: got } = await call(
              `${LOYVERSE}/receipts/${encodeURIComponent(src)}`,
              { headers: { Authorization: `Bearer ${t.access_token}` } },
              "Loyverse",
            ).catch(() => ({ body: null }));
            vcardReceipts.set(src, hit(got));
          }
          isV = !!vcardReceipts.get(src);
        }
        if (!isV) continue;
        if (!refund && r.receipt_number)
          vcardReceipts.set(String(r.receipt_number), true);
        const sign = refund ? -1 : 1;
        const tax = Math.abs(num(r.total_tax));
        const ex = Math.abs(num(r.total_money)) - tax - Math.abs(num(r.tip));
        add(a, sign * ex, sign * tax);
      }
      cursor = body.cursor ?? null;
      if (!cursor) break;
    }
    return done(a);
  }

  if (p.pos === "eposnow") {
    // Epos Now dates are the shop's local days.
    const day = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: p.timezone }).format(d);
    const start = day(from);
    const end = day(new Date(to.getTime() - 1));
    const vcardTx = new Map<string, boolean>();
    const eItems = (tr: any) =>
      tr?.TransactionItems ?? tr?.transactionItems ?? [];
    const eHit = (tr: any) =>
      eItems(tr).some((l: any) => lineHit(l, p, [l.ProductId, l.productId]));
    for (let page = 1; page <= 500; page++) {
      const q = new URLSearchParams({
        startDate: start,
        endDate: end,
        page: String(page),
      });
      const { body } = await call(
        `${EPOS}/Transaction/GetByDate?${q}`,
        { headers: eposHeaders(t) },
        "Epos Now",
      );
      const list = Array.isArray(body) ? body : (body.Data ?? body.data ?? []);
      for (const tr of list) {
        const items = eItems(tr);
        const total = num(tr.TotalAmount ?? tr.Amount ?? tr.totalAmount);
        const src = refundSource(tr);
        const refund =
          total < 0 ||
          src != null ||
          tr.IsRefund === true ||
          tr.isRefund === true ||
          /refund/i.test(String(tr.TransactionType ?? tr.Type ?? ""));
        let isV = eHit(tr);
        if (!isV && refund && src) {
          if (!vcardTx.has(src)) {
            const { body: got } = await call(
              `${EPOS}/Transaction/${encodeURIComponent(src)}`,
              { headers: eposHeaders(t) },
              "Epos Now",
            ).catch(() => ({ body: null }));
            vcardTx.set(src, eHit(got));
          }
          isV = !!vcardTx.get(src);
        }
        if (!isV) continue;
        const own = tr.Id ?? tr.id ?? tr.TransactionId;
        if (!refund && own != null) vcardTx.set(String(own), true);
        let tax = num(tr.TotalTax ?? tr.Tax ?? tr.TaxAmount ?? tr.Vat);
        if (!tax)
          tax = items.reduce(
            (s: number, l: any) => s + num(l.TaxAmount ?? l.Tax ?? l.Vat),
            0,
          );
        // no tax figures at all: Australian prices include 1/11 GST
        if (!tax && total) tax = Math.abs(total) / 11;
        addSigned(a, refund, total, tax, num(tr.Tip ?? tr.Gratuity));
      }
      if (list.length < 200) break;
    }
    return done(a);
  }

  throw new Error(`Unknown till: ${p.pos}`);
}
