"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// V-Card in Google Wallet (Kai, 6 Dec 2026): the function makes the
// person's pass and returns Google's "Save to Google Wallet" link.
export function VCardWallet({ className = "" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // Hidden until Google Wallet is set up (the function's secrets are in).
  useEffect(() => {
    let live = true;
    createClient()
      .functions.invoke("vcard-wallet", { body: { check: true } })
      .then(({ data }) => {
        if (live && data?.ready) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  async function add() {
    setBusy(true);
    setNote(null);
    const { data, error } = await createClient().functions.invoke(
      "vcard-wallet",
      { body: {} },
    );
    setBusy(false);
    if (data?.url) {
      window.location.href = data.url;
      return;
    }
    setNote(
      data?.error === "not_ready"
        ? "Google Wallet isn't switched on yet. Check back soon."
        : "Couldn't make your card just now. Try again in a minute.",
    );
    if (error || data?.error) console.error(error ?? data?.error);
  }

  if (!ready) return null;
  return (
    <div
      className={`rounded-2xl bg-navy p-4 text-white shadow-sm ${className}`}
    >
      <p className="font-semibold">
        <span className="mr-1.5">💳</span>Your V-Card
      </p>
      <p className="mt-1 text-sm text-white/75">
        Show it when you pay at a partner shop, and part of what you spend goes
        to We The Free.
      </p>
      <button
        type="button"
        onClick={add}
        disabled={busy}
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-black px-4 py-2 text-sm font-medium text-white ring-1 ring-white/30 hover:bg-stone-900 disabled:opacity-60"
      >
        <WalletIcon />
        {busy ? "Making your card…" : "Add to Google Wallet"}
      </button>
      {note && <p className="mt-2 text-sm text-yellow">{note}</p>}
    </div>
  );
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="3" fill="#fff" />
      <path d="M3 9h18" stroke="#4285f4" strokeWidth="2" />
      <path d="M3 12h18" stroke="#34a853" strokeWidth="2" />
      <path d="M3 15h18" stroke="#fbbc04" strokeWidth="2" />
      <circle cx="17" cy="16" r="1.4" fill="#ea4335" />
    </svg>
  );
}
