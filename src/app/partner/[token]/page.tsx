import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";

// V-Card partner shop connect page (Kai, 4 Dec 2026; 0274). No login: the
// link is the secret. The shop clicks Connect Lightspeed, approves read-only
// access on Lightspeed's own screen, and lands back here.
type Info = {
  name: string;
  percent: number;
  customer_code: string;
  connected: boolean;
  customer_found: boolean;
  domain_prefix: string | null;
  error: string | null;
  debit_label?: string | null;
};

export default async function PartnerPage({
  params,
  searchParams,
}: PageProps<"/partner/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("vcard_connect_info", {
    p_token: token,
  });
  const info = data as Info | null;
  if (!info)
    return (
      <AttendeeShell>
        <h1 className="text-3xl font-semibold tracking-tight">
          Link not found
        </h1>
        <p className="mt-2 text-stone-600">
          This connect link isn&apos;t active. Ask We The Free for a new one.
        </p>
      </AttendeeShell>
    );

  const connectUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/vcard-lightspeed?start=${encodeURIComponent(token)}`;
  const pct = Number(info.percent).toString();
  const debitUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/vcard-lightspeed?debit=${encodeURIComponent(token)}`;
  const problem =
    sp.error === "declined"
      ? "Lightspeed wasn't connected (the request was cancelled). You can try again below."
      : sp.error === "failed"
        ? "Something went wrong connecting to Lightspeed. Please try again, or let us know."
        : sp.error === "not_ready"
          ? "We're still finishing the Lightspeed setup on our side. We'll let you know when it's ready."
          : sp.error === "debit_not_ready"
            ? "Direct debit isn't switched on yet. We'll let you know when it is."
            : null;

  return (
    <AttendeeShell>
      <h1 className="text-3xl font-semibold tracking-tight">
        V-Card partner: {info.name}
      </h1>

      {sp.debit === "done" && (
        <p className="mt-4 rounded-2xl bg-cyan/20 px-4 py-3 font-semibold text-navy">
          {info.debit_label
            ? `Direct debit set up from ${info.debit_label} ✓`
            : "Thanks! Your direct debit is being set up."}
        </p>
      )}

      {info.connected ? (
        <div className="mt-5 rounded-2xl bg-navy p-5 text-white">
          <p className="text-lg font-semibold">
            Connected to Lightspeed <span className="text-cyan">✓</span>
          </p>
          <p className="mt-1 text-sm text-white/80">
            {info.domain_prefix
              ? `${info.domain_prefix}.retail.lightspeed.app`
              : "Your store"}{" "}
            is linked. On the 1st of each month we&apos;ll email you what V-Card
            members spent last month and the {pct}% donation, with a link to pay
            (or it&apos;s taken by direct debit, if you set that up below).
          </p>
          {!info.customer_found && (
            <p className="mt-3 rounded-xl bg-yellow/90 px-3 py-2 text-sm text-navy">
              One more step: we couldn&apos;t find a customer with the code{" "}
              <b>{info.customer_code}</b>. In Lightspeed, add a customer called
              &ldquo;We The Free V-Card&rdquo; and put {info.customer_code} in
              its customer code field. We&apos;ll find it automatically.
            </p>
          )}
        </div>
      ) : null}

      {(info.connected || info.debit_label || sp.debit === "done") && (
        <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-5">
          <p className="font-semibold text-navy">
            Pay automatically (optional)
          </p>
          {problem && (
            <p className="mt-2 rounded-xl bg-pink/10 px-3 py-2 text-sm text-navy">
              {problem}
            </p>
          )}
          {info.debit_label ? (
            <p className="mt-1 text-sm text-stone-600">
              Direct debit is set up from <b>{info.debit_label}</b>{" "}
              <span className="text-cyan-700">✓</span>. Each month&apos;s
              donation is taken a few days after your statement email. You can
              cancel any time by letting us know.
            </p>
          ) : sp.debit === "done" ? (
            <p className="mt-1 text-sm text-stone-600">
              Thanks! Your direct debit is being set up. It&apos;ll show here in
              a minute or two.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-stone-600">
                Rather not pay each month&apos;s invoice? Set up a direct debit
                once and we&apos;ll take the {pct}% donation automatically after
                each statement. You still get the email first, with the figures.
              </p>
              <a
                href={debitUrl}
                className="mt-3 inline-block rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"
              >
                Set up direct debit
              </a>
              <p className="mt-2 text-xs text-stone-500">
                Secured by Stripe. You&apos;ll need your BSB and account number.
              </p>
            </>
          )}
        </div>
      )}

      {info.connected ? null : (
        <>
          <p className="mt-2 text-stone-600">
            Thank you for supporting grassroots animal advocacy. Connecting your
            Lightspeed store means you never have to work out the monthly
            figure: we add up V-Card sales for you.
          </p>
          {problem && (
            <p className="mt-4 rounded-xl bg-pink/10 px-3 py-2 text-sm text-navy">
              {problem}
            </p>
          )}
          <ol className="mt-5 space-y-3 text-sm text-stone-700">
            <li>
              <b>1. Add the V-Card customer.</b> In Lightspeed, create a
              customer called &ldquo;We The Free V-Card&rdquo; with the customer
              code <b>{info.customer_code}</b>. At the till, tap Add customer,
              then scan the member&apos;s card.
            </li>
            <li>
              <b>2. Connect your store.</b> Click the button and approve on
              Lightspeed&apos;s screen. We only ask to <b>read</b> sales and
              customers. We can&apos;t change anything, see card details or take
              money.
            </li>
            <li>
              <b>3. That&apos;s it.</b> On the 1st of each month you get one
              email: what members spent last month (excluding GST) and the {pct}
              % donation, with a link to pay.
            </li>
          </ol>
          <a
            href={connectUrl}
            className="mt-6 inline-block rounded-full bg-pink px-6 py-3 font-semibold text-white"
          >
            Connect Lightspeed
          </a>
          <p className="mt-3 text-xs text-stone-500">
            You can disconnect any time from your Lightspeed settings, or just
            ask us to.
          </p>
        </>
      )}
    </AttendeeShell>
  );
}
