"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Replies that haven't gone yet: waiting for the desk script, or failed.
// A failed one stays here (with its words) until it's sent or put away
// (Kai, 7 Dec 2026: a reply to Neil failed and the email quietly vanished).
export type OutboxItem = {
  id: number;
  mode: string;
  subject: string | null;
  fromName: string | null;
  to: string | null;
  body: string;
  cc: string | null;
  error: string | null;
  createdAt: string;
};

export function FailedSends({ items }: { items: OutboxItem[] }) {
  if (!items.length) return null;
  return (
    <section
      aria-label="Replies not sent yet"
      className="flex shrink-0 flex-col gap-2"
    >
      {items.map((it) => (
        <OutboxRow key={it.id} item={it} />
      ))}
    </section>
  );
}

function OutboxRow({ item }: { item: OutboxItem }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(item.body);
  const [cc, setCc] = useState(item.cc ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const failed = !!item.error;
  const who =
    item.mode === "forward"
      ? `Your forward${item.to ? ` to ${item.to}` : ""}`
      : `Your reply${item.fromName ? ` to ${item.fromName}` : ""}`;

  const retry = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc("desk_outbox_retry", {
      p_id: item.id,
      p_body: body,
      p_cc: cc,
    });
    setBusy(false);
    if (error) setErr(error.message);
    else {
      setOpen(false);
      router.refresh();
    }
  };
  const dismiss = async () => {
    setBusy(true);
    await supabase.rpc("desk_outbox_dismiss", { p_id: item.id });
    setBusy(false);
    router.refresh();
  };

  return (
    <div
      className={`rounded-xl border px-4 py-2.5 text-sm shadow-sm ${
        failed ? "border-red-300 bg-red-50" : "border-stone-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-navy">
          {failed ? `${who} didn't send` : `${who} is waiting to send`}
        </span>
        {item.subject && (
          <span className="min-w-0 truncate text-stone-600">
            {item.subject}
          </span>
        )}
        {failed && (
          <span className="text-red-700">Gmail said: {item.error}</span>
        )}
        {failed && (
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="rounded-lg bg-navy px-3 py-1 text-xs font-semibold text-white"
            >
              {open ? "Close" : "Edit and send again"}
            </button>
            <button
              type="button"
              onClick={dismiss}
              disabled={busy}
              className="text-xs text-stone-500 hover:text-stone-800"
            >
              Dismiss
            </button>
          </span>
        )}
      </div>
      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs text-stone-600">
            CC
            <input
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              className="flex-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-sm"
            />
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            className="w-full rounded-md border border-stone-300 bg-white p-2 text-sm"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={retry}
              disabled={busy || !body.trim()}
              className="rounded-lg bg-pink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send again"}
            </button>
            {err && <span className="text-xs text-red-700">{err}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function WrongAccount({
  account,
  home,
}: {
  account: string;
  home: string | null;
}) {
  return (
    <div className="shrink-0 rounded-xl bg-red-100 px-4 py-2 text-sm text-red-900">
      <span className="font-semibold">
        A copy of your desk script is running in {account}
        {home ? `, not ${home}` : ""}.
      </span>{" "}
      It can&apos;t send anything or change your desk. Sign in to
      script.google.com as {account} and delete that project
      {home ? `, then keep the one in ${home}` : ""}.
    </div>
  );
}
