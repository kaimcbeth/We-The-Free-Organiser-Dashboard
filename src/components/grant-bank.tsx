"use client";

// Where the grant is paid (Kai, 3 Dec 2026: "Build it", after asking whether
// a bank details field was safe; 0268). Organisers add the details once the
// grant agreement is signed and afterwards only see them masked. Finance
// (God / Community Manager) see the full numbers on /grant-payments, where
// every look is logged, tick "Checked with the organiser" and mark it paid,
// which wipes the BSB and account number.

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { EQUIPMENT_GRANT } from "@/lib/resources";
import { SpareRefunds } from "@/components/spare-gear";
import {
  GrantAgreementSheet,
  type SignedAgreement,
} from "@/components/grant-agreement";

export type BankStatus = {
  account_name: string;
  bsb_start: string;
  account_end: string;
  saved_at: string;
  saved_by_name: string | null;
  changes: number;
  checked_at: string | null;
  paid_at: string | null;
  paid_amount: number | null;
  wiped: boolean;
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const digits = (s: string) => s.replace(/\D/g, "");
const bsbFormat = (s: string) => {
  const d = digits(s).slice(0, 6);
  return d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
};
const money = (n: number) =>
  `$${Number.isInteger(n) ? n.toLocaleString("en-AU") : n.toFixed(2)}`;

export const maskedLine = (b: BankStatus) =>
  `${b.account_name} · BSB ${b.bsb_start}-••• · account ending ${b.account_end}`;

// Under the signed grant agreement in the Build Your Kit box (navy), and in
// the agreement sheet straight after signing (Kai, 3 Dec 2026: "see it after
// the grant agreement is signed (on the demo as well)"). `demo` = the public
// demo: the same form, but nothing is sent or saved.
export function GrantBankDetails({
  teamId,
  demo = false,
  startEditing = false,
  bare = false,
}: {
  teamId: string | null;
  demo?: boolean;
  startEditing?: boolean;
  bare?: boolean; // no top rule (when it sits in its own box)
}) {
  const [status, setStatus] = useState<BankStatus | null>(null);
  const [ready, setReady] = useState(demo);
  const [editing, setEditing] = useState(startEditing);

  useEffect(() => {
    if (demo || !teamId) return;
    let live = true;
    createClient()
      .rpc("grant_bank_status", { p_team: teamId })
      .then(({ data, error }) => {
        if (!live || error) return; // not allowed / not there: show nothing
        setStatus((data as BankStatus | null) ?? null);
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, [teamId, demo]);

  if (!ready) return null;

  return (
    <div
      className={
        bare
          ? "text-sm leading-snug"
          : "mt-2.5 border-t border-white/15 pt-2.5 text-sm leading-snug"
      }
    >
      {editing ? (
        <BankForm
          teamId={teamId}
          demo={demo}
          changing={!!status}
          onSaved={(s) => {
            setStatus(s);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : status ? (
        <div className="space-y-1">
          <p className="text-white/60 text-xs font-semibold uppercase tracking-wide">
            Grant paid into
          </p>
          <p className="font-medium">{maskedLine(status)}</p>
          <p className="text-white/70 text-xs">
            {status.paid_at
              ? `Paid${status.paid_amount != null ? ` ${money(status.paid_amount)}` : ""} on ${day(status.paid_at)}. The full account details have been deleted.`
              : demo
                ? "Demo: nothing was saved or sent. For a real community, We The Free checks these with you before paying."
                : status.checked_at
                  ? "Checked with you. Payment is on its way."
                  : "We'll check these with you before we pay."}
            {!status.paid_at && (
              <>
                {" "}
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="font-medium text-white/80 hover:text-white hover:underline"
                >
                  Change
                </button>
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p>
            <b className="text-pink">Last step:</b> tell us where to pay the
            grant.
          </p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-full bg-pink px-3.5 py-1 text-sm font-semibold text-navy hover:bg-pink/90"
          >
            Add bank details
          </button>
        </div>
      )}
    </div>
  );
}

function BankForm({
  teamId,
  demo,
  changing,
  onSaved,
  onCancel,
}: {
  teamId: string | null;
  demo: boolean;
  changing: boolean;
  onSaved: (s: BankStatus) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [bsb, setBsb] = useState("");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok =
    name.trim() !== "" &&
    digits(bsb).length === 6 &&
    digits(account).length >= 5 &&
    digits(account).length <= 10;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ok || busy) return;
    if (demo || !teamId) {
      // Demo: show what an organiser would see after saving; nothing leaves
      // the page.
      const b = digits(bsb);
      const a = digits(account);
      setBsb("");
      setAccount("");
      return onSaved({
        account_name: name.trim(),
        bsb_start: b.slice(0, 3),
        account_end: a.slice(-3),
        saved_at: new Date().toISOString(),
        saved_by_name: null,
        changes: changing ? 1 : 0,
        checked_at: null,
        paid_at: null,
        paid_amount: null,
        wiped: false,
      });
    }
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc(
      "save_grant_bank_details",
      {
        p_team: teamId,
        p_account_name: name,
        p_bsb: bsb,
        p_account: account,
      },
    );
    setBusy(false);
    if (error) return setError(error.message);
    // Clear the numbers from the page as soon as they're saved.
    setBsb("");
    setAccount("");
    onSaved(data as BankStatus);
  }

  const input =
    "mt-1 w-full rounded-lg border border-white/20 bg-white px-3 py-2 text-navy text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-pink";
  return (
    <form onSubmit={save} className="space-y-2.5" autoComplete="off">
      <p className="font-semibold">
        {changing
          ? "Change where the grant is paid"
          : "Where should we pay the grant?"}
      </p>
      <label className="block text-xs text-white/75">
        Account name
        <input
          className={input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          placeholder="As it appears on the account"
          autoComplete="off"
        />
      </label>
      <div className="flex gap-2">
        <label className="block w-32 shrink-0 text-xs text-white/75">
          BSB
          <input
            className={input}
            value={bsb}
            onChange={(e) => setBsb(bsbFormat(e.target.value))}
            inputMode="numeric"
            placeholder="000-000"
            autoComplete="off"
          />
        </label>
        <label className="block min-w-0 flex-1 text-xs text-white/75">
          Account number
          <input
            className={input}
            value={account}
            onChange={(e) => setAccount(digits(e.target.value).slice(0, 10))}
            inputMode="numeric"
            autoComplete="off"
          />
        </label>
      </div>
      {demo && (
        <p className="rounded-lg bg-yellow/15 px-2.5 py-1.5 text-xs text-yellow">
          This is the demo: nothing you type here is saved or sent. Use made-up
          numbers if you like.
        </p>
      )}
      <ul className="space-y-1 text-xs text-white/70">
        <li>
          Only We The Free&apos;s finance team can see these. After saving,
          you&apos;ll only see the last 3 digits.
        </li>
        <li>
          We&apos;ll confirm them with you by direct message before we pay, and
          delete them once the grant is paid.
        </li>
        <li className="text-yellow">
          We&apos;ll never ask you to change these. If someone does, tell us.
        </li>
      </ul>
      {error && <p className="text-xs font-medium text-pink">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!ok || busy}
          className="rounded-full bg-pink px-3.5 py-1 text-sm font-semibold text-navy hover:bg-pink/90 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save bank details"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-white/70 hover:text-white hover:underline"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- Finance: /grant-payments -------------------------------------------

type Row = {
  team_id: string;
  community: string;
  signed_at: string;
  signer_name: string;
  signer_email: string | null;
  agreement_id: string;
  rep_name: string | null;
  rep_signed_at: string | null;
  kit_total: number | null;
  kit_locked_at: string | null;
  bank: BankStatus | null;
};

type Full = {
  account_name: string;
  bsb: string;
  account_number: string;
  views: { name: string | null; at: string }[] | null;
};

export function GrantPayments() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .rpc("grant_payments_list")
      .then(({ data, error }) => {
        if (error) return setError(error.message);
        setRows((data as Row[]) ?? []);
      });
  }, []);

  const update = (team: string, patch: Partial<Row>) =>
    setRows(
      (r) => r && r.map((x) => (x.team_id === team ? { ...x, ...patch } : x)),
    );
  const setBank = (team: string, bank: BankStatus) => update(team, { bank });

  const toPay = rows?.filter((r) => r.bank && !r.bank.paid_at) ?? [];
  const waiting = rows?.filter((r) => !r.bank) ?? [];
  const paid = rows?.filter((r) => r.bank?.paid_at) ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Grant payments</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Communities that signed the Team Grant Agreement. Before paying,
          confirm the account with the organiser by direct message, especially
          if the details were changed. Marking a grant paid deletes the BSB and
          account number.
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rows === null && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {rows && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No signed agreements yet.
        </p>
      )}
      <Group title="To pay" rows={toPay} onBank={setBank} onRow={update} />
      <Group
        title="Waiting for bank details"
        rows={waiting}
        onBank={setBank}
        onRow={update}
      />
      <Group title="Paid" rows={paid} onBank={setBank} onRow={update} />
      <SpareRefunds />
    </div>
  );
}

function Group({
  title,
  rows,
  onBank,
  onRow,
}: {
  title: string;
  rows: Row[];
  onBank: (team: string, b: BankStatus) => void;
  onRow: (team: string, patch: Partial<Row>) => void;
}) {
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title} · {rows.length}
      </h2>
      {rows.map((r) => (
        <PaymentCard
          key={r.team_id}
          row={r}
          onBank={(b) => onBank(r.team_id, b)}
          onRow={(patch) => onRow(r.team_id, patch)}
        />
      ))}
    </section>
  );
}

function PaymentCard({
  row,
  onBank,
  onRow,
}: {
  row: Row;
  onBank: (b: BankStatus) => void;
  onRow: (patch: Partial<Row>) => void;
}) {
  const [agreement, setAgreement] = useState<SignedAgreement | null>(null);
  const b = row.bank;
  const [full, setFull] = useState<Full | null>(null);
  const [amount, setAmount] = useState(String(EQUIPMENT_GRANT));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const db = createClient();

  async function openAgreement() {
    setError(null);
    const { data, error } = await db
      .from("grant_agreements")
      .select(
        "id, signer_name, signature, signed_at, rep_name, rep_signature, rep_signed_at",
      )
      .eq("id", row.agreement_id)
      .single();
    if (error) return setError(error.message);
    setAgreement(data as SignedAgreement);
  }
  async function reveal() {
    setError(null);
    const { data, error } = await db.rpc("grant_bank_reveal", {
      p_team: row.team_id,
    });
    if (error) return setError(error.message);
    setFull(data as Full);
  }
  async function check(on: boolean) {
    setError(null);
    const { data, error } = await db.rpc("grant_bank_mark_checked", {
      p_team: row.team_id,
      p_on: on,
    });
    if (error) return setError(error.message);
    onBank(data as BankStatus);
  }
  async function pay() {
    setBusy(true);
    setError(null);
    const n = Number(amount);
    const { data, error } = await db.rpc("grant_mark_paid", {
      p_team: row.team_id,
      p_amount: Number.isFinite(n) && n > 0 ? n : null,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setFull(null);
    setConfirming(false);
    onBank(data as BankStatus);
  }
  function copy(label: string, text: string) {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    });
  }

  return (
    <div className="rounded-2xl border bg-white p-4 text-sm shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-base font-semibold">{row.community}</p>
        <p className="text-xs text-muted-foreground">
          Signed {day(row.signed_at)} by {row.signer_name}
          {row.signer_email ? ` (${row.signer_email})` : ""}
        </p>
      </div>
      <p className="mt-1 text-xs">
        {row.rep_signed_at ? (
          <span className="text-muted-foreground">
            Countersigned {day(row.rep_signed_at)} by {row.rep_name}
          </span>
        ) : (
          <span className="font-medium text-amber-700">
            Waiting for We The Free to countersign
          </span>
        )}{" "}
        ·{" "}
        <button
          type="button"
          onClick={openAgreement}
          className="font-medium text-navy hover:underline"
        >
          {row.rep_signed_at ? "View agreement" : "Read and countersign"}
        </button>
      </p>
      {agreement && (
        <GrantAgreementSheet
          teamId={row.team_id}
          demoKitId={null}
          signed={agreement}
          canCountersign
          onSigned={(a) =>
            onRow({ rep_name: a.rep_name, rep_signed_at: a.rep_signed_at })
          }
          onClose={() => setAgreement(null)}
        />
      )}
      {row.kit_total != null && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          Kit about {money(Number(row.kit_total))}
        </p>
      )}

      {!b ? (
        <p className="mt-2 text-muted-foreground">No bank details yet.</p>
      ) : (
        <div className="mt-2 space-y-2">
          <p>
            {maskedLine(b)}
            <span className="block text-xs text-muted-foreground">
              Saved {day(b.saved_at)}
              {b.saved_by_name ? ` by ${b.saved_by_name}` : ""}
            </span>
          </p>
          {b.changes > 0 && !b.paid_at && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              Changed {b.changes === 1 ? "once" : `${b.changes} times`} since
              first saved. Confirm the new account with the organiser before
              paying.
            </p>
          )}

          {b.paid_at ? (
            <p className="font-medium text-cyan-700">
              Paid
              {b.paid_amount != null
                ? ` ${money(Number(b.paid_amount))}`
                : ""}{" "}
              on {day(b.paid_at)}. Account details deleted.
            </p>
          ) : (
            <>
              {full ? (
                <div className="rounded-xl bg-stone-50 p-3">
                  {(
                    [
                      ["Account name", full.account_name],
                      ["BSB", full.bsb],
                      ["Account number", full.account_number],
                    ] as const
                  ).map(([label, value]) => (
                    <p key={label} className="flex items-center gap-2 py-0.5">
                      <span className="w-32 text-xs text-muted-foreground">
                        {label}
                      </span>
                      <span className="font-mono">{value}</span>
                      <button
                        type="button"
                        onClick={() => copy(label, value)}
                        className="text-xs text-pink-700 hover:underline"
                      >
                        {copied === label ? "Copied" : "Copy"}
                      </button>
                    </p>
                  ))}
                  {full.views && full.views.length > 0 && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Viewed by{" "}
                      {full.views
                        .map((v) => `${v.name ?? "someone"} ${day(v.at)}`)
                        .join(", ")}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setFull(null)}
                    className="mt-1 text-xs text-muted-foreground hover:underline"
                  >
                    Hide
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={reveal}
                  className="text-xs font-medium text-navy underline-offset-2 hover:underline"
                >
                  Show full details (this is logged)
                </button>
              )}

              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={!!b.checked_at}
                  onChange={(e) => check(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Checked with the organiser
                  <span className="block text-xs text-muted-foreground">
                    Tick once you&apos;ve confirmed the account by phone or in
                    person.
                  </span>
                </span>
              </label>

              {confirming ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 p-3">
                  <label className="text-xs text-muted-foreground">
                    Amount paid $
                    <input
                      value={amount}
                      onChange={(e) =>
                        setAmount(e.target.value.replace(/[^\d.]/g, ""))
                      }
                      inputMode="decimal"
                      className="ml-1 w-24 rounded-md border px-2 py-1 text-sm text-foreground"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={pay}
                    disabled={busy}
                    className="rounded-full bg-navy px-3.5 py-1 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? "Saving…" : "Yes, it's paid"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    Cancel
                  </button>
                  <p className="w-full text-xs text-muted-foreground">
                    This deletes the BSB and account number and tells the
                    organisers it&apos;s paid.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  disabled={!b.checked_at}
                  title={
                    b.checked_at
                      ? undefined
                      : "Check the account with the organiser first"
                  }
                  className="rounded-full bg-pink px-3.5 py-1 text-sm font-semibold text-navy hover:bg-pink/90 disabled:opacity-40"
                >
                  Mark as paid
                </button>
              )}
            </>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
