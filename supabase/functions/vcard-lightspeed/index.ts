// V-Card partner shops on Lightspeed Retail (X-Series) (Kai, 4 Dec 2026;
// 0274). One function, several jobs:
//
//   GET  ?start=<connect token>     → sends the shop to Lightspeed to approve
//                                     read-only access
//   GET  ?code=…&domain_prefix=…&state=<token>
//                                   → Lightspeed's callback: swap the code for
//                                     tokens, find the V-Card customer, back to
//                                     the Hub's /partner/<token> page
//   POST {action: "monthly"}        → hourly cron: last month's statement for
//                                     every connected shop, from 9 am on the
//                                     1st in the shop's timezone; emailed when
//                                     the shop's auto_send is on
//   POST {action: "recalculate", partnerId, month}   (God / CM login)
//   POST {action: "send", statementId}               (God / CM login)
//   POST {action: "find_customer", partnerId}        (God / CM login)
//   GET  ?start=<token>&pos=square|shopify|lightspeed_restaurant[&shop=…]
//                                   → other tills' sign-in (pos.ts); their
//                                     callback comes back with state "<pos>.<token>"
//   POST {action: "connect_key", token, pos: loyverse|eposnow, key, secret?}
//   GET  ?debit=<connect token>     → Stripe's direct debit (BECS) setup page
//   POST {action: "settle", statementId}             (God / CM login)
//   POST ?stripe=1                  → Stripe webhook: invoice paid / failed,
//                                     direct debit set up or cancelled
//
// Secrets: LIGHTSPEED_CLIENT_ID, LIGHTSPEED_CLIENT_SECRET (from the
// Lightspeed developer portal; redirect URI = this function's URL),
// STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET (optional: without them the
// email asks the shop to reply for bank details), SMTP_* (shared with the
// other email functions), APP_URL (default the Hub), VCARD_EMAIL_CC
// (default SMTP_USER: a copy of every statement email).

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  addUp,
  donationOf,
  dueMonth,
  localNow,
  lsTime,
  monthKey,
  monthName,
  monthStartUtc,
  type LsSale,
} from "./totals.ts";
import {
  authorizeUrl,
  checkConnection,
  exchangeCode,
  findItem,
  monthTotals,
  OAUTH_POS,
  POS_LIST,
  posReady,
  saveToken,
  shopDomain,
  shopifyCallbackOk,
  type Pos,
} from "./pos.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SELF = `${SUPABASE_URL}/functions/v1/vcard-lightspeed`;
const APP_URL = (
  Deno.env.get("APP_URL") ?? "https://wtf-movement-hub.vercel.app"
).replace(/\/$/, "");
const CLIENT_ID = Deno.env.get("LIGHTSPEED_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("LIGHTSPEED_CLIENT_SECRET");
const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY");
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET");
const SCOPES = "sales:read customers:read";
const PAGE = 1000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const redirect = (url: string) =>
  new Response(null, { status: 302, headers: { Location: url } });
const page = (title: string, text: string) =>
  new Response(
    `<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#071130"><h1 style="font-size:1.4rem">${title}</h1><p>${text}</p></body>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

type Partner = {
  id: string;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  percent: number;
  customer_code: string;
  timezone: string;
  auto_send: boolean;
  connect_token: string;
  pos: string;
  pos_account: string | null;
  pos_item_id: string | null;
  ls_domain_prefix: string | null;
  ls_customer_id: string | null;
  connected_at: string | null;
  stripe_customer_id: string | null;
  debit_pm: string | null;
  debit_label: string | null;
};

type Statement = {
  id: string;
  partner_id: string;
  month: string;
  sales_count: number;
  refunds_count: number;
  spend_ex_gst: number;
  gst: number;
  percent: number;
  donation: number;
  pay_url: string | null;
  stripe_link_id: string | null;
  stripe_invoice_id: string | null;
  invoice_pdf: string | null;
  pay_status: string | null;
  pay_error: string | null;
  emailed_at: string | null;
  paid_at: string | null;
  error: string | null;
  calculated_at: string;
};

const TILL_NAME: Record<string, string> = {
  lightspeed: "Lightspeed",
  square: "Square",
  shopify: "Shopify",
  lightspeed_restaurant: "Lightspeed Restaurant",
  loyverse: "Loyverse",
  eposnow: "Epos Now",
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---- Lightspeed -----------------------------------------------------------

const base = (prefix: string) => `https://${prefix}.retail.lightspeed.app`;

async function tokenRequest(prefix: string, params: Record<string, string>) {
  const res = await fetch(`${base(prefix)}/api/1.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID!,
      client_secret: CLIENT_SECRET!,
      ...params,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token)
    throw new Error(
      `Lightspeed token ${res.status}: ${body.error_description ?? body.error ?? "no token"}`,
    );
  const expires = body.expires
    ? new Date(body.expires * 1000)
    : new Date(Date.now() + (body.expires_in ?? 3600) * 1000);
  return {
    access_token: body.access_token as string,
    refresh_token: body.refresh_token as string,
    expires_at: expires.toISOString(),
    domain_prefix: (body.domain_prefix as string) ?? prefix,
  };
}

async function accessToken(db: SupabaseClient, p: Partner) {
  const { data: t } = await db
    .from("vcard_lightspeed_tokens")
    .select("access_token, refresh_token, expires_at")
    .eq("partner_id", p.id)
    .maybeSingle();
  if (!t || !p.ls_domain_prefix)
    throw new Error("Not connected to Lightspeed.");
  if (new Date(t.expires_at).getTime() > Date.now() + 5 * 60_000)
    return t.access_token as string;
  // Using the refresh token revokes the old access token; save the new pair.
  const fresh = await tokenRequest(p.ls_domain_prefix, {
    grant_type: "refresh_token",
    refresh_token: t.refresh_token,
  });
  await db
    .from("vcard_lightspeed_tokens")
    .update({
      access_token: fresh.access_token,
      refresh_token: fresh.refresh_token || t.refresh_token,
      expires_at: fresh.expires_at,
      updated_at: new Date().toISOString(),
    })
    .eq("partner_id", p.id);
  return fresh.access_token;
}

async function lsGet(prefix: string, token: string, path: string) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base(prefix)}/api${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (res.status === 429 && attempt < 3) {
      const wait = Number(res.headers.get("Retry-After") ?? "5");
      await new Promise((r) => setTimeout(r, Math.min(wait, 30) * 1000));
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(
        `Lightspeed ${res.status} on ${path.split("?")[0]}: ${body.error ?? body.message ?? ""}`.trim(),
      );
    return body;
  }
}

async function findCustomer(db: SupabaseClient, p: Partner) {
  const token = await accessToken(db, p);
  const body = await lsGet(
    p.ls_domain_prefix!,
    token,
    `/2.0/search?type=customers&customer_code=${encodeURIComponent(p.customer_code)}`,
  );
  const list = (body.data ?? []) as { id: string; customer_code?: string }[];
  const hit =
    list.find(
      (c) =>
        (c.customer_code ?? "").toLowerCase() === p.customer_code.toLowerCase(),
    ) ?? list[0];
  await db
    .from("vcard_partners")
    .update({
      ls_customer_id: hit?.id ?? null,
      connection_error: hit
        ? null
        : `No customer with the code ${p.customer_code} in Lightspeed yet.`,
    })
    .eq("id", p.id);
  return hit?.id ?? null;
}

async function monthSales(p: Partner, token: string, y: number, m: number) {
  const from = monthStartUtc(y, m, p.timezone);
  const to = new Date(monthStartUtc(y, m + 1, p.timezone).getTime() - 1000);
  const sales: LsSale[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const q = new URLSearchParams({
      type: "sales",
      customer_id: p.ls_customer_id!,
      date_from: lsTime(from),
      date_to: lsTime(to),
      page_size: String(PAGE),
      offset: String(offset),
    });
    const body = await lsGet(p.ls_domain_prefix!, token, `/2.0/search?${q}`);
    const got = (body.data ?? []) as LsSale[];
    sales.push(...got);
    if (got.length < PAGE || offset > 50_000) break;
  }
  return sales;
}

// ---- Statements -----------------------------------------------------------

async function calculate(
  db: SupabaseClient,
  p: Partner,
  y: number,
  m: number,
): Promise<Statement> {
  const month = monthKey(y, m);
  let row: Record<string, unknown>;
  try {
    let t;
    if (p.pos && p.pos !== "lightspeed") {
      // Square, Shopify, O-Series, Loyverse, Epos Now: sales with the V-Card item
      if (!p.pos_item_id) await findItem(db, p).catch(() => null);
      t = await monthTotals(
        db,
        p,
        monthStartUtc(y, m, p.timezone),
        monthStartUtc(y, m + 1, p.timezone),
      );
    } else {
      if (!p.ls_customer_id && !(await findCustomer(db, p)))
        throw new Error(
          `No customer with the code ${p.customer_code} in Lightspeed yet.`,
        );
      const fresh = (
        await db.from("vcard_partners").select("*").eq("id", p.id).single()
      ).data as Partner;
      const token = await accessToken(db, fresh);
      t = addUp(await monthSales(fresh, token, y, m));
    }
    row = {
      sales_count: t.sales,
      refunds_count: t.refunds,
      spend_ex_gst: t.spendExGst,
      gst: t.gst,
      percent: p.percent,
      donation: donationOf(t.spendExGst, p.percent),
      calculated_at: new Date().toISOString(),
      error: null,
    };
  } catch (e) {
    row = {
      percent: p.percent,
      calculated_at: new Date().toISOString(),
      error: errText(e),
    };
  }
  const { data: old } = await db
    .from("vcard_statements")
    .select("*")
    .eq("partner_id", p.id)
    .eq("month", month)
    .maybeSingle();
  if (old) {
    // A paid statement keeps its numbers; a changed amount needs a new link.
    if ((old as Statement).paid_at) return old as Statement;
    if (
      row.donation !== undefined &&
      Number(row.donation) !== Number(old.donation)
    ) {
      if ((old as Statement).pay_status === "debit")
        throw new Error(
          "A direct debit for this month is already under way, so it can't change now.",
        );
      await voidInvoice((old as Statement).stripe_invoice_id);
      Object.assign(row, { pay_url: null, stripe_link_id: null });
      // (Columns from 0275; skipped if that migration isn't in yet.)
      if ("stripe_invoice_id" in old)
        Object.assign(row, {
          stripe_invoice_id: null,
          invoice_pdf: null,
          pay_status: null,
          pay_error: null,
        });
    }
    const { data, error } = await db
      .from("vcard_statements")
      .update(row)
      .eq("id", old.id)
      .select("*")
      .single();
    if (error) throw error;
    return data as Statement;
  }
  const { data, error } = await db
    .from("vcard_statements")
    .insert({ partner_id: p.id, month, ...row })
    .select("*")
    .single();
  if (error) throw error;
  return data as Statement;
}

// ---- Stripe ---------------------------------------------------------------
// Each statement becomes a Stripe invoice. Shops with direct debit (BECS,
// set up once from their partner page) are charged automatically; everyone
// else gets the invoice's Pay now page (card or bank account).

async function stripe(
  path: string,
  params: Record<string, string> | null = {},
  method = "POST",
) {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRIPE_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: method === "GET" || !params ? undefined : new URLSearchParams(params),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Stripe: ${body.error?.message ?? res.status}`);
  return body;
}
const stripeGet = (path: string) => stripe(path, null, "GET");

async function customerFor(db: SupabaseClient, p: Partner) {
  if (p.stripe_customer_id) return p.stripe_customer_id;
  const c = await stripe("/customers", {
    name: p.name,
    ...(p.contact_email ? { email: p.contact_email } : {}),
    "metadata[vcard_partner]": p.id,
  });
  await db
    .from("vcard_partners")
    .update({ stripe_customer_id: c.id })
    .eq("id", p.id);
  p.stripe_customer_id = c.id;
  return c.id as string;
}

async function voidInvoice(id: string | null) {
  if (!id || !STRIPE_KEY) return;
  await stripe(`/invoices/${id}/void`).catch(() => {});
}

async function makeInvoice(
  customer: string,
  p: Partner,
  s: Statement,
  types: string[],
) {
  const [y, m] = s.month.split("-").map(Number);
  const debit = !!p.debit_pm;
  const params: Record<string, string> = {
    customer,
    currency: "aud",
    auto_advance: "false",
    pending_invoice_items_behavior: "exclude",
    collection_method: debit ? "charge_automatically" : "send_invoice",
    description: `${Number(s.percent)}% of We The Free V-Card member spend at ${p.name} in ${monthName(y, m)} (excluding GST).`,
    footer: "Thank you for backing grassroots animal advocacy.",
    "metadata[vcard_statement]": s.id,
  };
  if (debit) params.default_payment_method = p.debit_pm!;
  else params.days_until_due = "14";
  types.forEach(
    (t, i) => (params[`payment_settings[payment_method_types][${i}]`] = t),
  );
  return await stripe("/invoices", params);
}

async function invoiceFor(db: SupabaseClient, p: Partner, s: Statement) {
  if (!STRIPE_KEY || s.paid_at || s.stripe_invoice_id || s.donation <= 0)
    return s;
  if (s.pay_url && s.stripe_link_id) return s; // older payment link still works
  const customer = await customerFor(db, p);
  const [y, m] = s.month.split("-").map(Number);
  let inv;
  try {
    inv = await makeInvoice(
      customer,
      p,
      s,
      p.debit_pm ? ["au_becs_debit"] : ["card", "au_becs_debit"],
    );
  } catch (e) {
    // Bank account payments not switched on in Stripe: cards only.
    if (p.debit_pm || !/becs|payment method/i.test(errText(e))) throw e;
    inv = await makeInvoice(customer, p, s, ["card"]);
  }
  await stripe("/invoiceitems", {
    customer,
    invoice: inv.id,
    currency: "aud",
    amount: String(Math.round(s.donation * 100)),
    description: `V-Card donation, ${monthName(y, m)}`,
  });
  const fin = await stripe(`/invoices/${inv.id}/finalize`, {
    auto_advance: "true",
  });
  let status = "open";
  let payError: string | null = null;
  if (p.debit_pm) {
    status = "debit";
    // Direct debit: start the payment now (it clears in a few business days).
    await stripe(`/invoices/${inv.id}/pay`).catch((e) => {
      status = "failed";
      payError = errText(e);
    });
  }
  const { data } = await db
    .from("vcard_statements")
    .update({
      stripe_invoice_id: inv.id,
      pay_url: fin.hosted_invoice_url,
      invoice_pdf: fin.invoice_pdf,
      pay_status: status,
      pay_error: payError,
    })
    .eq("id", s.id)
    .select("*")
    .single();
  return data as Statement;
}

// Paid some other way (ticked Paid on /vcard): close the Stripe invoice so
// it can't be paid or charged twice.
async function settleInvoice(db: SupabaseClient, s: Statement) {
  if (!STRIPE_KEY || !s.stripe_invoice_id || !s.paid_at) return;
  await stripe(`/invoices/${s.stripe_invoice_id}/pay`, {
    paid_out_of_band: "true",
  }).catch(() => {});
  await db
    .from("vcard_statements")
    .update({ pay_status: "paid" })
    .eq("id", s.id);
}

// Direct debit setup page (Stripe Checkout in setup mode, BECS only).
async function debitSetup(db: SupabaseClient, token: string) {
  const { data: p } = await db
    .from("vcard_partners")
    .select("*")
    .eq("connect_token", token)
    .eq("active", true)
    .maybeSingle();
  if (!p)
    return page(
      "Link not found",
      "This link isn't active. Ask We The Free for a new one.",
    );
  if (!STRIPE_KEY)
    return redirect(`${APP_URL}/partner/${token}?error=debit_not_ready`);
  const customer = await customerFor(db, p as Partner);
  const session = await stripe("/checkout/sessions", {
    mode: "setup",
    customer,
    currency: "aud",
    "allowed_payment_method_types[0]": "au_becs_debit",
    success_url: `${APP_URL}/partner/${token}?debit=done`,
    cancel_url: `${APP_URL}/partner/${token}`,
    "metadata[vcard_partner]": (p as Partner).id,
    "setup_intent_data[metadata][vcard_partner]": (p as Partner).id,
  });
  return redirect(session.url);
}

async function saveDebit(
  db: SupabaseClient,
  partnerId: string,
  setupIntent: string,
) {
  const si = await stripeGet(`/setup_intents/${setupIntent}`);
  const pmId =
    typeof si.payment_method === "string"
      ? si.payment_method
      : si.payment_method?.id;
  if (!pmId) return;
  const pm = await stripeGet(`/payment_methods/${pmId}`);
  const b = pm.au_becs_debit ?? {};
  const bsb = b.bsb_number
    ? `${String(b.bsb_number).slice(0, 3)}-${String(b.bsb_number).slice(3)}`
    : null;
  const label =
    [bsb && `BSB ${bsb}`, b.last4 && `account ending ${b.last4}`]
      .filter(Boolean)
      .join(", ") || "Bank account";
  await db
    .from("vcard_partners")
    .update({
      debit_pm: pmId,
      debit_label: label,
      debit_set_at: new Date().toISOString(),
    })
    .eq("id", partnerId);
  if (si.customer)
    await stripe(`/customers/${si.customer}`, {
      "invoice_settings[default_payment_method]": pmId,
    }).catch(() => {});
}

async function verifyStripe(req: Request, raw: string) {
  const header = req.headers.get("Stripe-Signature") ?? "";
  const parts = Object.fromEntries(
    header.split(",").map((kv) => kv.split("=", 2) as [string, string]),
  );
  const sigs = header
    .split(",")
    .filter((kv) => kv.startsWith("v1="))
    .map((kv) => kv.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(STRIPE_WEBHOOK_SECRET!),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${t}.${raw}`),
  );
  const hex = [...new Uint8Array(mac)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return sigs.includes(hex);
}

async function stripeWebhook(db: SupabaseClient, req: Request) {
  if (!STRIPE_WEBHOOK_SECRET) return json({ error: "not set up" }, 400);
  const raw = await req.text();
  if (!(await verifyStripe(req, raw)))
    return json({ error: "bad signature" }, 400);
  const event = JSON.parse(raw);
  const o = event.data?.object ?? {};
  try {
    if (event.type === "checkout.session.completed" && o.mode === "setup") {
      const partner = o.metadata?.vcard_partner;
      if (partner && o.setup_intent)
        await saveDebit(db, partner, o.setup_intent);
    } else if (event.type === "invoice.paid") {
      const id = o.metadata?.vcard_statement;
      if (id)
        await db
          .from("vcard_statements")
          .update({
            paid_at: new Date().toISOString(),
            paid_via:
              o.collection_method === "charge_automatically"
                ? "direct_debit"
                : "stripe",
            pay_status: "paid",
            pay_error: null,
          })
          .eq("id", id)
          .is("paid_at", null);
    } else if (event.type === "invoice.payment_failed") {
      const id = o.metadata?.vcard_statement;
      if (id)
        await db
          .from("vcard_statements")
          .update({
            pay_status: "failed",
            pay_error:
              o.last_finalization_error?.message ??
              "The payment didn't go through.",
          })
          .eq("id", id)
          .is("paid_at", null);
    } else if (
      event.type === "mandate.updated" &&
      o.status === "inactive" &&
      o.payment_method
    ) {
      // The shop cancelled the direct debit with their bank.
      await db
        .from("vcard_partners")
        .update({ debit_pm: null, debit_label: null, debit_set_at: null })
        .eq("debit_pm", o.payment_method);
    } else {
      // Older payment links (before invoices).
      const paid =
        (event.type === "checkout.session.completed" &&
          o.payment_status === "paid") ||
        event.type === "checkout.session.async_payment_succeeded";
      const id = o.metadata?.vcard_statement;
      if (paid && (id || o.payment_link)) {
        const q = db
          .from("vcard_statements")
          .update({
            paid_at: new Date().toISOString(),
            paid_via: "stripe",
            pay_status: "paid",
          })
          .is("paid_at", null);
        await (id ? q.eq("id", id) : q.eq("stripe_link_id", o.payment_link));
        if (o.payment_link && STRIPE_KEY)
          await stripe(`/payment_links/${o.payment_link}`, {
            active: "false",
          }).catch(() => {});
      }
    }
  } catch (e) {
    console.error("stripe webhook", event.type, errText(e));
    return json({ error: errText(e) }, 500); // Stripe retries
  }
  return json({ received: true });
}

// ---- Email ----------------------------------------------------------------

const money = (n: number) =>
  `$${Number(n).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

function buildEmail(p: Partner, s: Statement) {
  const [y, m] = s.month.split("-").map(Number);
  const month = monthName(y, m);
  const hi = p.contact_name ? p.contact_name.split(" ")[0] : "there";
  const pct = Number(s.percent).toString();
  const sales = `${s.sales_count} sale${s.sales_count === 1 ? "" : "s"}${
    s.refunds_count
      ? `, less ${s.refunds_count} refund${s.refunds_count === 1 ? "" : "s"}`
      : ""
  }`;
  const partnerPage = `${APP_URL}/partner/${p.connect_token}`;
  const debit =
    s.pay_status === "debit" || (s.pay_status === "paid" && !!p.debit_pm);
  const payText = debit
    ? `We'll take it by direct debit from ${p.debit_label ?? "your bank account"} in the next few business days. There's nothing you need to do.`
    : s.pay_url
      ? `You can pay it here in a minute, by card or bank account: ${s.pay_url}`
      : `Just reply to this email and we'll send you our bank details.`;
  const till = TILL_NAME[p.pos] ?? "Lightspeed";
  const source =
    !p.pos || p.pos === "lightspeed"
      ? `These figures come straight from your Lightspeed sales for the We The Free V-Card customer.`
      : `These figures come straight from your ${till} sales that had the We The Free V-Card item on them.`;
  const lines = [
    `Hi ${hi},`,
    `Thank you so much for being a V-Card partner shop.`,
    `In ${month}, We The Free members spent ${money(s.spend_ex_gst)} at ${p.name} (excluding GST, ${sales}). ${pct}% of that is ${money(s.donation)}.`,
    payText,
    ...(!debit && STRIPE_KEY
      ? [
          `Rather we took it automatically each month? You can set up direct debit here: ${partnerPage}`,
        ]
      : []),
    `${source} If anything looks off, reply and we'll sort it out.`,
    `Thank you for backing grassroots animal advocacy.`,
    `We The Free`,
  ];
  const html = `<div style="font-family:system-ui,Arial,sans-serif;color:#071130;max-width:34rem;line-height:1.5">
<p>Hi ${esc(hi)},</p>
<p>Thank you so much for being a V-Card partner shop.</p>
<div style="background:#071130;color:#fff;border-radius:12px;padding:16px 20px;margin:16px 0">
<div style="font-size:13px;opacity:.75">${esc(month)} · ${esc(p.name)}</div>
<div style="font-size:15px;margin-top:6px">Member spend (excluding GST): <b>${money(s.spend_ex_gst)}</b><br><span style="opacity:.75;font-size:13px">${esc(sales)}</span></div>
<div style="font-size:22px;font-weight:800;margin-top:8px;color:#ff47b9">${pct}% = ${money(s.donation)}</div>
</div>
${
  debit
    ? `<p>${esc(payText)}</p>`
    : s.pay_url
      ? `<p><a href="${esc(s.pay_url)}" style="display:inline-block;background:#ff47b9;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">Pay ${money(s.donation)}</a></p><p style="font-size:13px;color:#555">By card or bank account. Takes about a minute.</p>`
      : `<p>Just reply to this email and we'll send you our bank details.</p>`
}${
    !debit && STRIPE_KEY
      ? `<p style="font-size:13px;color:#555">Rather we took it automatically each month? <a href="${esc(partnerPage)}">Set up direct debit</a>.</p>`
      : ""
  }
<p style="font-size:13px;color:#555">${source} If anything looks off, reply and we'll sort it out.</p>
<p>Thank you for backing grassroots animal advocacy.</p>
<p>We The Free</p></div>`;
  return {
    subject: `V-Card donation for ${month}: ${money(s.donation)}`,
    text: lines.join("\n\n"),
    html,
  };
}

async function sendStatement(db: SupabaseClient, p: Partner, s0: Statement) {
  if (!p.contact_email) throw new Error("Add the shop's email first.");
  if (s0.error) throw new Error(`Fix this first: ${s0.error}`);
  if (s0.donation <= 0)
    throw new Error("Nothing to send: no V-Card spend that month.");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  if (!smtpUser || !smtpPass) throw new Error("The email sender isn't set up.");
  const s = await invoiceFor(db, p, s0);
  const nodemailer = (await import("npm:nodemailer@6.9.16")).default;
  const mailer = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") ?? "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: smtpUser, pass: smtpPass },
  });
  const from = Deno.env.get("SMTP_FROM") ?? `We The Free <${smtpUser}>`;
  const cc = Deno.env.get("VCARD_EMAIL_CC") ?? smtpUser;
  await mailer.sendMail({
    from,
    to: p.contact_email,
    cc,
    replyTo: cc,
    ...buildEmail(p, s),
  });
  const { data } = await db
    .from("vcard_statements")
    .update({
      emailed_at: new Date().toISOString(),
      emailed_to: p.contact_email,
    })
    .eq("id", s.id)
    .select("*")
    .single();
  return data as Statement;
}

// ---- Jobs -----------------------------------------------------------------

async function monthly(db: SupabaseClient) {
  const { data: partners } = await db
    .from("vcard_partners")
    .select("*")
    .eq("active", true)
    .not("connected_at", "is", null);
  const results = [];
  for (const p of (partners ?? []) as Partner[]) {
    const due = dueMonth(p.timezone);
    if (!due) continue;
    const month = monthKey(due.year, due.month);
    try {
      const { data: old } = await db
        .from("vcard_statements")
        .select("*")
        .eq("partner_id", p.id)
        .eq("month", month)
        .maybeSingle();
      let s = old as Statement | null;
      // Make it once; retry ones that failed, at most once a day.
      const retry =
        !!s?.error &&
        !s.paid_at &&
        Date.now() - new Date(s.calculated_at).getTime() > 20 * 3600_000;
      if (!s || retry) s = await calculate(db, p, due.year, due.month);
      if (
        (p.auto_send || p.debit_pm) &&
        !s.error &&
        !s.emailed_at &&
        s.donation > 0 &&
        p.contact_email
      )
        s = await sendStatement(db, p, s);
      results.push({
        shop: p.name,
        month,
        donation: s.donation,
        error: s.error,
      });
    } catch (e) {
      results.push({ shop: p.name, month, error: errText(e) });
    }
  }
  return results;
}

// ---- Other tills: connecting ---------------------------------------------

async function connected(
  db: SupabaseClient,
  p: Partner,
  pos: Pos,
  account: string | null,
) {
  await db.from("vcard_lightspeed_tokens").delete().eq("partner_id", p.id);
  const { error } = await db
    .from("vcard_partners")
    .update({
      pos,
      pos_account: account,
      pos_item_id: null,
      ls_domain_prefix: null,
      ls_customer_id: null,
      connected_at: new Date().toISOString(),
      connection_error: null,
    })
    .eq("id", p.id);
  if (error) throw new Error(error.message);
  return await findItem(db, {
    ...p,
    pos,
    pos_account: account,
    pos_item_id: null,
  }).catch(() => null);
}

async function tillCallback(
  db: SupabaseClient,
  pos: Pos,
  token: string,
  q: URLSearchParams,
) {
  const back = `${APP_URL}/partner/${token}`;
  if (q.get("error")) return redirect(`${back}?error=declined&pos=${pos}`);
  const code = q.get("code");
  const { data: p } = await db
    .from("vcard_partners")
    .select("*")
    .eq("connect_token", token)
    .eq("active", true)
    .maybeSingle();
  if (!p || !code)
    return page(
      "Link not found",
      "This connect link isn't active. Ask We The Free for a new one.",
    );
  let shop: string | undefined;
  if (pos === "shopify") {
    shop = shopDomain(q.get("shop") ?? "") ?? undefined;
    if (!shop || !(await shopifyCallbackOk(q)))
      return redirect(`${back}?error=failed&pos=shopify`);
  }
  try {
    const t = await exchangeCode(pos, code, SELF, shop);
    await saveToken(db, p.id, pos, t);
    const account =
      pos === "lightspeed_restaurant"
        ? await checkConnection(pos, t)
        : t.account;
    const item = await connected(db, p as Partner, pos, account);
    return redirect(`${back}?connected=1${item ? "" : "&customer=missing"}`);
  } catch (e) {
    console.error("till connect", pos, errText(e));
    await db
      .from("vcard_partners")
      .update({ connection_error: errText(e) })
      .eq("id", p.id);
    return redirect(`${back}?error=failed&pos=${pos}`);
  }
}

// Loyverse (access token) and Epos Now (API key + secret), from the partner page.
async function connectKey(db: SupabaseClient, body: Record<string, unknown>) {
  const pos = body.pos as Pos;
  const key = String(body.key ?? "").trim();
  const secret = String(body.secret ?? "").trim();
  if (pos !== "loyverse" && pos !== "eposnow")
    return json({ error: "Unknown till." }, 400);
  if (!key || (pos === "eposnow" && !secret))
    return json({ error: "Paste the key first." });
  if (key.length > 500 || secret.length > 500)
    return json({ error: "That doesn't look like a key." });
  const { data: p } = await db
    .from("vcard_partners")
    .select("*")
    .eq("connect_token", String(body.token ?? ""))
    .eq("active", true)
    .maybeSingle();
  if (!p) return json({ error: "This link isn't active." }, 404);
  const t = {
    access_token: key,
    refresh_token: pos === "eposnow" ? secret : null,
    expires_at: null,
  };
  try {
    await checkConnection(pos, t);
  } catch (e) {
    console.error("key connect", pos, errText(e));
    return json({
      error:
        pos === "loyverse"
          ? "Loyverse didn't accept that token. Check you copied all of it."
          : "Epos Now didn't accept that key and secret. Check you copied both.",
    });
  }
  try {
    await saveToken(db, p.id, pos, t);
    const item = await connected(db, p as Partner, pos, null);
    return json({ ok: true, itemFound: !!item });
  } catch (e) {
    return json({ error: errText(e) });
  }
}

async function isStaff(req: Request) {
  const auth = req.headers.get("Authorization");
  if (!auth) return false;
  const user = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data } = await user.rpc("vcard_is_staff");
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const url = new URL(req.url);

  if (req.method === "POST" && url.searchParams.has("stripe"))
    return stripeWebhook(db, req);

  if (req.method === "GET" && url.searchParams.get("debit")) {
    try {
      return await debitSetup(db, url.searchParams.get("debit")!);
    } catch (e) {
      console.error("debit setup", errText(e));
      return page(
        "Direct debit isn't ready",
        "Something went wrong starting the direct debit setup. Please let We The Free know.",
      );
    }
  }

  if (req.method === "GET") {
    const start = url.searchParams.get("start");
    if (start) {
      const { data: p } = await db
        .from("vcard_partners")
        .select("id, connect_token")
        .eq("connect_token", start)
        .eq("active", true)
        .maybeSingle();
      if (!p)
        return page(
          "Link not found",
          "This connect link isn't active. Ask We The Free for a new one.",
        );
      const pos = url.searchParams.get("pos") as Pos | null;
      if (pos && POS_LIST.includes(pos)) {
        if (!OAUTH_POS.includes(pos) || !posReady(pos))
          return redirect(
            `${APP_URL}/partner/${start}?error=not_ready&pos=${pos}`,
          );
        let shop: string | undefined;
        if (pos === "shopify") {
          shop = shopDomain(url.searchParams.get("shop") ?? "") ?? undefined;
          if (!shop)
            return redirect(
              `${APP_URL}/partner/${start}?error=shop&pos=shopify`,
            );
        }
        return redirect(authorizeUrl(pos, start, SELF, shop));
      }
      if (!CLIENT_ID || !CLIENT_SECRET)
        return redirect(`${APP_URL}/partner/${start}?error=not_ready`);
      const q = new URLSearchParams({
        response_type: "code",
        client_id: CLIENT_ID,
        redirect_uri: SELF,
        state: start,
        scope: SCOPES,
      });
      return redirect(`https://secure.retail.lightspeed.app/connect?${q}`);
    }
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const dot = (state ?? "").indexOf(".");
    if (dot > 0 && POS_LIST.includes(state!.slice(0, dot) as Pos))
      return await tillCallback(
        db,
        state!.slice(0, dot) as Pos,
        state!.slice(dot + 1),
        url.searchParams,
      );
    const prefix = url.searchParams.get("domain_prefix");
    if (url.searchParams.get("error"))
      return state
        ? redirect(`${APP_URL}/partner/${state}?error=declined`)
        : page(
            "Not connected",
            "Lightspeed wasn't connected. You can close this tab and try again from your link.",
          );
    if (!code || !state || !prefix || !/^[a-z0-9-]+$/i.test(prefix))
      return page(
        "Something's missing",
        "That link wasn't complete. Try again from your connect link.",
      );
    const { data: p } = await db
      .from("vcard_partners")
      .select("*")
      .eq("connect_token", state)
      .eq("active", true)
      .maybeSingle();
    if (!p)
      return page(
        "Link not found",
        "This connect link isn't active. Ask We The Free for a new one.",
      );
    try {
      const t = await tokenRequest(prefix, {
        grant_type: "authorization_code",
        code,
        redirect_uri: SELF,
      });
      await db.from("vcard_lightspeed_tokens").upsert({
        partner_id: p.id,
        access_token: t.access_token,
        refresh_token: t.refresh_token,
        expires_at: t.expires_at,
        updated_at: new Date().toISOString(),
      });
      await db
        .from("vcard_partners")
        .update({
          pos: "lightspeed",
          ls_domain_prefix: t.domain_prefix,
          ls_customer_id: null,
          connected_at: new Date().toISOString(),
          connection_error: null,
        })
        .eq("id", p.id);
      const found = await findCustomer(db, {
        ...(p as Partner),
        ls_domain_prefix: t.domain_prefix,
      }).catch(() => null);
      return redirect(
        `${APP_URL}/partner/${state}?connected=1${found ? "" : "&customer=missing"}`,
      );
    } catch (e) {
      await db
        .from("vcard_partners")
        .update({ connection_error: errText(e) })
        .eq("id", p.id);
      return redirect(`${APP_URL}/partner/${state}?error=failed`);
    }
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  if (body.action === "monthly") return json({ results: await monthly(db) });
  if (body.action === "connect_key") return await connectKey(db, body);

  if (!(await isStaff(req))) return json({ error: "Not allowed." }, 403);
  try {
    if (body.action === "recalculate" || body.action === "find_customer") {
      const { data: p } = await db
        .from("vcard_partners")
        .select("*")
        .eq("id", body.partnerId)
        .single();
      if (!p?.connected_at)
        return json({ error: "This shop hasn't connected its till yet." });
      if (body.action === "find_customer") {
        if ((p as Partner).pos && (p as Partner).pos !== "lightspeed")
          return json({ found: !!(await findItem(db, p as Partner)) });
        const id = await findCustomer(db, p as Partner);
        return json({ found: !!id });
      }
      let y: number, m: number;
      if (typeof body.month === "string" && /^\d{4}-\d{2}/.test(body.month)) {
        [y, m] = body.month.split("-").map(Number);
      } else {
        // Last month in the shop's timezone (even before 9 am on the 1st).
        const l = localNow((p as Partner).timezone);
        y = l.month === 1 ? l.year - 1 : l.year;
        m = l.month === 1 ? 12 : l.month - 1;
      }
      const s = await calculate(db, p as Partner, y, m);
      return json({ statement: s });
    }
    if (body.action === "settle") {
      const { data: s } = await db
        .from("vcard_statements")
        .select("*")
        .eq("id", body.statementId)
        .single();
      if (s) await settleInvoice(db, s as Statement);
      return json({ ok: true });
    }
    if (body.action === "send") {
      const { data: s } = await db
        .from("vcard_statements")
        .select("*")
        .eq("id", body.statementId)
        .single();
      if (!s) return json({ error: "Statement not found." });
      if (s.paid_at) return json({ error: "That one's already paid." });
      const { data: p } = await db
        .from("vcard_partners")
        .select("*")
        .eq("id", s.partner_id)
        .single();
      const sent = await sendStatement(db, p as Partner, s as Statement);
      return json({ statement: sent });
    }
  } catch (e) {
    return json({ error: errText(e) });
  }
  return json({ error: "Unknown action." }, 400);
});
