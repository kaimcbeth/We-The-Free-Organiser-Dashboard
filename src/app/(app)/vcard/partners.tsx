"use client";

// V-Card partner shops (Kai, 4 Dec 2026; 0274). Add a shop, send it its
// connect link, then each month's statement appears here: member spend
// excluding GST, the donation, sent / paid. Statements are made by the
// `vcard-lightspeed` Edge Function from 9 am on the 1st; "Send to the shop"
// emails one (automatic when the shop's "Email automatically" is on).

import { useCallback, useEffect, useState } from "react";
import { tillName } from "@/lib/tills";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/sheet";
import { ShareLink } from "@/components/share-link";

type Statement = {
  id: string;
  month: string;
  sales_count: number;
  refunds_count: number;
  spend_ex_gst: number;
  gst: number;
  percent: number;
  donation: number;
  calculated_at: string;
  pay_url: string | null;
  emailed_at: string | null;
  emailed_to: string | null;
  paid_at: string | null;
  paid_via: string | null;
  paid_by_name: string | null;
  error: string | null;
  stripe_invoice_id?: string | null;
  invoice_pdf?: string | null;
  pay_status?: string | null;
  pay_error?: string | null;
};

type Partner = {
  id: string;
  name: string;
  suburb: string | null;
  contact_name: string | null;
  contact_email: string | null;
  percent: number;
  customer_code: string;
  auto_send: boolean;
  connect_token: string;
  pos?: string | null;
  ls_domain_prefix: string | null;
  customer_found: boolean;
  connected_at: string | null;
  connection_error: string | null;
  debit_label?: string | null;
  debit_set_at?: string | null;
  statements: Statement[];
};

