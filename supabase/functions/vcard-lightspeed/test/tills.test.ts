// Dry run of every till's monthly V-Card maths with made-up API answers (Kai, 11 Dec 2026).
// Run: node --experimental-strip-types supabase/functions/vcard-lightspeed/test/tills.test.ts
(globalThis as any).Deno = {
  env: { get: (k: string) => (({ SQUARE_ENV: "" }) as any)[k] },
};
const { monthTotals } = await import("../pos.ts");
const { addUp, donationOf, monthStartUtc } = await import("../totals.ts");

const db: any = {
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: { access_token: "tok", refresh_token: "sec", expires_at: null },
        }),
      }),
    }),
    update: () => ({ eq: async () => ({}) }),
  }),
};
let routes: [RegExp, (url: string, init: any) => any][] = [];
const calls: string[] = [];
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  calls.push(`${init.method ?? "GET"} ${url}`);
  for (const [re, fn] of routes)
    if (re.test(url)) {
      const body = fn(url, init);
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: body?.__h ?? {},
      });
    }
  return new Response("{}", { status: 404 });
};
const tz = "Australia/Sydney";
const from = monthStartUtc(2026, 11, tz),
  to = monthStartUtc(2026, 12, tz);
const base = (pos: string, extra = {}) => ({
  id: "p1",
  pos,
  customer_code: "WTF-VCARD",
  timezone: tz,
  pos_account: "shop1",
  pos_item_id: null,
  ...extra,
});
const results: Record<string, string> = {};
async function check(
  name: string,
  p: any,
  want: { sales: number; refunds: number; spendExGst: number; gst: number },
) {
  try {
    const got = await monthTotals(db, p, from, to);
    const ok = JSON.stringify(got) === JSON.stringify(want);
    results[name] = ok
      ? `PASS  ex GST $${got.spendExGst} → donation $${donationOf(got.spendExGst, 10)}`
      : `FAIL  got ${JSON.stringify(got)} want ${JSON.stringify(want)}`;
  } catch (e) {
    results[name] = `ERROR ${(e as Error).message}`;
  }
}
const $ = (d: number) => ({ amount: Math.round(d * 100), currency: "AUD" });

// ---- Square: V-Card sale $22 incl $2 GST + $3 tip; normal sale $50; refund of the coffee from the V-Card sale ($11 incl $1 GST) with only the coffee line; refund on a normal sale
routes = [
  [/\/locations$/, () => ({ locations: [{ id: "L1", status: "ACTIVE" }] })],
  [
    /orders\/search/,
    () => ({
      orders: [
        {
          id: "O1",
          state: "COMPLETED",
          line_items: [
            { name: "Latte", catalog_object_id: "C1" },
            { name: "We The Free V-Card", catalog_object_id: "V1" },
          ],
          total_money: $(25),
          total_tax_money: $(2),
          total_tip_money: $(3),
        },
        {
          id: "O2",
          line_items: [{ name: "Cake", catalog_object_id: "C2" }],
          total_money: $(50),
          total_tax_money: $(4.55),
        },
        {
          id: "R1",
          returns: [
            {
              source_order_id: "O1",
              return_line_items: [{ name: "Latte", catalog_object_id: "C1" }],
            },
          ],
          return_amounts: { total_money: $(11), tax_money: $(1) },
        },
        {
          id: "R2",
          returns: [
            { source_order_id: "O2", return_line_items: [{ name: "Cake" }] },
          ],
          return_amounts: { total_money: $(50), tax_money: $(4.55) },
        },
        {
          id: "R3",
          returns: [
            { source_order_id: "OLD", return_line_items: [{ name: "Muffin" }] },
          ],
          return_amounts: { total_money: $(5.5), tax_money: $(0.5) },
        },
      ],
    }),
  ],
  [
    /batch-retrieve/,
    (_u, i) => {
      const id = JSON.parse(i.body).order_ids[0];
      return {
        orders: [
          {
            id,
            line_items:
              id === "OLD"
                ? [
                    { name: "Muffin" },
                    { sku: "WTF-VCARD", name: "Member card" },
                  ]
                : [{ name: "Cake" }],
          },
        ],
      };
    },
  ],
];
await check("Square", base("square"), {
  sales: 1,
  refunds: 2,
  spendExGst: 20 - 10 - 5,
  gst: 2 - 1 - 0.5,
});

