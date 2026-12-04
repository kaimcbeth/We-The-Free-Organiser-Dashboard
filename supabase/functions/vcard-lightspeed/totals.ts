// Pure helpers for the V-Card monthly statement (no Deno APIs, so they can
// be tested with plain Node).

// A sale as Lightspeed returns it. The 2.0 search gives total_price (tax
// exclusive) and total_tax; newer API versions put them under totals.
export type LsSale = {
  id?: string;
  state?: string; // parked | pending | voided | closed (newer versions)
  status?: string; // CLOSED, ONACCOUNT_CLOSED, LAYBY_CLOSED, VOIDED, SAVED… (2.0)
  total_price?: number | string;
  total_tax?: number | string;
  totals?: { price?: number | string; tax?: number | string };
};

export type MonthTotals = {
  sales: number;
  refunds: number;
  spendExGst: number;
  gst: number;
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
};
const cents = (n: number) => Math.round(n * 100) / 100;

// Only finished sales count: voided, parked (saved), on-account and lay-by
// sales that aren't closed yet are left out. Refunds (negative totals) come off.
export function isCounted(s: LsSale) {
  if (s.state) return s.state.toLowerCase() === "closed";
  if (s.status) return /CLOSED$/i.test(s.status);
  return true;
}

export function addUp(sales: LsSale[]): MonthTotals {
  let n = 0;
  let refunds = 0;
  let price = 0;
  let tax = 0;
  const seen = new Set<string>();
  for (const s of sales) {
    if (s.id) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
    }
    if (!isCounted(s)) continue;
    const p = num(s.totals?.price ?? s.total_price);
    const t = num(s.totals?.tax ?? s.total_tax);
    if (p < 0) refunds++;
    else n++;
    price += p;
    tax += t;
  }
  return { sales: n, refunds, spendExGst: cents(price), gst: cents(tax) };
}

export const donationOf = (spendExGst: number, percent: number) =>
  Math.max(0, cents((spendExGst * percent) / 100));

// The UTC instant of local midnight on the 1st of a month in a timezone.
function offsetMs(at: number, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(at / 1000) * 1000;
}

export function monthStartUtc(year: number, month: number, tz: string) {
  // month is 1–12; month 13 rolls into next year
  const guess = Date.UTC(year, month - 1, 1);
  let at = guess - offsetMs(guess, tz);
  at = guess - offsetMs(at, tz); // again, in case DST changed in between
  return new Date(at);
}

export function localNow(tz: string, now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
  }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") };
}

// The month a statement is due for right now, or null before 9 am on the 1st.
export function dueMonth(tz: string, now = Date.now()) {
  const l = localNow(tz, now);
  if (l.day === 1 && l.hour < 9) return null;
  return l.month === 1
    ? { year: l.year - 1, month: 12 }
    : { year: l.year, month: l.month - 1 };
}

// "2026-11-01" ↔ {year, month}
export const monthKey = (y: number, m: number) =>
  `${y}-${String(m).padStart(2, "0")}-01`;

export const monthName = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-AU", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Lightspeed's date filters want "2016-08-08T12:00:00Z".
export const lsTime = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
