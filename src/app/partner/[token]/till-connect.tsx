"use client";

import { useState } from "react";
import { TILLS, tillName, type Till } from "@/lib/tills";

// Which till the partner shop uses, and how to connect it (Kai, 7 Dec 2026:
// Square, then "Build them all"). Lightspeed Retail finds the V-Card customer;
// every other till uses a $0 "We The Free V-Card" item with the code as its
// barcode / SKU.
const pink =
  "mt-6 inline-block rounded-full bg-pink px-6 py-3 font-semibold text-white disabled:opacity-50";
const input =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm";

export function TillConnect({
  token,
  fnUrl,
  code,
  pct,
  start,
}: {
  token: string;
  fnUrl: string;
  code: string;
  pct: string;
  start: string | null;
}) {
  const [till, setTill] = useState<Till>(
    (TILLS.find((t) => t.key === start)?.key ?? "lightspeed") as Till,
  );
  const [shop, setShop] = useState("");
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const connect = (pos?: string) =>
    `${fnUrl}?start=${encodeURIComponent(token)}${pos ? `&pos=${pos}` : ""}`;

  async function sendKey() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(fnUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect_key",
          token,
          pos: till,
          key,
          secret,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (body.ok) {
        window.location.href = `/partner/${token}?connected=1${body.itemFound ? "" : "&customer=missing"}`;
        return;
      }
      setErr(body.error ?? "Couldn't connect just now. Please try again.");
    } catch {
      setErr("Couldn't connect just now. Please try again.");
    }
    setBusy(false);
  }

  const name = tillName(till);
  const itemStep = (
    <li>
      <b>1. Add the V-Card item.</b> In {name}, create an item called &ldquo;We
      The Free V-Card&rdquo; priced at <b>$0</b>, with <b>{code}</b> as its
      barcode and SKU. At the till, scan the member&apos;s card (or tap the
      item) so it&apos;s on the sale with everything else they buy.
    </li>
  );
  const lastStep = (n: number) => (
    <li>
      <b>{n}. That&apos;s it.</b> On the 1st of each month you get one email:
      what members spent last month (excluding GST) and the {pct}% donation,
      with a link to pay.
    </li>
  );
  const readOnly = (
    <>
      We only ask to <b>read</b> sales and items. We can&apos;t change anything,
      see card details or take money.
    </>
  );

  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-navy">Which till do you use?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {TILLS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTill(t.key);
              setErr(null);
            }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
              till === t.key
                ? "bg-navy text-white"
                : "border border-stone-300 bg-white text-navy"
            }`}
          >
            {t.name}
          </button>
        ))}
      </div>

      {till === "lightspeed" && (
        <>
          <ol className="mt-5 space-y-3 text-sm text-stone-700">
            <li>
              <b>1. Add the V-Card customer.</b> In Lightspeed, create a
              customer called &ldquo;We The Free V-Card&rdquo; with the customer
              code <b>{code}</b>. At the till, tap Add customer, then scan the
              member&apos;s card.
            </li>
            <li>
              <b>2. Connect your store.</b> Click the button and approve on
              Lightspeed&apos;s screen. We only ask to <b>read</b> sales and
              customers. We can&apos;t change anything, see card details or take
              money.
            </li>
            {lastStep(3)}
          </ol>
          <a href={connect()} className={pink}>
            Connect Lightspeed
          </a>
        </>
      )}

      {(till === "square" || till === "lightspeed_restaurant") && (
        <>
          <ol className="mt-5 space-y-3 text-sm text-stone-700">
            {itemStep}
            <li>
              <b>2. Connect your account.</b> Click the button and approve on{" "}
              {name}&apos;s screen. {readOnly}
            </li>
            {lastStep(3)}
          </ol>
          <a href={connect(till)} className={pink}>
            Connect {name}
          </a>
        </>
      )}

      {till === "shopify" && (
        <>
          <ol className="mt-5 space-y-3 text-sm text-stone-700">
            <li>
              <b>1. Add the V-Card product.</b> In Shopify, add a product called
              &ldquo;We The Free V-Card&rdquo; priced at <b>$0</b>, with{" "}
              <b>{code}</b> as its SKU and barcode, and make it available on
              Point of Sale. At the till, scan the member&apos;s card so
              it&apos;s on the sale with everything else they buy.
            </li>
            <li>
              <b>2. Connect your store.</b> Type your store&apos;s address,
              click the button and approve on Shopify&apos;s screen. {readOnly}
            </li>
            {lastStep(3)}
          </ol>
          <form action={fnUrl} method="get" className="mt-5 max-w-sm">
            <input type="hidden" name="start" value={token} />
            <input type="hidden" name="pos" value="shopify" />
            <label className="text-sm font-medium text-navy">
              Your Shopify store address
              <input
                name="shop"
                value={shop}
                onChange={(e) => setShop(e.target.value)}
                placeholder="yourshop.myshopify.com"
                className={input}
                required
              />
            </label>
            <button className={pink}>Connect Shopify</button>
          </form>
        </>
      )}

      {(till === "loyverse" || till === "eposnow") && (
        <>
          <ol className="mt-5 space-y-3 text-sm text-stone-700">
            {itemStep}
            {till === "loyverse" ? (
              <li>
                <b>2. Make an access token.</b> In the Loyverse Back Office, go
                to <b>Integrations → Access tokens</b>, click{" "}
                <b>Add access token</b>, name it &ldquo;We The Free&rdquo; and
                save. Copy the token and paste it below.
              </li>
            ) : (
              <li>
                <b>2. Make an API key.</b> In the Epos Now Back Office, go to{" "}
                <b>Setup → Integrations → REST API</b> (API management), add a
                device called &ldquo;We The Free&rdquo;, then copy its{" "}
                <b>key</b> and <b>secret</b> into the boxes below.
              </li>
            )}
            <li>
              <b>3. Connect.</b> We only use it to <b>read</b> your sales. You
              can delete the {till === "loyverse" ? "token" : "key"} any time to
              disconnect us.
            </li>
            {lastStep(4)}
          </ol>
          <div className="mt-5 max-w-sm space-y-3">
            <label className="block text-sm font-medium text-navy">
              {till === "loyverse" ? "Access token" : "API key"}
              <input
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className={input}
                autoComplete="off"
              />
            </label>
            {till === "eposnow" && (
              <label className="block text-sm font-medium text-navy">
                API secret
                <input
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  className={input}
                  autoComplete="off"
                />
              </label>
            )}
            {err && (
              <p className="rounded-xl bg-pink/10 px-3 py-2 text-sm text-navy">
                {err}
              </p>
            )}
            <button
              type="button"
              disabled={busy || !key || (till === "eposnow" && !secret)}
              onClick={sendKey}
              className={pink}
            >
              {busy ? "Connecting…" : `Connect ${name}`}
            </button>
          </div>
        </>
      )}

      {till === "other" && (
        <p className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
          We can&apos;t connect to that till yet (that includes Abacus). Let us
          know which one you use and we&apos;ll work out the monthly figure with
          you by hand until we can.
        </p>
      )}

      {till !== "other" && (
        <p className="mt-3 text-xs text-stone-500">
          You can disconnect any time, or just ask us to.
        </p>
      )}
    </div>
  );
}
