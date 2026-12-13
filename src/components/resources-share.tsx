"use client";

import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { ShareLink } from "@/components/share-link";

const LINK = "text-sm font-medium text-pink-ink hover:underline";

// A link (and QR code) to one of a community's public /share pages, for
// people without an account. Those pages invite them to create one.
function PublicShare({
  path,
  label,
  className,
  sheetTitle,
  blurb,
  title,
  text,
  qrLabel,
}: {
  path: string;
  label: string;
  className: string;
  sheetTitle: string;
  blurb: string;
  title: string;
  text: string;
  qrLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUrl(`${window.location.origin}${path}`);
          setOpen(true);
        }}
        className={className}
      >
        {label}
      </button>
      {open && (
        <Sheet title={sheetTitle} onClose={() => setOpen(false)}>
          <p className="mb-4 text-sm text-stone-600">{blurb}</p>
          <ShareLink url={url} title={title} text={text} qrLabel={qrLabel} />
        </Sheet>
      )}
    </>
  );
}

// "Share resources" (Kai, 2 Dec 2026): /share/<slug>.
export function ResourcesShare({
  slug,
  community,
  label = "Share resources",
  className = LINK,
}: {
  slug: string;
  community?: string | null;
  label?: string;
  className?: string;
}) {
  const name = community ? `We The Free ${community}` : "We The Free";
  return (
    <PublicShare
      path={`/share/${encodeURIComponent(slug)}`}
      label={label}
      className={className}
      sheetTitle="Share resources"
      blurb="Anyone can open these with no account: the welcome, upcoming events, the Outreach guide, the graphic maker, the IBC Masterclass, legal and incident forms and mental health support. Each page also invites them to create an account."
      title={`${name}: resources`}
      text={`Handy resources from ${name}`}
      qrLabel="QR code for our resources"
    />
  );
}

// "Share the graphic maker" (Kai, 2 Dec 2026): /share/<slug>/graphic.
export function GraphicMakerShare({
  slug,
  community,
  label = "Share the graphic maker",
  className = LINK,
}: {
  slug: string;
  community?: string | null;
  label?: string;
  className?: string;
}) {
  const name = community ? `We The Free ${community}` : "We The Free";
  return (
    <PublicShare
      path={`/share/${encodeURIComponent(slug)}/graphic`}
      label={label}
      className={className}
      sheetTitle="Share the graphic maker"
      blurb="Anyone can make a We The Free graphic for one of your upcoming events (or anything else) with no account, using their own photos. Nothing is saved, and the page invites them to create an account."
      title={`${name}: graphic maker`}
      text={`Make a graphic for ${name}`}
      qrLabel="QR code for the graphic maker"
    />
  );
}

// "Make a share link for those without an account" (Kai, 14 Dec 2026):
// /athletes is public, so activists can send it to anyone.
export function AthletesShare({
  label = "Share this feed",
  className = LINK,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <PublicShare
      path="/athletes"
      label={label}
      className={className}
      sheetTitle="Share the plant-based athletes"
      blurb="Anyone can scroll this with no account: send the link or let them scan the QR code. The page also invites them to create an account."
      title="Plant-based athletes"
      text="Top athletes, fuelled by plants. Have a scroll:"
      qrLabel="QR code for the plant-based athletes feed"
    />
  );
}
