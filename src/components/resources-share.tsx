"use client";

import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { ShareLink } from "@/components/share-link";

// "Share resources" (Kai, 2 Dec 2026): a link (and QR code) to the
// community's public resources page, /share/<slug>, for people without an
// account. That page (and everything it links to on the Hub) invites them to
// create one.
export function ResourcesShare({
  slug,
  community,
  label = "Share resources",
  className = "text-sm font-medium text-pink-ink hover:underline",
}: {
  slug: string;
  community?: string | null;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const name = community ? `We The Free ${community}` : "We The Free";
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUrl(`${window.location.origin}/share/${encodeURIComponent(slug)}`);
          setOpen(true);
        }}
        className={className}
      >
        {label}
      </button>
      {open && (
        <Sheet title="Share resources" onClose={() => setOpen(false)}>
          <p className="mb-4 text-sm text-stone-600">
            Anyone can open these with no account: the welcome, upcoming events,
            the Outreach guide, the IBC Masterclass, legal and incident forms
            and mental health support. Each page also invites them to create an
            account.
          </p>
          <ShareLink
            url={url}
            title={`${name}: resources`}
            text={`Handy resources from ${name}`}
            qrLabel="QR code for our resources"
          />
        </Sheet>
      )}
    </>
  );
}
