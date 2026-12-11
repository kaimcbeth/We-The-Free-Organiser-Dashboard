// Locked-in kit email (Kai, 3 Dec 2026; 0265): when an organiser locks in
// their Build Your Kit choices, We The Free gets the list by email
// (KIT_EMAIL_TO, default zachary@activism.wtf). Runs right after a lock
// (`private.kit_kick_email` trigger) and every 15 min (pg_cron
// `kit-locked-email`). `kit_emails_due()` says what's due;
// `kit_mark_emailed` records it, so each lock sends once. Kits locked in on
// the public demo (/demo/build-your-kit, 0266 `demo_kits`) come through
// `demo_kit_emails_due` and are marked "From the public demo". Signed Team
// Grant Agreements (0267 `grant_agreements`, via `agreement_emails_due`) are
// sent the same way, with the signature attached as a picture. Grant bank
// details added or changed (0268, `bank_emails_due`) get a short email with
// no numbers beyond the last 3 digits.

import { createClient } from "npm:@supabase/supabase-js@2";

const TO = Deno.env.get("KIT_EMAIL_TO") ?? "zachary@activism.wtf";
const GRANT = 450; // EQUIPMENT_GRANT in src/lib/resources.ts (AUD)

type Item = {
  key: string;
  qty: number;
  name?: string;
  version?: string | null;
  price?: string | null;
  cost?: number | null;
};

type Due = {
  team_id?: string;
  demo_id?: string;
  community: string;
  region: string | null;
  timezone: string;
  items: Item[];
  portable: boolean;
  total: number | null;
  locked_at: string;
  locked_by_name: string | null;
  locked_by_email: string | null;
};

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

const money = (n: number) =>
  `$${Number.isInteger(n) ? n.toLocaleString("en-AU") : n.toFixed(2)}`;

// "sign_carry_bag" → "Sign carry bag", for kits saved before names were.
const nameOf = (i: Item) =>
  i.name ??
  i.key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

