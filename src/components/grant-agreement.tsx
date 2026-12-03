"use client";

// Team Grant Agreement, signed in the Hub after the kit is locked in (Kai,
// 3 Dec 2026: "build a form of this grant agreement into the hub … get them
// to sign it after the lock in kit"). Read → type your name → draw your
// signature → tick → Sign. Saved with the exact text signed (0267
// `grant_agreements`) and emailed to WTF by `kit-locked-email`. A We The Free
// representative (God / Community Manager) can countersign.

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/sheet";
import { GrantBankDetails } from "@/components/grant-bank";
import {
  GRANT_AGREEMENT_CLAUSES,
  GRANT_AGREEMENT_INTRO,
  GRANT_LOCAL_CURRENCY,
  GRANT_AGREEMENT_TITLE,
  GRANT_AGREEMENT_VERSION,
  grantAgreementText,
} from "@/lib/grant-agreement";

export type SignedAgreement = {
  id: string;
  signer_name: string;
  signature: string;
  signed_at: string;
  rep_name: string | null;
  rep_signature: string | null;
  rep_signed_at: string | null;
};

type Fx = { rate: number; date: string | null; source: string };

// Today's US dollar rate in the agreement's local currency (/fx).
function useFx(): Fx | null {
  const [fx, setFx] = useState<Fx | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/fx?to=${GRANT_LOCAL_CURRENCY.code}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (live && j?.rate) setFx(j as Fx);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return fx;
}

const local = (usd: number, fx: Fx) =>
  `${GRANT_LOCAL_CURRENCY.symbol}${Math.round(usd * fx.rate).toLocaleString("en-AU")}`;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

