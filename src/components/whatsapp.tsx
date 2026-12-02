"use client";

import { useEffect, useState, useTransition } from "react";
import { setTeamWhatsapp } from "@/app/actions";
import { ShareLink } from "@/components/share-link";
import { inputClass } from "@/components/form";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/sheet";
import { BEST_CONTACT } from "@/lib/contact";

export function WhatsAppIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" />
    </svg>
  );
}

// Big green "Join our WhatsApp community" button for members. With `hideOnceJoined`
// it goes away once they've tapped it (or say they've already joined): we
// can't see who's in the group, so tapping the link counts as joining.
export function WhatsAppJoin({
  url,
  hideOnceJoined = false,
  guidelines = false,
}: {
  url: string;
  hideOnceJoined?: boolean;
  // Go to the guidelines + join page (/me/whatsapp) instead of straight to
  // WhatsApp; joining is counted there.
  guidelines?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  const joined = () => {
    if (!hideOnceJoined) return;
    createClient()
      .rpc("mark_whatsapp_joined")
      .then(() => {});
  };
  if (hidden) return null;
  const card = (
    <a
      href={guidelines ? "/me/whatsapp" : url}
      target={guidelines ? undefined : "_blank"}
      rel="noopener noreferrer"
      onClick={() => {
        if (guidelines) return;
        joined();
        // Leave it on screen while they're off in WhatsApp; gone next visit.
      }}
      className="flex items-center gap-3 rounded-2xl bg-[#25D366] px-4 py-3.5 font-semibold text-navy shadow-sm hover:brightness-95"
    >
      <WhatsAppIcon className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1">
        Join our WhatsApp community
        <span className="block text-sm font-normal text-navy/75">
          Event updates and chat with the community
        </span>
      </span>
      <span aria-hidden>{guidelines ? "→" : "↗"}</span>
    </a>
  );
  if (!hideOnceJoined) return card;
  return (
    <div>
      {card}
      <button
        type="button"
        onClick={() => {
          joined();
          setHidden(true);
        }}
        className="mt-1.5 text-xs text-stone-400 hover:text-navy hover:underline"
      >
        Already joined? Hide this
      </button>
    </div>
  );
}

// The guidelines page's buttons (Kai, 4 Nov 2026): tick "I agree" first,
// then "Join the group" opens the group and counts as joined, so the
// top-bar "Join WhatsApp" goes away.
export function WhatsAppAgree({
  url,
  preview = false,
  guest = false,
}: {
  url: string;
  preview?: boolean; // God Mode preview: don't mark joined
  guest?: boolean; // public page (no account): nothing to mark or hide
}) {
  const [agreed, setAgreed] = useState(false);
  const [done, setDone] = useState(false);
  // Join opens the add-your-name pop-up first; its button opens the chat
  // (Kai, 3 Dec 2026: "a much more in your face popup").
  const [nameStep, setNameStep] = useState(false);
  const mark = () => {
    if (preview || guest) return;
    createClient()
      .rpc("mark_whatsapp_joined")
      .then(() => {});
  };
  const look =
    "flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 font-semibold shadow-sm";
  return (
    <div className="mt-6">
      <label className="mb-3 flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-4 text-sm text-stone-700 shadow-sm ring-1 ring-black/5">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[#25D366]"
        />
        <span>
          I&apos;ve read the community guidelines and agree to follow them.
        </span>
      </label>
      {agreed ? (
        <button
          type="button"
          onClick={() => setNameStep(true)}
          className={`${look} bg-[#25D366] text-navy hover:brightness-95`}
        >
          <WhatsAppIcon className="h-6 w-6 shrink-0" />
          Join the group
        </button>
      ) : (
        <button
          type="button"
          disabled
          className={`${look} cursor-not-allowed bg-stone-200 text-stone-400 shadow-none`}
        >
          <WhatsAppIcon className="h-6 w-6 shrink-0" />
          Join the group
        </button>
      )}
      {nameStep && (
        <AddYourName
          url={url}
          onJoin={() => {
            mark();
            setDone(true);
            setNameStep(false);
          }}
          onClose={() => setNameStep(false)}
        />
      )}
      {done ? (
        <p className="mt-2 text-center text-sm text-stone-500">
          Welcome! See you in the chat.
        </p>
      ) : guest ? null : (
        <button
          type="button"
          onClick={() => {
            mark();
            setDone(true);
          }}
          className="mx-auto mt-2 block text-xs text-stone-400 hover:text-navy hover:underline"
        >
          Already in the group? Hide the button
        </button>
      )}
    </div>
  );
}

// The big "add your name" pop-up between Join the group and the chat.
function AddYourName({
  url,
  onJoin,
  onClose,
}: {
  url: string;
  onJoin: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const steps: [string, string][] = [
    [
      "Open WhatsApp Settings",
      "iPhone: Settings at the bottom. Android: ⋮ at the top, then Settings.",
    ],
    ["Tap your profile", "Your photo at the top of Settings."],
    ["Tap Name and type it in", "Your first name is perfect."],
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add your name on WhatsApp"
    >
      <div className="wa-name-pop relative w-full max-w-md overflow-hidden rounded-3xl bg-white text-navy shadow-2xl">
        <div className="bg-[#25D366] px-6 pb-6 pt-7 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-navy/70">
            One quick thing first
          </p>
          <h2 className="mt-2 text-3xl font-black leading-tight">
            Add your name on WhatsApp
          </h2>
          <p className="mt-2 text-base font-medium">
            Otherwise everyone in the chat just sees your phone number.
          </p>
          <div className="mx-auto mt-4 grid max-w-xs gap-2 text-left text-sm">
            <div className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 text-stone-500">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-stone-300 text-xs font-bold text-white">
                ?
              </span>
              <span className="line-through">~ +61 4•• ••• •••</span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 font-semibold shadow">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-pink text-xs font-bold text-navy">
                A
              </span>
              Alex
              <span className="ml-auto text-[#128C7E]">✓</span>
            </div>
          </div>
        </div>
        <ol className="space-y-3 px-6 py-5">
          {steps.map(([title, line], n) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-white">
                {n + 1}
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-stone-600">{line}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="px-6 pb-6">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onJoin}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] px-4 py-4 text-lg font-bold text-navy shadow-sm hover:brightness-95"
          >
            <WhatsAppIcon className="h-6 w-6 shrink-0" />
            Got it, take me to the chat
          </a>
          <button
            type="button"
            onClick={onClose}
            className="mx-auto mt-3 block text-sm text-stone-500 hover:text-navy hover:underline"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

// Organiser view: QR to show newcomers, plus changing the link.
export function WhatsAppShare({
  initial,
  onChange,
  slug,
}: {
  initial: string | null;
  onChange?: (url: string | null) => void;
  // Kai, 2 Dec 2026: share the joining page (welcome + guidelines), not the
  // bare chat link, when the community's slug is known.
  slug?: string | null;
}) {
  const [url, setUrl] = useState(initial);
  const [editing, setEditing] = useState(!initial);
  const [draft, setDraft] = useState(initial ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="space-y-4">
      {url && !editing && (
        <>
          <p className="text-sm text-stone-600">
            {slug
              ? "Show this to newcomers. It opens a short welcome and the community guidelines, then the button to join the WhatsApp community. No account needed."
              : "Show this to newcomers so they can join the WhatsApp community."}
          </p>
          <ShareLink
            url={slug ? joinPageUrl(slug) : url}
            title="We The Free WhatsApp"
            text="Join the We The Free WhatsApp community:"
            qrLabel="WhatsApp community QR code"
          />
          {slug ? (
            <p className="break-all text-center text-xs text-stone-400">
              Chat link: {url} ·{" "}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="hover:text-navy hover:underline"
              >
                Change
              </button>
            </p>
          ) : (
            <button
              onClick={() => setEditing(true)}
              className="w-full rounded-xl px-4 py-2 text-sm font-medium text-stone-600 hover:bg-black/5"
            >
              Change link
            </button>
          )}
        </>
      )}
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await setTeamWhatsapp(draft);
              if (r.error) setError(r.error);
              else {
                setError("");
                setUrl(r.url ?? null);
                onChange?.(r.url ?? null);
                setEditing(!r.url);
              }
            });
          }}
          className="space-y-2"
        >
          <label htmlFor="wa" className="text-sm font-medium">
            WhatsApp invite link
          </label>
          <input
            id="wa"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="https://chat.whatsapp.com/…"
            className={inputClass}
          />
          <p className="text-xs text-stone-500">
            In WhatsApp: open the community → Invite via link → Copy. If you
            ever tap “Reset link” there, paste the new one here.
          </p>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="flex-1 rounded-xl bg-pink px-4 py-2.5 font-semibold text-navy hover:bg-pink-strong disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save link"}
            </button>
            {url && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl px-4 py-2.5 text-stone-600 hover:bg-black/5"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

// The public joining page: welcome, guidelines, then the chat link.
export function joinPageUrl(slug: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/share/${encodeURIComponent(slug)}/whatsapp`;
}

// The ready-to-paste invite (Kai, 2 Dec 2026: "a whatsapp chat invite share
// as a resource for organisers"), with the ask to set a name on WhatsApp so
// people show up as more than a phone number.
export function inviteMessage(url: string, community: string | null) {
  // url: the joining page (welcome + guidelines), else the chat link.
  const name = community ? `We The Free ${community}` : "We The Free";
  return [
    `Hey! 👋 Here's the link to join the ${name} WhatsApp community (it starts with a quick welcome and our community guidelines):`,
    url,
    "",
    "Once you're in, please add your name to your WhatsApp profile so we know who you are, not just your number (Settings → tap your profile → Name).",
    "",
    "Then come say hi 🌱",
  ].join("\n");
}

// Resources card button → QR code, link, the invite message and changing
// the link, in one sheet.
export function WhatsAppInvite({
  initial,
  community,
  slug,
  className,
  children,
}: {
  initial: string | null;
  community: string | null;
  slug?: string | null;
  className: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(initial);
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const message =
    edited ??
    (url ? inviteMessage(slug ? joinPageUrl(slug) : url, community) : "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this message:", message);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && (
        <Sheet title="WhatsApp chat invite" onClose={() => setOpen(false)}>
          <WhatsAppShare
            initial={url}
            slug={slug}
            onChange={(u) => {
              setUrl(u);
              setEdited(null);
            }}
          />
          {url && (
            <div className="mt-6 border-t border-stone-200 pt-4">
              <div className="mb-1 flex items-center justify-between">
                <p className="text-sm font-semibold text-navy">
                  Invite message
                </p>
                {edited !== null && (
                  <button
                    type="button"
                    onClick={() => setEdited(null)}
                    className="text-xs text-stone-500 hover:underline"
                  >
                    Put the original words back
                  </button>
                )}
              </div>
              <p className="mb-2 text-xs text-stone-500">
                Paste it into a chat or DM. It asks people to add their name on
                WhatsApp so they don&apos;t show up as just a number.
              </p>
              <textarea
                value={message}
                onChange={(e) => setEdited(e.target.value)}
                rows={10}
                className={inputClass}
              />
              <button
                type="button"
                onClick={copy}
                className="mt-2 w-full rounded-xl bg-pink px-4 py-2.5 text-sm font-semibold text-navy hover:bg-pink-strong"
              >
                {copied ? "Copied" : "Copy message"}
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

// Public joining page (Kai, 2 Dec 2026: "basic entry of name before getting
// to the invite link (same details as if attending an event)"): the same
// newcomer details as check-in, saved by whatsapp_signup, which hands back
// the chat link. Kept on this device so a second visit skips the form.
const GUEST_FOUND: { id: string; label: string }[] = [
  { id: "person", label: "Someone I know" },
  { id: "outreach", label: "Saw you doing outreach" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "event_listing", label: "An event listing (Meetup, Eventbrite…)" },
  { id: "website", label: "The We The Free website" },
  { id: "other", label: "Something else" },
];

export function GuestJoin({ slug }: { slug: string }) {
  const key = `wtf-wa-signup-${slug}`;
  const [url, setUrl] = useState<string | null>(() => {
    try {
      return typeof window === "undefined"
        ? null
        : window.localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [best, setBest] = useState("whatsapp");
  const [contact, setContact] = useState("");
  const [found, setFound] = useState("");
  const [note, setNote] = useState("");
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const how = BEST_CONTACT.find((c) => c.id === best) ?? BEST_CONTACT[0];

  if (url) return <WhatsAppAgree url={url} guest />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!first.trim() || !last.trim() || !contact.trim()) {
      setError("Please fill in your name and how to reach you.");
      return;
    }
    setBusy(true);
    setError("");
    const { data, error } = await createClient().rpc("whatsapp_signup", {
      p_slug: slug,
      p_first: first,
      p_last: last,
      p_best_contact: best,
      p_contact: contact,
      p_found_via: found || null,
      p_note: found === "person" || found === "other" ? note : null,
      p_new_to_activism: fresh,
    });
    setBusy(false);
    const link = (data as { url?: string } | null)?.url;
    if (error || !link) {
      setError(
        error?.message?.match(/look right|fill in/)
          ? error.message + "."
          : "That didn't go through. Please try again.",
      );
      return;
    }
    try {
      window.localStorage.setItem(key, link);
    } catch {}
    setUrl(link);
  }

  const label = "mb-1 block text-sm font-medium text-navy";
  return (
    <form
      onSubmit={submit}
      className="mt-6 space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5"
    >
      <div>
        <h2 className="font-semibold text-navy">A bit about you</h2>
        <p className="text-sm text-stone-500">
          So the organisers know who&apos;s joining.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={label}>First name</span>
          <input
            required
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            autoComplete="given-name"
            className={inputClass}
          />
        </label>
        <label>
          <span className={label}>Last name</span>
          <input
            required
            value={last}
            onChange={(e) => setLast(e.target.value)}
            autoComplete="family-name"
            className={inputClass}
          />
        </label>
      </div>
      <div>
        <span className={label}>Best way to reach you</span>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <select
            value={best}
            onChange={(e) => {
              setBest(e.target.value);
              setContact("");
            }}
            className={inputClass}
            aria-label="Best way to reach you"
          >
            {BEST_CONTACT.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            required
            type={how.input}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={how.placeholder}
            autoComplete={
              how.input === "tel"
                ? "tel"
                : how.input === "email"
                  ? "email"
                  : "off"
            }
            className={inputClass}
            aria-label={how.placeholder}
          />
        </div>
      </div>
      <label className="block">
        <span className={label}>
          How did you find us?{" "}
          <span className="font-normal text-stone-400">(optional)</span>
        </span>
        <select
          value={found}
          onChange={(e) => setFound(e.target.value)}
          className={inputClass}
        >
          <option value="">Choose one</option>
          {GUEST_FOUND.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      {(found === "person" || found === "other") && (
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={100}
          placeholder={found === "person" ? "Who?" : "Tell us more"}
          className={inputClass}
        />
      )}
      <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={fresh}
          onChange={(e) => setFresh(e.target.checked)}
          className="h-4 w-4 accent-[#25D366]"
        />
        I&apos;m new to animal rights activism
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-2xl bg-navy px-4 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-60"
      >
        {busy ? "Saving…" : "Next"}
      </button>
    </form>
  );
}