// ---- Shopify
routes = [
  [
    /graphql/,
    (_u, i) => {
      const q = JSON.parse(i.body).query as string;
      if (/first: 100/.test(q) && /first: 50/.test(q))
        throw new Error("query too costly");
      return {
        data: {
          orders: {
            pageInfo: { hasNextPage: false },
            nodes: [
              {
                cancelledAt: null,
                test: false,
                currentTotalPriceSet: { shopMoney: { amount: "33.00" } },
                currentTotalTaxSet: { shopMoney: { amount: "3.00" } },
                totalTipReceivedSet: { shopMoney: { amount: "0" } },
                totalRefundedSet: { shopMoney: { amount: "0" } },
                lineItems: {
                  nodes: [
                    { sku: "", name: "Bowl" },
                    { sku: "WTF-VCARD", name: "We The Free V-Card" },
                  ],
                },
              },
              {
                cancelledAt: "2026-11-03",
                test: false,
                currentTotalPriceSet: { shopMoney: { amount: "99" } },
                currentTotalTaxSet: { shopMoney: { amount: "9" } },
                lineItems: { nodes: [{ sku: "WTF-VCARD" }] },
              },
              {
                cancelledAt: null,
                test: false,
                currentTotalPriceSet: { shopMoney: { amount: "40" } },
                currentTotalTaxSet: { shopMoney: { amount: "3.64" } },
                lineItems: { nodes: [{ sku: "X", name: "Burger" }] },
              },
            ],
          },
        },
      };
    },
  ],
];
await check("Shopify", base("shopify", { pos_account: "x.myshopify.com" }), {
  sales: 1,
  refunds: 0,
  spendExGst: 30,
  gst: 3,
});

// ---- Loyverse: sale with V-Card $22 (GST 2), normal $10, refund of coffee only from the V-Card receipt ($11 / 1)
routes = [
  [
    /receipts\/1-1001$/,
    () => ({
      receipt_number: "1-1001",
      line_items: [
        { item_name: "Latte" },
        { item_name: "We The Free V-Card", sku: "WTF-VCARD" },
      ],
    }),
  ],
  [
    /receipts\?/,
    () => ({
      receipts: [
        {
          receipt_number: "1-1001",
          receipt_type: "SALE",
          total_money: 22,
          total_tax: 2,
          tip: 0,
          line_items: [
            { item_name: "Latte" },
            { item_name: "We The Free V-Card", sku: "WTF-VCARD" },
          ],
        },
        {
          receipt_number: "1-1002",
          receipt_type: "SALE",
          total_money: 10,
          total_tax: 0.91,
          line_items: [{ item_name: "Tea" }],
        },
        {
          receipt_number: "1-1003",
          receipt_type: "REFUND",
          refund_for: "1-1001",
          total_money: 11,
          total_tax: 1,
          line_items: [{ item_name: "Latte" }],
        },
        {
          receipt_number: "1-1004",
          receipt_type: "SALE",
          cancelled_at: "x",
          total_money: 50,
          total_tax: 5,
          line_items: [{ sku: "WTF-VCARD" }],
        },
      ],
    }),
  ],
];
await check("Loyverse", base("loyverse"), {
  sales: 1,
  refunds: 1,
  spendExGst: 10,
  gst: 1,
});