const money = (n: number) =>
  `$${Number(n).toLocaleString("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const monthLabel = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });

type FnResult = { error?: string; statement?: Statement; found?: boolean };

async function callFunction(body: Record<string, unknown>): Promise<FnResult> {
  const { data, error } = await createClient().functions.invoke(
    "vcard-lightspeed",
    { body },
  );
  if (error) return { error: error.message };
  return data as FnResult;
}

export function VCardPartners() {
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partner | "new" | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("vcard_partners_list");
    if (error) setError(error.message);
    else setPartners((data as Partner[]) ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once
    load();
  }, [load]);

  const owed =
    partners?.flatMap((p) =>
      p.statements.filter((s) => !s.paid_at && !s.error && s.donation > 0),
    ) ?? [];
  const paidTotal =
    partners
      ?.flatMap((p) => p.statements.filter((s) => s.paid_at))
      .reduce((n, s) => n + Number(s.donation), 0) ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">V-Card partner shops</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Shops connect their till once (Lightspeed Retail or Restaurant,
            Square, Shopify POS, Loyverse or Epos Now). From 9 am on the 1st,
            the Hub adds up last month&apos;s V-Card sales (excluding GST,
            refunds taken off) and works out the donation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-white"
        >
          + Add a shop
        </button>
      </div>

      {partners && partners.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-navy p-4 text-white">
            <div className="text-xs uppercase tracking-wide text-white/70">
              Waiting to be paid
            </div>
            <div className="mt-1 text-2xl font-extrabold text-pink">
              {money(owed.reduce((n, s) => n + Number(s.donation), 0))}
            </div>
          </div>
          <div className="rounded-2xl bg-navy p-4 text-white">
            <div className="text-xs uppercase tracking-wide text-white/70">
              Paid so far
            </div>
            <div className="mt-1 text-2xl font-extrabold text-cyan">
              {money(paidTotal)}
            </div>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {partners === null && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {partners?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No partner shops yet. Add the first one to get its connect link.
        </p>
      )}
      {partners?.map((p) => (
        <PartnerCard
          key={p.id}
          partner={p}
          onEdit={() => setEditing(p)}
          reload={load}
        />
      ))}

      {editing && (
        <PartnerForm
          partner={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function PartnerCard({
  partner: p,
  onEdit,
  reload,
}: {
  partner: Partner;
  onEdit: () => void;
  reload: () => void;
}) {
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const link =
    typeof window !== "undefined"
      ? `${window.location.origin}/partner/${p.connect_token}`
      : `/partner/${p.connect_token}`;

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setNote(null);
    const r = await callFunction(body);
    setBusy(null);
    if (r.error) setNote(r.error);
    else if (body.action === "find_customer")
      setNote(
        r.found
          ? "Found the V-Card customer."
          : `Still no customer with the code ${p.customer_code}.`,
      );
    reload();
  }

  async function markPaid(s: Statement, paid: boolean) {
    setBusy(`paid-${s.id}`);
    const { error } = await createClient().rpc("vcard_mark_paid", {
      p_statement: s.id,
      p_paid: paid,
    });
    if (!error && paid && s.stripe_invoice_id)
      await callFunction({ action: "settle", statementId: s.id });
    setBusy(null);
    if (error) setNote(error.message);
    reload();
  }

  async function stopDebit() {
    if (
      !confirm(
        `Stop direct debit for ${p.name}? Next month's statement will have a Pay now link instead.`,
      )
    )
      return;
    await createClient().rpc("vcard_stop_debit", { p_id: p.id });
    reload();
  }

  async function disconnect() {
    if (
      !confirm(
        `Disconnect ${p.name}'s till? They can connect again from their link.`,
      )
    )
      return;
    await createClient().rpc("vcard_disconnect", { p_id: p.id });
    reload();
  }

  const itemWord = !p.pos || p.pos === "lightspeed" ? "customer" : "item";
  const status = !p.connected_at
    ? { text: "Not connected yet", tone: "bg-stone-100 text-stone-600" }
    : !p.customer_found
      ? {
          text: `${tillName(p.pos)} · V-Card ${itemWord} not found`,
          tone: "bg-yellow/40 text-navy",
        }
      : {
          text: `${tillName(p.pos)} · connected`,
          tone: "bg-cyan/20 text-navy",
        };

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {p.name}
            {p.suburb && (
              <span className="font-normal text-muted-foreground">
                {" "}
                · {p.suburb}
              </span>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            {Number(p.percent)}% · code {p.customer_code}
            {p.contact_email
              ? ` · ${p.contact_name ? `${p.contact_name}, ` : ""}${p.contact_email}`
              : " · no email yet"}
            {p.auto_send && " · emails automatically"}
          </p>
          {p.debit_label && (
            <p className="text-sm text-navy">
              Direct debit · {p.debit_label}{" "}
              <button
                type="button"
                onClick={stopDebit}
                className="text-xs text-muted-foreground underline"
              >
                Stop
              </button>
            </p>
          )}
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}
        >
          {status.text}
        </span>
      </div>

      {p.connection_error && (
        <p className="mt-2 rounded-xl bg-yellow/30 px-3 py-2 text-sm text-navy">
          {p.connection_error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <button
          type="button"
          onClick={() => setShowLink(true)}
          className="text-pink underline"
        >
          {p.connected_at ? "Connect link" : "Send the connect link"}
        </button>
        {p.connected_at && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run("calc", { action: "recalculate", partnerId: p.id })
            }
            className="text-navy underline disabled:opacity-50"
          >
            {busy === "calc" ? "Adding up…" : "Work out last month now"}
          </button>
        )}
        {p.connected_at && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run("now", {
                action: "recalculate",
                partnerId: p.id,
                month: new Date().toISOString().slice(0, 7),
              })
            }
            className="text-navy underline disabled:opacity-50"
          >
            {busy === "now" ? "Adding up…" : "This month so far"}
          </button>
        )}
        {p.connected_at && !p.customer_found && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run("find", { action: "find_customer", partnerId: p.id })
            }
            className="text-navy underline disabled:opacity-50"
          >
            {busy === "find"
              ? "Looking…"
              : `Look for the V-Card ${itemWord} again`}
          </button>
        )}
        <button
          type="button"
          onClick={onEdit}
          className="text-muted-foreground underline"
        >
          Edit
        </button>
        {p.connected_at && (
          <button
            type="button"
            onClick={disconnect}
            className="text-muted-foreground underline"
          >
            Disconnect
          </button>
        )}
      </div>
      {note && <p className="mt-2 text-sm text-navy">{note}</p>}

      {p.statements.length > 0 && (
        <div className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
          {p.statements.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="min-w-0">
                <div className="font-medium">{monthLabel(s.month)}</div>
                {s.error ? (
                  <div className="text-sm text-red-600">{s.error}</div>
                ) : (
                  <div className="text-sm text-muted-foreground">
                    {money(s.spend_ex_gst)} ex GST · {s.sales_count} sale
                    {s.sales_count === 1 ? "" : "s"}
                    {s.refunds_count
                      ? `, ${s.refunds_count} refund${s.refunds_count === 1 ? "" : "s"}`
                      : ""}
                    {" · "}
                    {s.paid_at
                      ? `paid ${day(s.paid_at)}${
                          s.paid_via === "stripe"
                            ? " online"
                            : s.paid_via === "direct_debit"
                              ? " by direct debit"
                              : ""
                        }`
                      : s.pay_status === "debit"
                        ? "direct debit under way"
                        : s.emailed_at
                          ? `sent ${day(s.emailed_at)}`
                          : "not sent"}
                    {(s.pay_url || s.invoice_pdf) && (
                      <>
                        {" · "}
                        <a
                          href={s.invoice_pdf ?? s.pay_url!}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          Invoice
                        </a>
                      </>
                    )}
                  </div>
                )}
                {!s.paid_at && s.pay_status === "failed" && (
                  <div className="text-sm text-red-600">
                    Payment didn&apos;t go through
                    {s.pay_error ? `: ${s.pay_error}` : "."}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                {!s.error && (
                  <span
                    className={`text-lg font-bold ${s.paid_at ? "text-cyan-700" : "text-pink"}`}
                  >
                    {money(s.donation)}
                  </span>
                )}
                {!s.error && !s.paid_at && s.donation > 0 && (
                  <button
                    type="button"
                    disabled={!!busy || !p.contact_email}
                    title={
                      p.contact_email ? undefined : "Add the shop's email first"
                    }
                    onClick={() => {
                      if (
                        !s.emailed_at ||
                        confirm(
                          `Send the ${monthLabel(s.month)} statement to ${p.contact_email} again?`,
                        )
                      )
                        run(`send-${s.id}`, {
                          action: "send",
                          statementId: s.id,
                        });
                    }}
                    className="rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {busy === `send-${s.id}`
                      ? "Sending…"
                      : s.emailed_at
                        ? "Send again"
                        : "Send to the shop"}
                  </button>
                )}
                {!s.error && s.donation > 0 && (
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={!!s.paid_at}
                      disabled={busy === `paid-${s.id}`}
                      onChange={(e) => markPaid(s, e.target.checked)}
                    />
                    Paid
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showLink && (
        <Sheet
          title={`Connect link for ${p.name}`}
          onClose={() => setShowLink(false)}
        >
          <p className="mb-3 text-sm text-muted-foreground">
            Send this to the shop. They pick their till, and it shows them the
            one-off setup and how to connect it read-only.
          </p>
          <ShareLink
            url={link}
            title={`Connect ${p.name} to the V-Card`}
            text="Here's the link to connect your till to the We The Free V-Card:"
            qrLabel="Connect link"
            linkFirst
          />
        </Sheet>
      )}
    </section>
  );
}

function PartnerForm({
  partner,
  onClose,
  onSaved,
}: {
  partner: Partner | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(partner?.name ?? "");
  const [suburb, setSuburb] = useState(partner?.suburb ?? "");
  const [contactName, setContactName] = useState(partner?.contact_name ?? "");
  const [email, setEmail] = useState(partner?.contact_email ?? "");
  const [percent, setPercent] = useState(
    String(partner ? Number(partner.percent) : 10),
  );
  const [code, setCode] = useState(partner?.customer_code ?? "WTF-VCARD");
  const [auto, setAuto] = useState(partner?.auto_send ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { error } = await createClient().rpc("vcard_save_partner", {
      p_id: partner?.id ?? null,
      p_name: name,
      p_suburb: suburb,
      p_contact_name: contactName,
      p_contact_email: email,
      p_percent: Number(percent) || 10,
      p_customer_code: code,
      p_auto_send: auto,
    });
    setSaving(false);
    if (error) setError(error.message);
    else onSaved();
  }

  async function remove() {
    if (
      !partner ||
      !confirm(`Stop working with ${partner.name}? Their statements are kept.`)
    )
      return;
    await createClient().rpc("vcard_remove_partner", { p_id: partner.id });
    onSaved();
  }

  const input = "mt-1 w-full rounded-xl border border-stone-300 px-3 py-2";
  return (
    <Sheet
      title={partner ? `Edit ${partner.name}` : "Add a partner shop"}
      onClose={onClose}
    >
      <form onSubmit={save} className="space-y-3 text-sm">
        <label className="block">
          Shop name
          <input
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="block">
          Suburb <span className="text-muted-foreground">(optional)</span>
          <input
            className={input}
            value={suburb}
            onChange={(e) => setSuburb(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            Contact name
            <input
              className={input}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
            />
          </label>
          <label className="block">
            Email for statements
            <input
              type="email"
              className={input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            Donation (% of spend ex GST)
            <input
              type="number"
              min="1"
              max="100"
              step="0.5"
              className={input}
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
          </label>
          <label className="block">
            Customer code in their till
            <input
              className={input}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        </div>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          <span>
            Email the statement automatically on the 1st
            <span className="block text-muted-foreground">
              Leave off for the first month or two and check the figure against
              the shop&apos;s own report, then send it yourself.
            </span>
          </span>
        </label>
        {error && <p className="text-red-600">{error}</p>}
        <div className="flex items-center justify-between pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-pink px-5 py-2 font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          {partner && (
            <button
              type="button"
              onClick={remove}
              className="text-muted-foreground underline"
            >
              Remove this shop
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
