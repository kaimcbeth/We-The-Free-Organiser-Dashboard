"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/sheet";
import { QrCode } from "@/components/qr-code";
import { createClient } from "@/lib/supabase/client";

// "Photos from my phone" (Kai, 8 Dec 2026: "make photos on my phone that I
// take at the times an event is on automatically go in the hub", then
// "without autosync … build it"): the Hub Photos Android app (android/ in the
// repo, built by .github/workflows/android-app.yml) is linked to this account
// with a code (0296), and adds camera photos taken during the person's events
// straight to the event.
export const APK_URL =
  "https://github.com/kaimcbeth/We-The-Free-Organiser-Dashboard/releases/latest/download/hub-photos.apk";

type Status = {
  device: {
    token: string;
    created_at: string;
    last_seen_at: string | null;
    device_name: string | null;
    app_version: string | null;
    uploads: number;
  } | null;
  recent: { id: string; title: string; starts_at: string; photos: number }[];
  upcoming: { title: string; community: string; starts_at: string }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const h = Math.round(mins / 60);
  if (h < 36) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return when(iso);
}

export const appLink = (token: string) => `movementhub://link?token=${token}`;

export function PhoneSyncButton({
  className = "rounded-xl px-3 py-1.5 text-sm font-semibold text-navy ring-1 ring-navy/20 hover:bg-navy/5",
}: {
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  // The app's "Open the Hub" goes to /resources#phone-photos.
  useEffect(() => {
    if (window.location.hash !== "#phone-photos") return;
    const t = setTimeout(() => setOpen(true), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <button
        type="button"
        id="phone-photos"
        onClick={() => setOpen(true)}
        className={className}
      >
        Photos from my phone
      </button>
      {open && (
        <Sheet title="Photos from my phone" onClose={() => setOpen(false)}>
          <PhoneSync />
        </Sheet>
      )}
    </>
  );
}

function PhoneSync() {
  const [status, setStatus] = useState<Status | null | undefined>(undefined);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [android] = useState(
    () =>
      typeof navigator !== "undefined" && /android/i.test(navigator.userAgent),
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    async function load() {
      const { data, error } = await createClient().rpc("phone_sync_status");
      if (!live) return;
      setStatus(error ? null : ((data as Status) ?? null));
    }
    load();
    const t = setInterval(load, 15000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  async function connect() {
    setBusy(true);
    setNote("");
    const { data, error } = await createClient().rpc("create_phone_sync");
    setBusy(false);
    if (error || !data) return setNote("Couldn't make a code. Try again?");
    setToken(data as string);
  }

  async function stop() {
    if (!window.confirm("Disconnect your phone? It will stop adding photos."))
      return;
    setBusy(true);
    await createClient().rpc("stop_phone_sync");
    setBusy(false);
    setToken(null);
    setStatus((s) => (s ? { ...s, device: null } : s));
    setNote("Disconnected. Your phone won't add any more photos.");
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this code:", code);
    }
  }

  if (status === undefined)
    return <p className="text-sm text-stone-500">Loading…</p>;
  if (status === null)
    return (
      <p className="text-sm text-stone-600">
        This isn&apos;t switched on yet. It needs a database update first.
      </p>
    );

  const device = status.device;
  const seen = device?.last_seen_at;
  // A code that hasn't been used yet (made just now, or made earlier and the app never checked in).
  const code = token ?? (device && !seen ? device.token : null);

  return (
    <div className="space-y-5 text-sm text-stone-700">
      <p>
        Photos you take on your Android phone during your events go straight
        into that event&apos;s photos: from 1 hour before it starts until 1 hour
        after it ends. Other photos stay on your phone.
      </p>

      {device && seen && !token ? (
        <div className="space-y-3 rounded-2xl bg-navy px-4 py-3 text-white">
          <p className="font-semibold">
            Connected{device.device_name ? `: ${device.device_name}` : ""}
          </p>
          <p className="text-white/80">
            Last checked in {ago(seen)} · {device.uploads} photo
            {device.uploads === 1 ? "" : "s"} added
            {device.app_version ? ` · app ${device.app_version}` : ""}
          </p>
        </div>
      ) : (
        <ol className="space-y-4">
          <li className="space-y-2">
            <p className="font-semibold text-navy">
              1. Install the Hub Photos app on your phone
            </p>
            <a
              href={APK_URL}
              className="block w-full rounded-xl bg-navy px-4 py-2.5 text-center font-semibold text-white"
            >
              Download the app
            </a>
            <p className="text-xs text-stone-500">
              Android only. Open the download on your phone. It will ask you to
              allow installs from your browser once: say yes, then Install.
            </p>
          </li>
          <li className="space-y-2">
            <p className="font-semibold text-navy">2. Connect it to the Hub</p>
            {!code ? (
              <button
                type="button"
                disabled={busy}
                onClick={connect}
                className="w-full rounded-xl bg-pink px-4 py-2.5 font-semibold text-navy hover:bg-pink-strong disabled:opacity-50"
              >
                {device ? "Make a new connect code" : "Connect this phone"}
              </button>
            ) : android ? (
              <a
                href={appLink(code)}
                className="block w-full rounded-xl bg-pink px-4 py-2.5 text-center font-semibold text-navy"
              >
                Open Hub Photos and connect
              </a>
            ) : (
              <div className="space-y-2">
                <p>Scan this with your phone&apos;s camera:</p>
                <QrCode
                  value={`${window.location.origin}/phone-link#${code}`}
                  label="Scan to connect Hub Photos"
                />
              </div>
            )}
            {code && (
              <p className="text-xs text-stone-500">
                Or type this code into the app:{" "}
                <button
                  type="button"
                  onClick={() => copy(code)}
                  className="select-all break-all font-mono text-navy underline decoration-dotted"
                >
                  {code}
                </button>
                {copied ? " · copied" : ""}
              </p>
            )}
          </li>
          <li className="space-y-1">
            <p className="font-semibold text-navy">3. Let it see your photos</p>
            <p>
              When the app asks, pick <b>Allow all</b>. Then, so your Samsung
              doesn&apos;t put it to sleep: in the app tap <b>Open App info</b>,
              then <b>Battery</b>, then <b>Unrestricted</b>.
            </p>
          </li>
        </ol>
      )}

      {status.recent.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-pink-strong">
            Added lately
          </p>
          <ul className="space-y-1">
            {status.recent.map((r) => (
              <li key={r.id}>
                <a
                  href={`/events/${r.id}`}
                  className="text-navy hover:underline"
                >
                  {r.title}
                </a>{" "}
                <span className="text-stone-500">
                  · {r.photos} photo{r.photos === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {status.upcoming.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-pink-strong">
            Coming up
          </p>
          <ul className="space-y-1">
            {status.upcoming.map((u, i) => (
              <li key={i}>
                <span className="text-navy">{u.title}</span>{" "}
                <span className="text-stone-500">
                  · {when(u.starts_at)} · {u.community}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-stone-500">
            Your community&apos;s events, plus any you&apos;ve said you&apos;re
            going to or checked in at.
          </p>
        </div>
      )}

      {note && <p className="text-stone-600">{note}</p>}

      {device && (
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          {seen && !token ? (
            <button
              type="button"
              disabled={busy}
              onClick={connect}
              className="text-navy hover:underline disabled:opacity-50"
            >
              Connect a different phone
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={busy}
            onClick={stop}
            className="text-red-700 hover:underline disabled:opacity-50"
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
