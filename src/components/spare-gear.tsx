"use client";

// Spare gear between communities (Kai, 3 Dec 2026: "a team can list if they
// are not using it … for another team to be able to buy it with their $450
// grant (just pay for postage)"). Plan: Project doc claude/spare_gear_plan.md;
// database 0270; prices from the postage-quote Edge Function (Australia Post).
//
//   OfferSpare        "Not using this" on an inventory row → offer sheet
//   SpareChips        the "Spare from Sydney · ~$10 postage" choices in Build Your Kit
//   ShipAddressSheet  where to send it, asked at lock-in
//   SpareClaimsStatus what's coming, under a locked-in kit (+ swap after 14 days)
//   SpareTaskButton   the posting / arrived action cards
//   SpareRefunds      postage to pay back, on Grant payments

import { useEffect, useState } from "react";
import { Sheet } from "@/components/sheet";
import { createClient } from "@/lib/supabase/client";
import {
  communityPostcode,
  conditionLabel,
  money,
  parcelFor,
  SIZES,
  sizeOf,
  SPARE_CONDITIONS,
  type MyClaim,
  type MyListing,
  type Parcel,
  type Quote,
  type SpareCondition,
  type SpareListing,
} from "@/lib/spare-gear";

const input =
  "mt-1 block w-full rounded-lg bg-white px-2.5 py-1.5 text-sm text-navy ring-1 ring-stone-300 placeholder:text-stone-400";
const pinkButton =
  "rounded-full bg-pink px-4 py-2 text-sm font-semibold text-navy hover:bg-pink/90 disabled:cursor-not-allowed disabled:opacity-50";
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
const plural = (n: number, name: string) => `${n} ${name.toLowerCase()}`;

// ---------------------------------------------------------------- offering

