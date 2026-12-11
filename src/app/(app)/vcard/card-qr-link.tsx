"use client";

// Where the big QR code on the V-Card's back goes (Kai, 9 Dec 2026; 0311).
// The card's QR holds the Hub's /v, which redirects to this link, so it can
// change without reprinting cards. The small till QR (WTF-VCARD) never changes.

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export const CARD_QR_URL = "https://we-the-free-labs.vercel.app/v";

type Link = { url: string; updated_at: string; updated_by_name: string | null };

export function CardQrLink() {
  const [link, setLink] = useState<Link | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .rpc("short_link_get", { p_slug: "vcard" })
      .then(({ data }) => {
        const l = data as Link | null;
        if (l) {
          setLink(l);
          setUrl(l.url);
        }
      });
  }, []);

  async function save() {
    setBusy(true);
    setNote(null);
    const { error } = await createClient().rpc("set_short_link", {
      p_slug: "vcard",
      p_url: url.trim(),
    });
    setBusy(false);
    if (error) {
      setNote(error.message);
      return;
    }
    setLink({
      url: url.trim(),
      updated_at: new Date().toISOString(),
      updated_by_name: "you",
    });
    setNote("Saved. Scans go there straight away.");
  }

  if (!link) return null;
  const changed = url.trim() !== link.url;
  return (
    <div className="rounded-2xl border bg-white p-4">
      <div className="font-semibold">Card QR code</div>
      <p className="mt-1 text-sm text-muted-foreground">
        The big QR code on the back of every V-Card opens{" "}
        <span className="font-medium text-foreground">
          we-the-free-labs.vercel.app/v
        </span>
        , which sends people to this link. Change it here any time, no
        reprinting needed.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm"
          placeholder="https://"
        />
        <button
          onClick={save}
          disabled={busy || !changed}
          className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>
          Changed{" "}
          {new Date(link.updated_at).toLocaleDateString("en-AU", {
            day: "numeric",
            month: "short",
          })}
          {link.updated_by_name ? ` by ${link.updated_by_name}` : ""}
        </span>
        <a href="/v" target="_blank" rel="noreferrer" className="underline">
          Test the QR link
        </a>
        {note && <span className="text-foreground">{note}</span>}
      </div>
    </div>
  );
}