function build(d: Due) {
  const items = d.items.filter((i) => i.qty > 0);
  const total = d.total ?? items.reduce((s, i) => s + (i.cost ?? 0), 0);
  const when = new Intl.DateTimeFormat("en-AU", {
    timeZone: d.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(d.locked_at));
  const who = [d.locked_by_name, d.locked_by_email].filter(Boolean).join(", ");
  const left = GRANT - total;
  const grantLine =
    left >= 0
      ? `Left over from the ${money(GRANT)} grant: ${money(left)}`
      : `Over the ${money(GRANT)} grant by ${money(-left)}`;
  const facts = [
    ...(d.demo_id ? ["From the public Build Your Kit demo (no Hub account)"] : []),
    `Community: ${d.community}${d.region ? ` (${d.region})` : ""}`,
    `Locked in: ${when}${who ? ` by ${who}` : ""}`,
    ...(d.portable ? ["Portable kit (no car)"] : []),
  ];
  const row = (i: Item) => {
    const what = `${nameOf(i)}${i.version ? ` (${i.version})` : ""}`;
    const cost = i.cost != null ? money(i.cost) : (i.price ?? "No price");
    return { what, qty: i.qty, cost };
  };
  const rows = items.map(row);

  const subject = d.demo_id
    ? `Kit locked in (demo): ${d.locked_by_name ?? d.community}`
    : `Kit locked in: ${d.community}`;
  const lead = d.demo_id
    ? `${d.locked_by_name ?? "Someone"} locked in a starting kit on the public Build Your Kit demo.`
    : `${d.community} has locked in their starting kit on We The Free Labs.`;
  const text = [
    lead,
    "",
    ...facts,
    "",
    ...rows.map((r) => `${r.qty} × ${r.what}: ${r.cost}`),
    "",
    `Kit total: about ${money(total)}`,
    grantLine,
    "",
    "Prices are the Hub's estimates and can vary.",
  ].join("\n");

  const td = "padding:8px 6px;border-bottom:1px solid #e7e5e4;font-size:14px";
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#0b1233">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#0b1233;color:#fff;border-radius:16px 16px 0 0;padding:18px 22px;font-weight:bold;font-size:18px">Kit locked in · ${esc(d.demo_id ? `${d.locked_by_name ?? ""} (demo)` : d.community)}</div>
<div style="background:#fff;border-radius:0 0 16px 16px;padding:22px">
<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${esc(lead)}</p>
${facts.map((f) => `<p style="margin:0 0 4px;font-size:14px;color:#44403c">${esc(f)}</p>`).join("")}
<table style="width:100%;border-collapse:collapse;margin:16px 0 8px">
<tr><th style="${td};text-align:left;color:#78716c;font-size:12px">Item</th><th style="${td};text-align:center;color:#78716c;font-size:12px">How many</th><th style="${td};text-align:right;color:#78716c;font-size:12px">Cost</th></tr>
${rows.map((r) => `<tr><td style="${td}">${esc(r.what)}</td><td style="${td};text-align:center">${r.qty}</td><td style="${td};text-align:right">${esc(r.cost)}</td></tr>`).join("")}
<tr><td style="${td};font-weight:bold" colspan="2">Kit total</td><td style="${td};text-align:right;font-weight:bold">about ${money(total)}</td></tr>
</table>
<p style="margin:8px 0 0;font-size:14px;font-weight:bold;color:${left >= 0 ? "#0e7490" : "#be185d"}">${esc(grantLine)}</p>
<p style="margin:14px 0 0;font-size:12px;color:#78716c">Prices are the Hub's estimates and can vary.</p>
</div></div></body></html>`;
  return { subject, text, html, replyTo: d.locked_by_email ?? undefined };
}

type Agreement = {
  id: string;
  demo: boolean;
  community: string;
  timezone: string;
  version: string;
  text: string;
  signer_name: string;
  signer_email: string | null;
  signature: string;
  signed_at: string;
};

function buildAgreement(a: Agreement) {
  const when = new Intl.DateTimeFormat("en-AU", {
    timeZone: a.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(a.signed_at));
  const who = [a.signer_name, a.signer_email].filter(Boolean).join(", ");
  const subject = a.demo
    ? `Grant agreement signed (demo): ${a.signer_name}`
    : `Grant agreement signed: ${a.community}`;
  const lead = `${a.signer_name} signed the Team Grant Agreement (${a.version})${a.demo ? " on the public Build Your Kit demo" : ` for ${a.community}`}.`;
  const facts = [
    `Community: ${a.community}`,
    `Signed: ${when} by ${who}`,
    "Countersign it in the Hub: Resources → Equipment for that community (God or Community Manager).",
  ];
  const text = [lead, "", ...facts, "", a.text].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#0b1233">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
<div style="background:#0b1233;color:#fff;border-radius:16px 16px 0 0;padding:18px 22px;font-weight:bold;font-size:18px">Grant agreement signed · ${esc(a.demo ? `${a.signer_name} (demo)` : a.community)}</div>
<div style="background:#fff;border-radius:0 0 16px 16px;padding:22px">
<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${esc(lead)}</p>
${facts.map((f) => `<p style="margin:0 0 4px;font-size:14px;color:#44403c">${esc(f)}</p>`).join("")}
<div style="margin:16px 0;padding:12px;border:1px solid #e7e5e4;border-radius:12px">
<p style="margin:0 0 6px;font-size:12px;color:#78716c">Signature</p>
<img src="cid:signature" alt="Signature" style="height:70px;width:auto" />
</div>
<pre style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#44403c;margin:0">${esc(a.text)}</pre>
</div></div></body></html>`;
  const attachments = [
    {
      filename: "signature.png",
      content: a.signature.replace(/^data:image\/png;base64,/, ""),
      encoding: "base64",
      cid: "signature",
    },
  ];
  return { subject, text, html, attachments, replyTo: a.signer_email ?? undefined };
}

// Bank details added or changed (0268). Never any numbers beyond the last 3
// digits: finance looks at the full details in the Hub.
type Bank = {
  team_id: string;
  community: string;
  account_name: string;
  account_end: string;
  saved_by_name: string | null;
  saved_at: string;
  changed: boolean;
};

function buildBank(b: Bank) {
  const what = b.changed ? "changed" : "added";
  const subject = `Grant bank details ${what}: ${b.community}`;
  const lines = [
    `${b.saved_by_name ?? "An organiser"} ${what} where ${b.community}'s grant should be paid.`,
    `Account name: ${b.account_name}, account ending ${b.account_end}.`,
    "See the full details in the Hub: Grant payments (God or Community Manager).",
    b.changed
      ? "These were changed after first being saved. Confirm the new account with the organiser by phone or in person before paying."
      : "Confirm them with the organiser by phone or in person before paying.",
  ];
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#0b1233">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
<div style="background:#0b1233;color:#fff;border-radius:16px 16px 0 0;padding:18px 22px;font-weight:bold;font-size:18px">${esc(subject)}</div>
<div style="background:#fff;border-radius:0 0 16px 16px;padding:22px">
${lines.map((l, i) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.5${i === 3 && b.changed ? ";color:#b91c1c;font-weight:bold" : ""}">${esc(l)}</p>`).join("")}
</div></div></body></html>`;
  return { subject, text: lines.join("\n\n"), html };
}

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  if (!smtpUser || !smtpPass)
    return Response.json({ error: "email sender not set up" });
  const [real, demo, signed] = await Promise.all([
    supabase.rpc("kit_emails_due"),
    supabase.rpc("demo_kit_emails_due"),
    supabase.rpc("agreement_emails_due"),
  ]);
  const bankDue = await supabase.rpc("bank_emails_due");
  const banks = (bankDue.error ? [] : (bankDue.data ?? [])) as Bank[];
  if (real.error && demo.error)
    return Response.json({ error: real.error.message }, { status: 500 });
  const due = [
    ...((real.data ?? []) as Due[]),
    ...((demo.data ?? []) as Due[]),
  ];
  // Missing until 0267 is applied: no agreements then.
  const agreements = (signed.error ? [] : (signed.data ?? [])) as Agreement[];
  if (!due.length && !agreements.length && !banks.length)
    return Response.json({ processed: 0 });

  const nodemailer = (await import("npm:nodemailer@6.9.16")).default;
  const mailer = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") ?? "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: smtpUser, pass: smtpPass },
  });
  const from = Deno.env.get("SMTP_FROM") ?? `We The Free <${smtpUser}>`;
  const results = [];
  for (const d of due) {
    try {
      const m = build(d);
      await mailer.sendMail({ from, to: TO, ...m });
      if (d.demo_id)
        await supabase.rpc("demo_kit_mark_emailed", { p_id: d.demo_id });
      else
        await supabase.rpc("kit_mark_emailed", {
          p_team: d.team_id,
          p_locked_at: d.locked_at,
        });
      results.push({ team: d.community, sent: true });
    } catch (err) {
      results.push({
        team: d.community,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  for (const a of agreements) {
    try {
      await mailer.sendMail({ from, to: TO, ...buildAgreement(a) });
      await supabase.rpc("agreement_mark_emailed", { p_id: a.id });
      results.push({ team: a.community, agreement: true, sent: true });
    } catch (err) {
      results.push({
        team: a.community,
        agreement: true,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  for (const b of banks) {
    try {
      await mailer.sendMail({ from, to: TO, ...buildBank(b) });
      await supabase.rpc("bank_mark_emailed", {
        p_team: b.team_id,
        p_saved_at: b.saved_at,
      });
      results.push({ team: b.community, bank: true, sent: true });
    } catch (err) {
      results.push({
        team: b.community,
        bank: true,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return Response.json({ processed: results.length, results });
});