export function OfferSpare({
  teamId,
  itemKey,
  invKey,
  version,
  name,
  have,
  listings,
  onChanged,
}: {
  teamId: string;
  itemKey: string;
  invKey: string;
  version: string | null;
  name: string;
  have: number; // how many the community has
  listings: MyListing[]; // already on offer (one per size)
  onChanged: () => void;
}) {
  // undefined = closed, null = a new offer, else the listing being changed
  const [open, setOpen] = useState<MyListing | null | undefined>(undefined);
  const sized = !!SIZES[itemKey];
  const offered = listings.reduce((n, l) => n + l.quantity, 0);
  return (
    <>
      {listings.map((l) => {
        const held = l.claims.filter((c) => c.status === "held");
        return (
          <span key={l.id} className="text-sm">
            <span className="rounded-full bg-cyan/25 px-2 py-0.5 text-xs font-semibold text-navy">
              Spare: {l.available} on offer
              {sizeOf(l.name) ? ` (${sizeOf(l.name)})` : ""}
            </span>
            {held.map((c) => (
              <span key={c.id} className="ml-2 text-xs text-stone-600">
                {c.quantity} picked by {c.to}, post by{" "}
                {day(
                  new Date(Date.parse(c.claimed_at) + 7 * 864e5).toISOString(),
                )}
              </span>
            ))}{" "}
            <button
              type="button"
              onClick={() => setOpen(l)}
              className="ml-1 text-xs font-medium text-stone-500 hover:text-navy hover:underline"
            >
              Change
            </button>
          </span>
        );
      })}
      {(!listings.length || (sized && offered < have)) && (
        <button
          type="button"
          onClick={() => setOpen(null)}
          className="text-xs font-medium text-stone-500 hover:text-navy hover:underline"
          title="Offer it to another community: they pay only the postage from their grant"
        >
          {listings.length ? "+ Another size" : "Not using this"}
        </button>
      )}
      {open !== undefined && (
        <OfferSheet
          teamId={teamId}
          itemKey={itemKey}
          invKey={invKey}
          version={version}
          name={name}
          have={have - (offered - (open?.quantity ?? 0))}
          listing={open}
          taken={listings
            .filter((l) => l.id !== open?.id)
            .map((l) => sizeOf(l.name))
            .filter((x): x is string => !!x)}
          onClose={() => setOpen(undefined)}
          onSaved={() => {
            setOpen(undefined);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function OfferSheet({
  teamId,
  itemKey,
  invKey,
  version,
  name,
  have,
  listing,
  taken,
  onClose,
  onSaved,
}: {
  teamId: string;
  itemKey: string;
  invKey: string;
  version: string | null;
  name: string;
  have: number; // how many can go in this offer
  listing: MyListing | null;
  taken: string[]; // sizes already offered separately
  onClose: () => void;
  onSaved: () => void;
}) {
  const sizes = SIZES[itemKey] ?? null;
  const [size, setSize] = useState<string | null>(() => {
    if (!sizes) return null;
    const own = listing ? sizeOf(listing.name) : null;
    if (own) return own;
    // A1 for the bought signs, A2 for DIY ones, else the first free size.
    const want = invKey.endsWith(":diy") ? "A2" : "A1";
    const free = sizes.filter((x) => !taken.includes(x.label));
    return (free.find((x) => x.label === want) ?? free[0] ?? sizes[0]).label;
  });
  const start =
    sizes?.find((x) => x.label === size)?.parcel ?? parcelFor(invKey, itemKey);
  const [qty, setQty] = useState(listing?.quantity ?? have);
  const [condition, setCondition] = useState<SpareCondition>(
    listing?.condition ?? "good",
  );
  const [note, setNote] = useState(listing?.note ?? "");
  const [postcode, setPostcode] = useState(listing?.from_postcode ?? "");
  const [dims, setDims] = useState<Parcel>(
    listing
      ? {
          l: Number(listing.length_cm),
          w: Number(listing.width_cm),
          h: Number(listing.height_cm),
          kg: Number(listing.weight_kg),
        }
      : start,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const held =
    listing?.claims
      .filter((c) => c.status === "held")
      .reduce((n, c) => n + c.quantity, 0) ?? 0;

  useEffect(() => {
    if (listing) return;
    let live = true;
    communityPostcode(teamId).then((pc) => {
      if (live && pc) setPostcode((p) => p || pc);
    });
    return () => {
      live = false;
    };
  }, [teamId, listing]);

  // Australia Post's limits for one parcel with all of them in it.
  const longest = Math.max(dims.l, dims.w, dims.h * qty);
  const tooBig =
    longest > 105
      ? `Too long for Australia Post (longest side ${Math.round(longest)} cm, the limit is 105 cm).`
      : dims.kg * qty > 22
        ? `Too heavy for one parcel (${Math.round(dims.kg * qty * 10) / 10} kg, the limit is 22 kg). Offer fewer.`
        : null;

  async function save() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("offer_spare_gear", {
      p_team: teamId,
      p_inv_key: invKey,
      p_item_key: itemKey,
      p_version: version ?? "",
      p_name: size ? `${name} (${size})` : name,
      p_quantity: qty,
      p_condition: condition,
      p_note: note,
      p_postcode: postcode,
      p_length: dims.l,
      p_width: dims.w,
      p_height: dims.h,
      p_weight: dims.kg,
    });
    setBusy(false);
    if (error) return setError(error.message);
    onSaved();
  }
  async function stop() {
    if (!listing) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("withdraw_spare_gear", {
      p_listing: listing.id,
    });
    setBusy(false);
    if (error) return setError(error.message);
    onSaved();
  }

  const num = (k: keyof Parcel, label: string, step = 1) => (
    <label className="text-xs text-stone-500">
      {label}
      <input
        type="number"
        min={0}
        step={step}
        value={dims[k]}
        onChange={(e) => setDims({ ...dims, [k]: Number(e.target.value) })}
        className={input}
      />
    </label>
  );

  return (
    <Sheet
      title={`Offer ${name.toLowerCase()}${size ? ` (${size})` : ""} as spare`}
      onClose={onClose}
    >
      <p className="text-sm text-stone-600">
        Other communities in Australia see it in Build Your Kit. They pay only
        the postage, from their equipment grant. When one picks it you get an
        action to post it, and We The Free pays the postage back.
      </p>
      <div className="mt-4 space-y-4">
        {sizes && (
          <div>
            <p className="text-sm font-medium text-navy">Size</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {sizes.map((x) => (
                <button
                  key={x.label}
                  type="button"
                  disabled={!!listing || taken.includes(x.label)}
                  title={
                    taken.includes(x.label)
                      ? "Already on offer: change that one"
                      : undefined
                  }
                  onClick={() => {
                    setSize(x.label);
                    setDims(x.parcel);
                  }}
                  className={`rounded-full px-3 py-1 text-sm font-medium ring-1 disabled:cursor-not-allowed disabled:opacity-50 ${size === x.label ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
                >
                  {x.label}
                </button>
              ))}
            </div>
            {listing && (
              <p className="mt-1 text-xs text-stone-500">
                To offer another size, close this and use + Another size.
              </p>
            )}
          </div>
        )}
        <label className="block text-sm font-medium text-navy">
          How many to offer
          <span className="ml-1 font-normal text-stone-500">
            ({sizes ? "up to" : "you have"} {have})
          </span>
          <input
            type="number"
            min={Math.max(1, held)}
            max={have}
            value={qty}
            onChange={(e) =>
              setQty(
                Math.max(1, Math.min(have, Math.round(Number(e.target.value)))),
              )
            }
            className={`${input} max-w-28`}
          />
        </label>
        <div>
          <p className="text-sm font-medium text-navy">Condition</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SPARE_CONDITIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCondition(c.id)}
                className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${condition === c.id ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <label className="block text-sm font-medium text-navy">
          Note <span className="font-normal text-stone-500">(optional)</span>
          <input
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. One has a small scratch on the back"
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-navy">
          Postcode you&apos;ll post it from
          <input
            value={postcode}
            inputMode="numeric"
            maxLength={4}
            onChange={(e) => setPostcode(e.target.value.replace(/\D/g, ""))}
            className={`${input} max-w-28`}
          />
        </label>
        <div>
          <p className="text-sm font-medium text-navy">
            Parcel for one{" "}
            <span className="font-normal text-stone-500">
              (a standard size; change it if yours is different)
            </span>
          </p>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {num("l", "Length cm")}
            {num("w", "Width cm")}
            {num("h", "Height cm", 0.5)}
            {num("kg", "Weight kg", 0.05)}
          </div>
          {qty > 1 && (
            <p className="mt-1 text-xs text-stone-500">
              All {qty} stacked in one parcel:{" "}
              <b className="font-semibold text-navy">
                {Math.round(Math.max(dims.l, dims.w))} ×{" "}
                {Math.round(Math.min(dims.l, dims.w))} ×{" "}
                {Math.round(dims.h * qty * 10) / 10} cm,{" "}
                {Math.round(dims.kg * qty * 100) / 100} kg
              </b>
              . Another community can take fewer; the postage is worked out for
              the number they pick.
            </p>
          )}
          {tooBig && (
            <p className="mt-1 text-xs font-medium text-red-700">{tooBig}</p>
          )}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || !/^\d{4}$/.test(postcode) || !!tooBig}
          onClick={save}
          className={pinkButton}
        >
          {listing ? "Save" : "Offer it"}
        </button>
        {listing && (
          <button
            type="button"
            disabled={busy || held > 0}
            title={
              held > 0 ? "Another community is waiting on this" : undefined
            }
            onClick={stop}
            className="text-sm font-medium text-stone-500 hover:text-navy hover:underline disabled:opacity-50"
          >
            Stop offering it
          </button>
        )}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------- Build Your Kit side

export const quoteKey = (listing: string, qty: number, to: string) =>
  `${listing}:${qty}:${to}`;

export function SpareChips({
  listings,
  qtyFor,
  to,
  quotes,
  chosen,
  locked,
  onChoose,
}: {
  listings: SpareListing[];
  qtyFor: (l: SpareListing) => number;
  to: string | null;
  quotes: Record<string, Quote>;
  chosen: string | null;
  locked: boolean;
  onChoose: (l: SpareListing | null) => void;
}) {
  if (!listings.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {listings.map((l) => {
        if (locked && chosen !== l.id) return null;
        const q = to ? quotes[quoteKey(l.id, qtyFor(l), to)] : undefined;
        const on = chosen === l.id;
        const price =
          q?.cost != null
            ? `~${money(q.cost)} postage`
            : q?.error
              ? "can't be posted"
              : to
                ? "postage…"
                : "add your postcode for postage";
        return (
          <button
            key={l.id}
            type="button"
            disabled={locked || (!!q?.error && !on)}
            aria-pressed={on}
            title={
              q?.error ??
              [l.version, conditionLabel(l.condition), l.note]
                .filter(Boolean)
                .join(" · ")
            }
            onClick={() => onChoose(on ? null : l)}
            className={`rounded-xl px-2.5 py-1 text-left text-xs leading-snug ring-1 disabled:cursor-default ${
              on
                ? "bg-cyan/30 text-navy ring-cyan"
                : "bg-white text-stone-700 ring-cyan/60 hover:bg-cyan/10 disabled:opacity-60"
            }`}
          >
            <span className="font-semibold text-navy">
              {on ? "✓ " : ""}Spare from {l.from}
            </span>{" "}
            · {sizeOf(l.name) ? `${sizeOf(l.name)} · ` : ""}
            {l.version ? `${l.version} · ` : ""}
            {conditionLabel(l.condition)} · {l.available} available ·{" "}
            <span className="font-semibold">{price}</span>
          </button>
        );
      })}
    </div>
  );
}

export type Ship = {
  name: string;
  address: string;
  suburb: string;
  state: string;
  postcode: string;
};
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

export function ShipAddressSheet({
  items,
  start,
  onDone,
  onClose,
}: {
  items: string[]; // "2 headphone splitters from Sydney"
  start: Ship | null;
  onDone: (s: Ship) => void;
  onClose: () => void;
}) {
  const [s, setS] = useState<Ship>(
    start ?? { name: "", address: "", suburb: "", state: "", postcode: "" },
  );
  const ok =
    s.name.trim() &&
    s.address.trim() &&
    s.suburb.trim() &&
    /^\d{4}$/.test(s.postcode);
  const field = (k: keyof Ship, label: string, extra = "") => (
    <label className={`block text-sm font-medium text-navy ${extra}`}>
      {label}
      <input
        value={s[k]}
        onChange={(e) =>
          setS({
            ...s,
            [k]:
              k === "postcode"
                ? e.target.value.replace(/\D/g, "").slice(0, 4)
                : e.target.value,
          })
        }
        inputMode={k === "postcode" ? "numeric" : undefined}
        autoComplete={
          {
            name: "name",
            address: "street-address",
            suburb: "address-level2",
            state: "address-level1",
            postcode: "postal-code",
          }[k]
        }
        className={input}
      />
    </label>
  );
  return (
    <Sheet title="Where should the spare gear go?" onClose={onClose}>
      <p className="text-sm text-stone-600">
        Your kit has spare gear from other communities: {items.join(", ")}.
        They&apos;ll post it here.
      </p>
      <div className="mt-4 space-y-3">
        {field("name", "Send it to (name)")}
        {field("address", "Street address")}
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          {field("suburb", "Suburb")}
          <label className="block text-sm font-medium text-navy">
            State
            <select
              value={s.state}
              onChange={(e) => setS({ ...s, state: e.target.value })}
              className={input}
            >
              <option value="">—</option>
              {STATES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {field("postcode", "Postcode", "w-24")}
        </div>
      </div>
      <p className="mt-3 text-xs text-stone-500">
        Only the organisers posting it see this address, and it&apos;s deleted
        once the parcel arrives.
      </p>
      <button
        type="button"
        disabled={!ok}
        onClick={() =>
          onDone({
            ...s,
            name: s.name.trim(),
            address: s.address.trim(),
            suburb: s.suburb.trim(),
          })
        }
        className={`mt-4 ${pinkButton}`}
      >
        Next: the grant agreement
      </button>
    </Sheet>
  );
}

export function SpareClaimsStatus({
  claims,
  onSwap,
}: {
  claims: MyClaim[];
  onSwap: (c: MyClaim) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!claims.length) return null;
  return (
    <div className="mt-2.5 border-t border-white/15 pt-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan">
        Spare gear coming to you
      </p>
      <ul className="mt-1 space-y-1 text-sm">
        {claims.map((c) => (
          <li key={c.id} className="leading-snug">
            {plural(c.quantity, c.name)} from {c.from}:{" "}
            <span className="text-white/70">
              {c.status === "arrived"
                ? "arrived"
                : c.status === "sent"
                  ? `on its way${c.tracking ? ` (tracking ${c.tracking})` : ""}`
                  : c.overdue
                    ? "still not posted after 14 days"
                    : `being posted by ${day(new Date(Date.parse(c.claimed_at) + 7 * 864e5).toISOString())}`}
            </span>
            {c.status === "held" && c.overdue && (
              <button
                type="button"
                disabled={busy === c.id}
                onClick={async () => {
                  setBusy(c.id);
                  setError(await onSwap(c));
                  setBusy(null);
                }}
                className="ml-2 rounded-full bg-pink px-2.5 py-0.5 text-xs font-semibold text-navy hover:bg-pink/90 disabled:opacity-50"
              >
                Swap for a new one
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-1 text-xs text-pink">{error}</p>}
    </div>
  );
}

// ------------------------------------------------------------ action cards

type ClaimView = {
  id: string;
  status: "held" | "sent" | "arrived" | "released";
  quantity: number;
  name: string;
  version: string | null;
  condition: string;
  from: string;
  to: string;
  giver: boolean;
  receiver: boolean;
  giver_team: string;
  postage: number | null;
  postage_paid: number | null;
  tracking: string | null;
  claimed_at: string;
  sent_at: string | null;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  weight_kg: number;
  ship: Ship | null;
};

const trackingUrl = (t: string) =>
  `https://auspost.com.au/mypost/track/details/${encodeURIComponent(t)}`;

export function SpareTaskButton({
  claimId,
  kind,
  className,
}: {
  claimId: string;
  kind: "spare_gear_post" | "spare_gear_arrived";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {kind === "spare_gear_post" ? "Post it" : "It arrived"}
      </button>
      {open && (
        <SpareClaimSheet
          claimId={claimId}
          kind={kind}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function SpareClaimSheet({
  claimId,
  kind,
  onClose,
}: {
  claimId: string;
  kind: "spare_gear_post" | "spare_gear_arrived";
  onClose: () => void;
}) {
  const [c, setC] = useState<ClaimView | null | undefined>(undefined);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [paid, setPaid] = useState("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    createClient()
      .rpc("spare_claim", { p_claim: claimId })
      .then(({ data }) => setC((data as ClaimView | null) ?? null));
  }, [claimId]);

  async function sent() {
    if (!c || !receipt) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const pdf = receipt.type === "application/pdf";
    const body = pdf ? receipt : await shrink(receipt);
    const path = `${c.giver_team}/${c.id}/${crypto.randomUUID()}.${pdf ? "pdf" : "jpg"}`;
    const up = await supabase.storage
      .from("spare-receipts")
      .upload(path, body, {
        contentType: pdf ? "application/pdf" : "image/jpeg",
      });
    if (up.error) {
      setBusy(false);
      return setError("Couldn't upload the receipt. Try again.");
    }
    const { error } = await supabase.rpc("mark_spare_sent", {
      p_claim: c.id,
      p_tracking: tracking,
      p_receipt: path,
      p_paid: Number(paid),
    });
    setBusy(false);
    if (error) return setError(error.message);
    setDone(
      `Marked as sent. ${c.to} has been told, and We The Free will pay back the ${money(Number(paid))}.`,
    );
  }
  async function arrived() {
    if (!c) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("mark_spare_arrived", {
      p_claim: c.id,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setDone("Ticked off. It's in your equipment inventory now.");
  }

  const address = c?.ship
    ? [
        c.ship.name,
        c.ship.address,
        [c.ship.suburb, c.ship.state, c.ship.postcode]
          .filter(Boolean)
          .join(" "),
      ].join("\n")
    : "";

  return (
    <Sheet
      title={
        kind === "spare_gear_post"
          ? "Post the spare gear"
          : "Spare gear on its way"
      }
      onClose={onClose}
    >
      {c === undefined && <p className="text-sm text-stone-500">Loading…</p>}
      {c === null && (
        <p className="text-sm text-stone-500">This one isn&apos;t available.</p>
      )}
      {c && done && <p className="text-sm text-navy">{done}</p>}
      {c && !done && kind === "spare_gear_post" && (
        <>
          <p className="text-stone-700">
            <b className="font-semibold text-navy">
              {plural(c.quantity, c.name)}
            </b>
            {c.version ? ` (${c.version})` : ""} to {c.to}.
          </p>
          {c.status === "held" && c.ship ? (
            <>
              <div className="mt-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Send it to
                </p>
                <p className="mt-1 whitespace-pre-line text-navy">{address}</p>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard
                      .writeText(address)
                      .catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="mt-2 text-xs font-semibold text-pink-ink hover:underline"
                >
                  {copied ? "Copied" : "Copy the address"}
                </button>
              </div>
              <p className="mt-3 text-sm text-stone-600">
                Parcel: about {Math.round(Math.max(c.length_cm, c.width_cm))} ×{" "}
                {Math.round(Math.min(c.length_cm, c.width_cm))} ×{" "}
                {Math.ceil(c.height_cm * c.quantity)} cm,{" "}
                {Math.round(c.weight_kg * c.quantity * 100) / 100} kg.
                {c.postage != null &&
                  ` Australia Post quoted about ${money(Number(c.postage))} (Parcel Post).`}{" "}
                Post it within a week of {day(c.claimed_at)}.
              </p>
              <div className="mt-4 space-y-3 border-t border-stone-200 pt-4">
                <p className="font-semibold text-navy">Once it&apos;s posted</p>
                <label className="block text-sm font-medium text-navy">
                  Photo of the postage receipt
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
                    className="mt-1 block w-full text-sm text-stone-600 file:mr-3 file:rounded-full file:border-0 file:bg-navy file:px-3 file:py-1 file:text-sm file:font-semibold file:text-white"
                  />
                </label>
                <label className="block text-sm font-medium text-navy">
                  What the postage cost ($)
                  <input
                    value={paid}
                    inputMode="decimal"
                    onChange={(e) =>
                      setPaid(e.target.value.replace(/[^\d.]/g, ""))
                    }
                    placeholder="e.g. 12.35"
                    className={`${input} max-w-32`}
                  />
                </label>
                <label className="block text-sm font-medium text-navy">
                  Tracking number
                  <input
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    className={input}
                  />
                </label>
                {error && <p className="text-sm text-red-700">{error}</p>}
                <button
                  type="button"
                  disabled={busy || !receipt || !(Number(paid) > 0)}
                  onClick={sent}
                  className={pinkButton}
                >
                  Mark as sent
                </button>
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-stone-600">
              {c.status === "sent" || c.status === "arrived"
                ? `Marked as sent${c.sent_at ? ` on ${day(c.sent_at)}` : ""}.`
                : "They changed their kit, so there's nothing to post."}
            </p>
          )}
        </>
      )}
      {c && !done && kind === "spare_gear_arrived" && (
        <>
          <p className="text-stone-700">
            <b className="font-semibold text-navy">
              {plural(c.quantity, c.name)}
            </b>{" "}
            from {c.from}
            {c.sent_at ? `, posted ${day(c.sent_at)}` : ""}.
          </p>
          {c.tracking && (
            <a
              href={trackingUrl(c.tracking)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm font-semibold text-navy hover:underline"
            >
              Track it ({c.tracking}) ↗
            </a>
          )}
          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
          {c.status === "sent" ? (
            <button
              type="button"
              disabled={busy}
              onClick={arrived}
              className={`mt-4 block ${pinkButton}`}
            >
              It arrived
            </button>
          ) : (
            <p className="mt-3 text-sm text-stone-600">
              {c.status === "arrived"
                ? "Already ticked off."
                : "Not posted yet."}
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}

async function shrink(file: File): Promise<Blob> {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((ok, no) => {
      img.onload = ok;
      img.onerror = no;
      img.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return await new Promise((ok) =>
      c.toBlob((b) => ok(b ?? file), "image/jpeg", 0.85),
    );
  } catch {
    return file;
  }
}

// ---------------------------------------------------------- Grant payments

type Refund = {
  id: string;
  from: string;
  to: string;
  name: string;
  quantity: number;
  postage: number | null;
  postage_paid: number;
  tracking: string | null;
  receipt_path: string;
  sent_at: string;
  sent_by_name: string | null;
  arrived_at: string | null;
  refund_paid_at: string | null;
  refund_paid_by_name: string | null;
  bank_on_file: boolean;
};

export function SpareRefunds() {
  const [rows, setRows] = useState<Refund[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    createClient()
      .rpc("spare_refunds_list")
      .then(({ data, error }) => {
        if (error) return setRows([]); // not switched on yet / not finance
        setRows((data as Refund[]) ?? []);
      });
  }, []);
  if (!rows?.length) return null;

  async function receipt(path: string) {
    const { data } = await createClient()
      .storage.from("spare-receipts")
      .createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function paid(r: Refund, on: boolean) {
    setError(null);
    const { error } = await createClient().rpc("mark_spare_refund_paid", {
      p_claim: r.id,
      p_paid: on,
    });
    if (error) return setError(error.message);
    setRows(
      (rs) =>
        rs &&
        rs.map((x) =>
          x.id === r.id
            ? { ...x, refund_paid_at: on ? new Date().toISOString() : null }
            : x,
        ),
    );
  }

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Postage refunds · {rows.filter((r) => !r.refund_paid_at).length} to pay
      </h2>
      <p className="text-sm text-muted-foreground">
        Communities that posted spare gear to another community. The postage
        comes out of the receiving community&apos;s grant (it&apos;s already in
        their kit total).
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rows.map((r) => (
        <div
          key={r.id}
          className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 ${r.refund_paid_at ? "opacity-60" : ""}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold text-navy">
              Postage refund to {r.from}: {money(Number(r.postage_paid))}
            </p>
            {r.refund_paid_at ? (
              <span className="rounded-full bg-cyan/25 px-2 py-0.5 text-xs font-semibold text-navy">
                Paid back {day(r.refund_paid_at)}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-stone-600">
            {plural(r.quantity, r.name)} to {r.to}, posted {day(r.sent_at)}
            {r.sent_by_name ? ` by ${r.sent_by_name}` : ""}
            {r.postage != null
              ? ` (Australia Post quoted ${money(Number(r.postage))})`
              : ""}
            .{" "}
            {r.arrived_at
              ? `Arrived ${day(r.arrived_at)}.`
              : "Not ticked as arrived yet."}
          </p>
          {!r.bank_on_file && !r.refund_paid_at && (
            <p className="mt-1 text-xs text-amber-700">
              {r.from} has no bank details on file: ask them by direct message
              where to pay it.
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => receipt(r.receipt_path)}
              className="font-semibold text-navy hover:underline"
            >
              View receipt ↗
            </button>
            {r.tracking && (
              <a
                href={trackingUrl(r.tracking)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-stone-600 hover:underline"
              >
                Tracking {r.tracking} ↗
              </a>
            )}
            <label className="ml-auto flex items-center gap-2 text-stone-700">
              <input
                type="checkbox"
                checked={!!r.refund_paid_at}
                onChange={(e) => paid(r, e.target.checked)}
                className="h-4 w-4 accent-navy"
              />
              Paid back
            </label>
          </div>
        </div>
      ))}
    </section>
  );
}