// The step under a locked-in kit: a button to sign, or who signed and when.
export function GrantAgreementStep({
  teamId,
  demoKitId,
  canCountersign = false,
  initialSigned = null,
}: {
  teamId?: string | null; // a real community (kit locked in)
  demoKitId?: string | null; // the public demo's locked-in kit
  canCountersign?: boolean; // God / Community Manager
  initialSigned?: SignedAgreement | null; // demo: signed in this visit
}) {
  const [signed, setSigned] = useState<SignedAgreement | null>(initialSigned);
  const [ready, setReady] = useState(!teamId); // demo needs no load
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!teamId) return;
    let live = true;
    createClient()
      .from("grant_agreements")
      .select(
        "id, signer_name, signature, signed_at, rep_name, rep_signature, rep_signed_at",
      )
      .eq("team_id", teamId)
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        if (error) return; // table not there yet: nothing to show
        setSigned((data as SignedAgreement | null) ?? null);
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, [teamId]);

  if (!ready || (!teamId && !demoKitId)) return null;

  return (
    <div className="mt-2.5 border-t border-white/15 pt-2.5">
      {signed ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-snug">
          <span className="rounded-full bg-cyan px-2 py-0.5 text-[11px] font-semibold text-navy">
            Grant agreement signed
          </span>
          <span className="text-white/75">
            {day(signed.signed_at)} by {signed.signer_name}
            {signed.rep_signed_at ? " · countersigned" : ""}
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-xs font-medium text-white/70 hover:text-white hover:underline"
          >
            View
          </button>
        </p>
      ) : (
        <div className="space-y-1.5">
          <p className="text-sm leading-snug">
            <b className="text-pink">Next step:</b> sign the Team Grant
            Agreement so we can send your grant.
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full bg-pink px-3.5 py-1 text-sm font-semibold text-navy hover:bg-pink/90"
          >
            Read and sign the agreement
          </button>
        </div>
      )}
      {signed && <GrantBankDetails teamId={teamId ?? null} demo={!teamId} />}
      {open && (
        <GrantAgreementSheet
          teamId={teamId ?? null}
          demoKitId={demoKitId ?? null}
          signed={signed}
          canCountersign={canCountersign}
          onSigned={setSigned}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export type Signer = { name: string; email: string; community: string };

// The agreement and its signing form. With `beforeSign` (Kai, 3 Dec 2026:
// Lock in kit goes straight here) signing first locks in the kit, so the
// name is only asked once; `askEmail` adds Email + Community for the demo.
export function GrantAgreementSheet({
  teamId,
  demoKitId,
  signed: initial,
  canCountersign,
  beforeSign,
  askEmail = false,
  onSigned,
  onClose,
}: {
  teamId: string | null;
  demoKitId: string | null;
  signed: SignedAgreement | null;
  canCountersign: boolean;
  // Runs once before signing (locks in the kit). Returns an error, or the
  // demo kit's id.
  beforeSign?: (
    who: Signer,
  ) => Promise<{ error?: string; demoKitId?: string | null }>;
  askEmail?: boolean;
  onSigned: (a: SignedAgreement) => void;
  onClose: () => void;
}) {
  const [signed, setSignedState] = useState(initial);
  // Signed in this sheet just now: show the bank details step under it.
  const [justSigned, setJustSigned] = useState(false);
  const bankRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (justSigned)
      bankRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justSigned]);
  const [email, setEmail] = useState("");
  const [community, setCommunity] = useState("");
  // Set once beforeSign has run, so a retry doesn't lock in twice.
  const [lockedDemo, setLockedDemo] = useState<string | null>(demoKitId);
  const [lockedTeam, setLockedTeam] = useState(false);
  const setSigned = (a: SignedAgreement) => {
    setSignedState(a);
    onSigned(a);
  };
  const [name, setName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  // Every clause has to be ticked as read before the signing form unlocks
  // (Kai, 3 Dec 2026: "really emphasises that they have to read it").
  const [read, setRead] = useState<Set<number>>(() => new Set());
  const fx = useFx();
  const total = GRANT_AGREEMENT_CLAUSES.length;
  const allRead = read.size === total;
  const firstUnread = GRANT_AGREEMENT_CLAUSES.findIndex((_, n) => !read.has(n));
  const toggleRead = (n: number) =>
    setRead((r) => {
      const next = new Set(r);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  const goTo = (n: number) =>
    document
      .getElementById(`clause-${n}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => day(new Date().toISOString()));

  async function sign() {
    if (!signature) return;
    setBusy(true);
    setError(null);
    let demoId = lockedDemo;
    if (beforeSign && !(teamId ? lockedTeam : demoId)) {
      const r = await beforeSign({ name: name.trim(), email, community });
      if (r.error) {
        setBusy(false);
        return setError(r.error);
      }
      if (teamId) setLockedTeam(true);
      else {
        demoId = r.demoKitId ?? null;
        setLockedDemo(demoId);
      }
    }
    const db = createClient();
    const args = {
      p_version: GRANT_AGREEMENT_VERSION,
      p_text: grantAgreementText(),
      p_name: name,
      p_signature: signature,
    };
    if (teamId) {
      const { data, error } = await db.rpc("sign_grant_agreement", {
        p_team: teamId,
        ...args,
      });
      setBusy(false);
      if (error) return setError(error.message || "Couldn't sign just now.");
      setSigned(data as SignedAgreement);
      setJustSigned(true);
    } else {
      const { error } = await db.rpc("sign_demo_agreement", {
        p_demo: demoId,
        ...args,
      });
      setBusy(false);
      if (error) return setError(error.message || "Couldn't sign just now.");
      setSigned({
        id: demoId ?? "demo",
        signer_name: name.trim(),
        signature,
        signed_at: new Date().toISOString(),
        rep_name: null,
        rep_signature: null,
        rep_signed_at: null,
      });
      setJustSigned(true);
    }
  }

  async function countersign() {
    if (!signed || !signature) return;
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc(
      "countersign_grant_agreement",
      { p_id: signed.id, p_name: name, p_signature: signature },
    );
    setBusy(false);
    if (error) return setError(error.message || "Couldn't countersign.");
    setSigned(data as SignedAgreement);
    setSignature(null);
    setName("");
  }

  const showRepForm = !!signed && !signed.rep_signed_at && canCountersign;
  const signing = !signed || showRepForm;

  return (
    <Sheet title={GRANT_AGREEMENT_TITLE} onClose={onClose} wide>
      {!signed && (
        <div className="mb-5 rounded-2xl bg-yellow/25 p-4 text-navy ring-1 ring-yellow">
          <p className="font-semibold">
            Please take a few minutes to read it all
          </p>
          <p className="mt-1 text-sm leading-snug text-stone-700">
            It covers what the grant is for and what your community is agreeing
            to. Tick each clause as you go, and signing opens up at the end.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-navy/10">
              <div
                className="h-full rounded-full bg-navy transition-all"
                style={{ width: `${(read.size / total) * 100}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-medium text-stone-600">
              {read.size} of {total} read
            </span>
          </div>
        </div>
      )}
      <AgreementBody read={signed ? null : read} onRead={toggleRead} fx={fx} />

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <SignedBlock
          heading="We The Free Organiser"
          name={signed?.signer_name}
          at={signed?.signed_at}
          signature={signed?.signature}
        />
        <SignedBlock
          heading="We The Free Representative"
          name={signed?.rep_name}
          at={signed?.rep_signed_at}
          signature={signed?.rep_signature}
          waiting={!!signed}
        />
      </div>

      {signing && !showRepForm && !allRead && (
        <div className="mt-6 rounded-2xl border border-dashed border-navy/25 p-5 text-center">
          <p className="font-semibold text-navy">Nearly there</p>
          <p className="mt-1 text-sm text-stone-600">
            Signing opens once every clause is ticked. {total - read.size} to
            go.
          </p>
          <button
            type="button"
            onClick={() => goTo(firstUnread)}
            className="mt-3 rounded-full bg-navy px-4 py-1.5 text-sm font-semibold text-white hover:bg-navy/90"
          >
            Go to clause {firstUnread + 1}
          </button>
        </div>
      )}
      {signing && (showRepForm || allRead) && (
        <form
          className="mt-6 space-y-3 rounded-2xl bg-stone-50 p-4 ring-1 ring-black/5"
          onSubmit={(e) => {
            e.preventDefault();
            if (showRepForm) countersign();
            else sign();
          }}
        >
          <h3 className="font-semibold">
            {showRepForm ? "Countersign for We The Free" : "Sign the agreement"}
          </h3>
          {beforeSign && !showRepForm && (
            <p className="text-sm text-stone-600">
              Signing locks in your kit and sends it, with this agreement, to We
              The Free.
            </p>
          )}
          <label className="block text-sm">
            <span className="text-stone-600">Full name</span>
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-black/15 focus:outline-none focus:ring-2 focus:ring-pink"
            />
          </label>
          {askEmail && !showRepForm && (
            <>
              <label className="block text-sm">
                <span className="text-stone-600">Email</span>
                <input
                  required
                  type="email"
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-black/15 focus:outline-none focus:ring-2 focus:ring-pink"
                />
              </label>
              <label className="block text-sm">
                <span className="text-stone-600">Community (optional)</span>
                <input
                  maxLength={80}
                  value={community}
                  onChange={(e) => setCommunity(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-black/15 focus:outline-none focus:ring-2 focus:ring-pink"
                />
              </label>
            </>
          )}
          <p className="text-sm text-stone-600">Date: {today}</p>
          <div>
            <p className="text-sm text-stone-600">
              Signature (draw with your finger or mouse)
            </p>
            <SignaturePad onChange={setSignature} />
          </div>
          {!showRepForm && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                className="mt-0.5 size-4 accent-pink"
              />
              <span>
                I&apos;ve read the Team Grant Agreement and agree to follow it.
              </span>
            </label>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={
              busy ||
              !signature ||
              !name.trim() ||
              (!showRepForm && !agree) ||
              (askEmail && !showRepForm && !email.trim())
            }
            className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-navy hover:bg-pink/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy
              ? "Signing…"
              : showRepForm
                ? "Countersign"
                : beforeSign
                  ? "Sign and lock in my kit"
                  : "Sign the agreement"}
          </button>
        </form>
      )}
      {signed && !signing && (
        <p className="mt-4 text-sm text-stone-600">
          Signed copy kept in the Hub. We The Free has been sent a copy.
        </p>
      )}
      {justSigned && (
        <div
          ref={bankRef}
          className="mt-4 rounded-2xl bg-navy p-4 text-white shadow-sm"
        >
          <GrantBankDetails teamId={teamId} demo={!teamId} startEditing bare />
        </div>
      )}
    </Sheet>
  );
}

// Key figures and time limits in bold, so they stand out when skimming.
// Only emphasis: the words are exactly the agreement's.
const KEY =
  /(more than 50%|£50 GBP|\$65 USD|within 14 days|within 12 months|for a period of 12 months|excluding the portion contributed by WTF's matching funds\.?)/;

// A USD amount in the text ("$65 USD") gets today's local amount after it,
// in grey brackets, as a guide (not part of the agreement).
const USD = /^\$([\d,.]+) USD$/;

function Emphasis({ text, fx }: { text: string; fx: Fx | null }) {
  return (
    <>
      {text.split(KEY).map((part, i) => {
        if (i % 2 === 0) return part;
        const usd = part.match(USD);
        return (
          <span key={i}>
            <b className="font-semibold text-navy">{part}</b>
            {usd && fx && (
              <span className="text-sm text-stone-500">
                {" "}
                (about {local(Number(usd[1].replace(/,/g, "")), fx)} today)
              </span>
            )}
          </span>
        );
      })}
    </>
  );
}

function AgreementBody({
  read,
  onRead,
  fx,
}: {
  read: Set<number> | null; // null = signed already: nothing to tick
  onRead: (n: number) => void;
  fx: Fx | null;
}) {
  const letters = "abcdefghij";
  return (
    <div className="text-[15px] leading-relaxed text-stone-800">
      <p className="rounded-2xl bg-stone-50 p-4 text-stone-700 ring-1 ring-black/5">
        {GRANT_AGREEMENT_INTRO}
      </p>
      <p className="mt-3 text-sm text-stone-500">
        Amounts in this agreement are in US dollars, We The Free&apos;s base
        currency.
        {fx && (
          <>
            {" "}
            As a guide, today US$1 = {GRANT_LOCAL_CURRENCY.symbol}
            {fx.rate.toFixed(2)} ({fx.source}
            {fx.date ? `, ${day(fx.date)}` : ""}). The{" "}
            {GRANT_LOCAL_CURRENCY.code} amounts in grey aren&apos;t part of the
            agreement.
          </>
        )}
      </p>
      <ol className="mt-5 space-y-5">
        {GRANT_AGREEMENT_CLAUSES.map((c, n) => (
          <li
            key={c.text}
            id={`clause-${n}`}
            className={`flex scroll-mt-24 gap-3 rounded-2xl transition-colors ${
              read ? `-mx-2 p-2 ${read.has(n) ? "" : "bg-yellow/10"}` : ""
            }`}
          >
            <span
              aria-hidden
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold ${
                read?.has(n) ? "bg-cyan text-navy" : "bg-navy text-white"
              }`}
            >
              {read?.has(n) ? "✓" : n + 1}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <span className="sr-only">{n + 1}. </span>
              <p className="font-medium text-navy">
                <Emphasis text={c.text} fx={fx} />
              </p>
              {c.sub && (
                <ol className="mt-2 space-y-2 border-l-2 border-pink/40 pl-3">
                  {c.sub.map((sub, i) => (
                    <li key={sub} className="flex gap-2.5">
                      <span
                        aria-hidden
                        className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-pink/15 text-xs font-semibold text-navy"
                      >
                        {letters[i]}
                      </span>
                      <span>
                        <span className="sr-only">{letters[i]}. </span>
                        <Emphasis text={sub} fx={fx} />
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {read && (
                <label
                  className={`mt-3 inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ring-1 transition-colors ${
                    read.has(n)
                      ? "bg-cyan/20 text-navy ring-cyan"
                      : "bg-white text-navy ring-navy/30 hover:ring-navy"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={read.has(n)}
                    onChange={() => onRead(n)}
                    className="size-4 accent-navy"
                  />
                  I&apos;ve read clause {n + 1}
                </label>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SignedBlock({
  heading,
  name,
  at,
  signature,
  waiting = false,
}: {
  heading: string;
  name?: string | null;
  at?: string | null;
  signature?: string | null;
  waiting?: boolean;
}) {
  return (
    <div className="rounded-2xl p-3 ring-1 ring-black/10">
      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
        {heading}
      </p>
      {name && at ? (
        <>
          <p className="mt-1 text-sm">
            {name} · {day(at)}
          </p>
          {signature && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={signature}
              alt={`Signature of ${name}`}
              className="mt-1 h-16 w-auto"
            />
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-stone-500">
          {waiting
            ? "Waiting for We The Free to countersign."
            : "Not signed yet."}
        </p>
      )}
    </div>
  );
}

// Draw a signature with a finger, pen or mouse; gives back a PNG data URL
// (null when cleared or empty).
function SignaturePad({
  onChange,
}: {
  onChange: (png: string | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const box = c.getBoundingClientRect();
    c.width = box.width * ratio;
    c.height = box.height * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#071130";
  }, []);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top] as const;
  };

  return (
    <div className="mt-1">
      <canvas
        ref={canvas}
        aria-label="Signature pad"
        className="h-36 w-full touch-none rounded-xl bg-white ring-1 ring-black/15"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const ctx = e.currentTarget.getContext("2d")!;
          const [x, y] = at(e);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.1, y + 0.1);
          ctx.stroke();
          inked.current = true;
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext("2d")!;
          const [x, y] = at(e);
          ctx.lineTo(x, y);
          ctx.stroke();
        }}
        onPointerUp={(e) => {
          if (!drawing.current) return;
          drawing.current = false;
          if (inked.current) {
            setEmpty(false);
            onChange(e.currentTarget.toDataURL("image/png"));
          }
        }}
      />
      <div className="mt-1 flex justify-between text-xs text-stone-500">
        <span>{empty ? "Sign above" : "Looks good"}</span>
        <button
          type="button"
          onClick={() => {
            const c = canvas.current;
            if (!c) return;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            inked.current = false;
            setEmpty(true);
            onChange(null);
          }}
          className="hover:text-stone-800 hover:underline"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
