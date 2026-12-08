"use client";

// My Desk assistant (Kai, 7 Dec 2026: "an ai assistant built into my desk
// that I can say, add a calendar event to book a call with someone").
// Type what you want → desk-assistant proposes it → a card to check and
// change → "Add to Google Calendar" opens Google Calendar with it filled in,
// ready to save. Nothing is created without that last click.
// Questions (Kai, 8 Dec 2026): "What's happening with Devin Campbell?" gets
// a short answer from the Hub with sources; when it asks the desk script to
// search all of Gmail, the card waits for that and answers again.

import { useEffect, useMemo, useRef, useState } from "react";
import { Lana } from "@/components/lana";
import { createClient } from "@/lib/supabase/client";

type Guest = { name: string; email?: string };
type Proposal = {
  kind: "event" | "answer";
  message: string;
  event?: {
    title: string;
    date: string;
    start?: string;
    minutes?: number;
    attendees?: Guest[];
    location?: string;
    details?: string;
  };
  next?: string[];
  sources?: { label: string; href?: string }[];
  lookup?: number | null;
  searching?: boolean;
  searched?: boolean;
};

const stamp = (d: string, t?: string) =>
  d.replaceAll("-", "") + (t ? `T${t.replace(":", "")}00` : "");

function addMinutes(date: string, start: string, minutes: number) {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = start.split(":").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d, h, mi + minutes));
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${x.getUTCFullYear()}-${p(x.getUTCMonth() + 1)}-${p(x.getUTCDate())}`,
    time: `${p(x.getUTCHours())}:${p(x.getUTCMinutes())}`,
  };
}

export function calendarLink(e: NonNullable<Proposal["event"]>, tz: string) {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title });
  if (e.start) {
    const end = addMinutes(e.date, e.start, e.minutes || 30);
    q.set("dates", `${stamp(e.date, e.start)}/${stamp(end.date, end.time)}`);
    q.set("ctz", tz);
  } else {
    const end = addMinutes(e.date, "00:00", 24 * 60);
    q.set("dates", `${stamp(e.date)}/${stamp(end.date)}`);
  }
  const emails = (e.attendees ?? []).map((a) => a.email).filter(Boolean);
  if (emails.length) q.set("add", emails.join(","));
  if (e.details) q.set("details", e.details);
  if (e.location) q.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const field =
  "w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm focus:border-navy/40 focus:outline-none";

export function DeskAssistant({ tz }: { tz: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<Proposal | null>(null);
  const [ev, setEv] = useState<Proposal["event"] | null>(null);
  const [guests, setGuests] = useState("");
  const [added, setAdded] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const [asked, setAsked] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [cheer, setCheer] = useState(false);

  // Wait for the desk script's Gmail search, then ask again with it.
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    let stop = false;
    const t = setInterval(async () => {
      if (stop) return;
      if (Date.now() - started > 180_000) {
        setSlow(true);
        clearInterval(t);
        return;
      }
      const { data } = await supabase
        .from("desk_lookups")
        .select("status")
        .eq("id", waiting)
        .maybeSingle();
      if (data && (data.status === "done" || data.status === "error")) {
        stop = true;
        clearInterval(t);
        setWaiting(null);
        ask(asked, waiting);
      }
    }, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  async function ask(what = text, lookup?: number) {
    if (!what.trim()) return;
    setBusy(true);
    setError("");
    setAdded(false);
    setSlow(false);
    if (!lookup) setWaiting(null);
    setAsked(what);
    const { data, error } = await supabase.functions.invoke("desk-assistant", {
      body: { text: what, tz, lookup },
    });
    setBusy(false);
    if (error || !data || data.error) {
      setError(data?.error || "The assistant couldn't answer just now.");
      return;
    }
    const p = data as Proposal;
    setAnswer(p);
    setCheer(true);
    setTimeout(() => setCheer(false), 2600);
    if (p.searching && p.lookup) setWaiting(p.lookup);
    setEv(p.kind === "event" && p.event ? p.event : null);
    setGuests(
      (p.event?.attendees ?? [])
        .map((a) => (a.email ? a.email : a.name))
        .join(", "),
    );
  }

  const finalEvent = ev && {
    ...ev,
    attendees: guests
      .split(/[,;]\s*/)
      .map((g) => g.trim())
      .filter((g) => /@/.test(g))
      .map((email) => ({ name: email, email })),
  };
  const missing = guests
    .split(/[,;]\s*/)
    .map((g) => g.trim())
    .filter((g) => g && !/@/.test(g));

  return (
    <div className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/5">
      <div className="flex items-center gap-3">
        <Lana
          size={72}
          mood={busy || waiting ? "thinking" : cheer ? "happy" : "idle"}
          className="shrink-0"
        />
        <div>
          <h2 className="font-bold">Ask Lana</h2>
          <p className="text-xs text-stone-500">
            Ask about someone (&ldquo;What&apos;s happening with Devin
            Campbell?&rdquo;) or set up a calendar event (&ldquo;Book a 30
            minute call with Neil on Thursday afternoon&rdquo;).
          </p>
        </div>
      </div>
      <div className="flex items-end gap-2">
        <textarea
          ref={box}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask();
            }
          }}
          rows={2}
          placeholder="What would you like?"
          className={`${field} resize-none`}
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => ask()}
          className="h-9 shrink-0 rounded-full bg-navy px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          {busy ? "Sniffing…" : "Go"}
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {answer && (
        <div className="space-y-3">
          {answer.message && (
            <p className="text-sm whitespace-pre-line text-stone-700">
              {answer.message}
            </p>
          )}
          {(answer.sources?.length ?? 0) > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-stone-400">From</span>
              {answer.sources!.map((s, i) =>
                s.href ? (
                  <a
                    key={i}
                    href={s.href}
                    target={s.href.startsWith("/") ? undefined : "_blank"}
                    rel="noreferrer"
                    className="max-w-[16rem] truncate rounded-full bg-stone-100 px-2 py-0.5 text-stone-600 hover:bg-navy/10 hover:text-navy"
                  >
                    {s.label}
                  </a>
                ) : (
                  <span
                    key={i}
                    className="max-w-[16rem] truncate rounded-full bg-stone-100 px-2 py-0.5 text-stone-600"
                  >
                    {s.label}
                  </span>
                ),
              )}
            </div>
          )}
          {waiting && !slow && (
            <p className="flex items-center gap-2 text-xs text-stone-500">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-500" />
              Searching all your Gmail too. The answer updates in a minute or
              two.
            </p>
          )}
          {slow && (
            <p className="text-xs text-amber-700">
              Your desk script hasn&apos;t picked up the Gmail search. Copy the
              new script from Setup and run start, then ask again.
            </p>
          )}
          {answer.searched && (
            <p className="text-[11px] text-stone-400">
              Includes a search of all your Gmail.
            </p>
          )}
          {ev && finalEvent && (
            <div className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
              <input
                aria-label="Title"
                value={ev.title}
                onChange={(e) => setEv({ ...ev, title: e.target.value })}
                className={`${field} font-semibold`}
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  aria-label="Date"
                  value={ev.date}
                  onChange={(e) => setEv({ ...ev, date: e.target.value })}
                  className={field}
                />
                <input
                  type="time"
                  aria-label="Start"
                  value={ev.start ?? ""}
                  onChange={(e) => setEv({ ...ev, start: e.target.value })}
                  className={field}
                />
                <select
                  aria-label="Length"
                  value={ev.minutes ?? 30}
                  onChange={(e) =>
                    setEv({ ...ev, minutes: Number(e.target.value) })
                  }
                  className={field}
                >
                  {[15, 30, 45, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m < 60 ? `${m} min` : `${m / 60} h`}
                    </option>
                  ))}
                  {ev.minutes &&
                    ![15, 30, 45, 60, 90, 120].includes(ev.minutes) && (
                      <option value={ev.minutes}>{ev.minutes} min</option>
                    )}
                </select>
              </div>
              <input
                aria-label="Guests"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                placeholder="Guests' emails, comma between"
                className={field}
              />
              {missing.length > 0 && (
                <p className="text-xs text-amber-700">
                  No email for {missing.join(", ")}. Add it or they won&apos;t
                  get an invite.
                </p>
              )}
              <textarea
                aria-label="Notes"
                value={ev.details ?? ""}
                onChange={(e) => setEv({ ...ev, details: e.target.value })}
                rows={2}
                placeholder="Notes (optional)"
                className={`${field} resize-none`}
              />
              <div className="flex items-center gap-3">
                <a
                  href={calendarLink(finalEvent, tz)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setAdded(true)}
                  className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-white hover:bg-pink/90"
                >
                  Add to Google Calendar
                </a>
                <span className="text-[11px] text-stone-500">
                  {added
                    ? "Press Save in Google Calendar to finish."
                    : "Opens it filled in, ready to save."}
                </span>
              </div>
            </div>
          )}
          {(answer.next?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {answer.next!.slice(0, 2).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setText(n);
                    box.current?.focus();
                  }}
                  className="rounded-full border border-stone-200 px-3 py-1 text-xs text-stone-600 hover:border-navy hover:text-navy"
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