// ---- Epos Now (item found by id 77): V-Card sale $22, normal sale, refund of
// only the coffee from the V-Card sale (positive tax figure), refund of an older
// V-Card sale (fetched), refund of a normal sale
routes = [
  [
    /GetByDate/,
    () => [
      {
        Id: 100,
        TotalAmount: 22,
        TransactionItems: [
          { ProductId: 5, TaxAmount: 1 },
          { ProductId: 77, TaxAmount: 0 },
        ],
      },
      { Id: 200, TotalAmount: 44, TransactionItems: [{ ProductId: 5 }] },
      {
        Id: 300,
        TotalAmount: -11,
        TotalTax: 1,
        OriginalTransactionId: 100,
        TransactionItems: [{ ProductId: 5 }],
      },
      {
        Id: 301,
        TotalAmount: -5.5,
        OriginalTransactionId: "OLD",
        TransactionItems: [{ ProductId: 5 }],
      },
      {
        Id: 302,
        TotalAmount: -44,
        OriginalTransactionId: 200,
        TransactionItems: [{ ProductId: 5 }],
      },
    ],
  ],
  [
    /Transaction\/OLD/,
    () => ({ TransactionItems: [{ ProductId: 5 }, { ProductId: 77 }] }),
  ],
  [/Transaction\/200/, () => ({ TransactionItems: [{ ProductId: 5 }] })],
];
await check("Epos Now", base("eposnow", { pos_item_id: "77" }), {
  sales: 1,
  refunds: 2,
  spendExGst: 6,
  gst: -0.5,
});

// ---- Lightspeed Restaurant: V-Card sale, normal sale, coffee-only refund of
// the V-Card order, refund of an older V-Card order (fetched), cancelled
routes = [
  [
    /orders\.json/,
    () => [
      {
        id: 1,
        created_at: "2026-11-10T02:00:00Z",
        status: "COMPLETE",
        total: 22,
        total_tax: 2,
        lines: [{ product: { id: 9, name: "We The Free V-Card" } }],
      },
      {
        id: 2,
        created_at: "2026-11-10T03:00:00Z",
        status: "COMPLETE",
        total: 30,
        total_tax: 2.73,
        lines: [{ product: { id: 3, name: "Pie" } }],
      },
      {
        id: 3,
        created_at: "2026-11-11T03:00:00Z",
        status: "COMPLETE",
        total: -11,
        total_tax: -1,
        original_order_id: 1,
        lines: [{ product: { id: 4, name: "Coffee" } }],
      },
      {
        id: 4,
        created_at: "2026-11-12T03:00:00Z",
        status: "COMPLETE",
        total: -5.5,
        total_tax: -0.5,
        original_order_id: 99,
        lines: [{ product: { id: 4, name: "Coffee" } }],
      },
      {
        id: 5,
        created_at: "2026-11-12T04:00:00Z",
        status: "CANCELLED",
        total: 50,
        total_tax: 5,
        lines: [{ product: { id: 9, name: "We The Free V-Card" } }],
      },
    ],
  ],
  [
    /orders\/99\.json/,
    () => ({ lines: [{ product: { id: 9, name: "We The Free V-Card" } }] }),
  ],
];
await check("Lightspeed Restaurant", base("lightspeed_restaurant"), {
  sales: 1,
  refunds: 2,
  spendExGst: 5,
  gst: 0.5,
});

// ---- Lightspeed Retail (customer search): sale $20+2, refund -10/-1, voided, parked
const ls = addUp([
  { id: "a", status: "CLOSED", total_price: 20, total_tax: 2 },
  { id: "b", status: "CLOSED", total_price: -10, total_tax: -1 },
  { id: "c", status: "VOIDED", total_price: 99, total_tax: 9 },
  { id: "d", status: "SAVED", total_price: 5, total_tax: 0.5 },
  { id: "a", status: "CLOSED", total_price: 20, total_tax: 2 },
]);
results["Lightspeed Retail"] =
  JSON.stringify(ls) ===
  JSON.stringify({ sales: 1, refunds: 1, spendExGst: 10, gst: 1 })
    ? `PASS  ex GST $${ls.spendExGst} → donation $${donationOf(ls.spendExGst, 10)}`
    : `FAIL ${JSON.stringify(ls)}`;
// month edges in Sydney
results["Month edges"] = `${from.toISOString()} → ${to.toISOString()}`;
console.table(results);
