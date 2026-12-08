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

type Turn = { q: string; a: Proposal | null; error?: string; pet?: boolean };

// Easter eggs (Kai, 8 Dec 2026): "treat" or "walk" gives zoomies, "Cliff"
// (the other dog) a sulk. A short message aimed at her ("want a treat?",
// "walkies!", "Cliff") gets a bark instead of an answer (Kai: "if treat is
// mentioned don't have actually reply"); anything longer or about work
// ("are the treats for Saturday ordered?") is still answered (Kai: "don't
// make it ignore genuine questions").
const TREAT = /\b(treats?|treaties|walks?|walkies|walky|walking)\b/i;
const CLIFF = /\bcliff\b/i;
const WORK =
  /\b(event|events|stall|prizes?|order(ed)?|buy|bought|budget|cost|price|donuts?|krispy|movie|challenge|saturday|sunday|monday|tuesday|wednesday|thursday|friday|tomorrow|today|email|chat|meeting|organisers?|members?|community|where|when|how much|how many)\b/i;
const WOOF = [
  "Woof!",
  "*happy wiggles*",
  "Woof woof!",
  "*spins in a circle*",
  "*tail goes everywhere*",
];
const HMPH = ["Hmph.", "*turns away*", "*grumbles*"];
function petTalk(q: string): "treat" | "cliff" | null {
  if (q.split(/\s+/).filter(Boolean).length > 6 || WORK.test(q)) return null;
  if (CLIFF.test(q)) return "cliff";
  if (TREAT.test(q)) return "treat";
  return null;
}

// Lana sits in the bottom-right corner of My Desk (Kai, 8 Dec 2026: "just
// have Lana in the bottom right corner and when you hover it says ask
// Lana"); clicking her opens a chat above her. It's a conversation (Kai:
// "more like a conversation with follow-up qs"): the last 6 turns go with
// each question, and each answer offers follow-ups to tap.
export function DeskAssistant({ tz }: { tz: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ev, setEv] = useState<Proposal["event"] | null>(null);
  const [guests, setGuests] = useState("");
  const [added, setAdded] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [cheer, setCheer] = useState(false);
  // Say "treat" or "walk" and she goes nuts for a few seconds (Kai, 8 Dec
  // 2026: "make lana jump around if you mention a treat or a walk").
  const [zoomies, setZoomies] = useState(false);
  // ...and mention Cliff (the other dog) and she sulks (Kai, same day).
  const [pout, setPout] = useState(false);
  const [hover, setHover] = useState(false);
  const last = turns[turns.length - 1];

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
        ask(undefined, waiting);
      }
    }, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, busy, open]);

  async function ask(what?: string, lookup?: number) {
    // lookup = the Gmail search finished: answer the last question again.
    const q = lookup ? (last?.q ?? "") : (what ?? text).trim();
    if (!q || busy) return;
    const cliff = !lookup && CLIFF.test(q);
    if (!lookup && !cliff && TREAT.test(q)) {
      setZoomies(true);
      setTimeout(() => setZoomies(false), 3200);
    }
    if (cliff) {
      setPout(true);
      setTimeout(() => setPout(false), 4000);
    }
    const pet = lookup ? null : petTalk(q);
    if (pet) {
      const pick = pet === "cliff" ? HMPH : WOOF;
      setText("");
      setTurns((ts) => [
        ...ts,
        {
          q,
          pet: true,
          a: {
            kind: "answer",
            message: pick[Math.floor(Math.random() * pick.length)],
          },
        },
      ]);
      return;
    }
    const earlier = (lookup ? turns.slice(0, -1) : turns)
      .filter((t) => t.a?.message && !t.pet)
      .slice(-6)
      .map((t) => ({ q: t.q, a: t.a!.message }));
    setBusy(true);
    setAdded(false);
    setSlow(false);
    if (!lookup) {
      setWaiting(null);
      setText("");
      setEv(null);
      setTurns((ts) => [...ts, { q, a: null }]);
    }
    const { data, error } = await supabase.functions.invoke("desk-assistant", {
      body: { text: q, tz, lookup, history: earlier },
    });
    setBusy(false);
    if (error || !data || data.error) {
      const msg = data?.error || "Lana couldn't answer just now.";
      setTurns((ts) =>
        ts.map((t, i) => (i === ts.length - 1 ? { ...t, error: msg } : t)),
      );
      return;
    }
    const p = data as Proposal;
    setTurns((ts) =>
      ts.map((t, i) => (i === ts.length - 1 ? { ...t, a: p, error: "" } : t)),
    );
    setCheer(true);
    setTimeout(() => setCheer(false), 2600);
    if (p.searching && p.lookup) setWaiting(p.lookup);
    setEv(p.kind === "event" && p.event ? p.event : null);
    setGuests(
      (p.event?.attendees ?? [])
        .map((a) => (a.email ? a.email : a.name))
        .join(", "),
    );
    box.current?.focus();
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
  // Hovering her sets her tail and ears going (Kai, 8 Dec 2026).
  const mood = pout
    ? "idle"
    : zoomies || hover
      ? "excited"
      : busy || waiting
        ? "thinking"
        : cheer
          ? "happy"
          : "idle";

  return (
    <div
      className="fixed right-3 bottom-3 z-[70] flex flex-col items-end gap-1"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      {open && (
        <div className="relative mr-6 flex max-h-[calc(100vh-9rem)] w-[min(26rem,calc(100vw-1.5rem))] flex-col rounded-2xl bg-white shadow-2xl ring-1 ring-black/10">
          <span
            aria-hidden
            className="absolute right-6 -bottom-1.5 h-3 w-3 rotate-45 bg-white shadow-[2px_2px_0_0_rgba(0,0,0,0.06)]"
          />
          <div className="flex items-center gap-2 border-b border-stone-100 px-4 py-2.5">
            <h2 className="text-sm font-bold">Lana</h2>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTurns([]);
                  setEv(null);
                  setWaiting(null);
                  setSlow(false);
                  box.current?.focus();
                }}
                className="text-[11px] text-stone-400 hover:text-navy hover:underline"
              >
                New chat
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="ml-auto rounded-full px-1.5 text-lg leading-none text-stone-400 hover:text-navy"
            >
              ×
            </button>
          </div>
          <div
            ref={scroller}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
          >
            {turns.length === 0 && (
              <p className="rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-stone-700">
                Hi! Ask me about someone (&ldquo;What&apos;s happening with
                Devin Campbell?&rdquo;) or to set up a calendar event
                (&ldquo;Book a 30 minute call with Neil on Thursday
                afternoon&rdquo;).
              </p>
            )}
            {turns.map((t, ti) => {
              const latest = ti === turns.length - 1;
              const a = t.a;
              return (
                <div key={ti} className="space-y-2">
                  <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-navy px-3 py-2 text-sm whitespace-pre-line text-white">
                    {t.q}
                  </p>
                  {t.error && <p className="text-sm text-red-700">{t.error}</p>}
                  {latest && busy && !a && (
                    <p className="w-fit rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-stone-500">
                      Sniffing around…
                    </p>
                  )}
                  {a && (
                    <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2">
                      {a.message && (
                        <p className="text-sm whitespace-pre-line text-stone-700">
                          {a.message}
                        </p>
                      )}
                      {(a.sources?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-stone-400">From</span>
                          {a.sources!.map((s, i) =>
                            s.href ? (
                              <a
                                key={i}
                                href={s.href}
                                target={
                                  s.href.startsWith("/") ? undefined : "_blank"
                                }
                                rel="noreferrer"
                                className="max-w-[14rem] truncate rounded-full bg-white px-2 py-0.5 text-stone-600 hover:bg-navy/10 hover:text-navy"
                              >
                                {s.label}
                              </a>
                            ) : (
                              <span
                                key={i}
                                className="max-w-[14rem] truncate rounded-full bg-white px-2 py-0.5 text-stone-600"
                              >
                                {s.label}
                              </span>
                            ),
                          )}
                        </div>
                      )}
                      {latest && waiting && !slow && (
                        <p className="flex items-center gap-2 text-xs text-stone-500">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-500" />
                          Searching all your Gmail too. The answer updates in a
                          minute or two.
                        </p>
                      )}
                      {latest && slow && (
                        <p className="text-xs text-amber-700">
                          Your desk script hasn&apos;t picked up the Gmail
                          search. Copy the new script from Setup and run start,
                          then ask again.
                        </p>
                      )}
                      {a.searched && (
                        <p className="text-[11px] text-stone-400">
                          Includes a search of all your Gmail.
                        </p>
                      )}
                    </div>
                  )}
                  {latest && (
                    <>
                      {ev && finalEvent && (
                        <div className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
                          <input
                            aria-label="Title"
                            value={ev.title}
                            onChange={(e) =>
                              setEv({ ...ev, title: e.target.value })
                            }
                            className={`${field} font-semibold`}
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="date"
                              aria-label="Date"
                              value={ev.date}
                              onChange={(e) =>
                                setEv({ ...ev, date: e.target.value })
                              }
                              className={field}
                            />
                            <input
                              type="time"
                              aria-label="Start"
                              value={ev.start ?? ""}
                              onChange={(e) =>
                                setEv({ ...ev, start: e.target.value })
                              }
                              className={field}
                            />
                            <select
                              aria-label="Length"
                              value={ev.minutes ?? 30}
                              onChange={(e) =>
                                setEv({
                                  ...ev,
                                  minutes: Number(e.target.value),
                                })
                              }
                              className={field}
                            >
                              {[15, 30, 45, 60, 90, 120].map((m) => (
                                <option key={m} value={m}>
                                  {m < 60 ? `${m} min` : `${m / 60} h`}
                                </option>
                              ))}
                              {ev.minutes &&
                                ![15, 30, 45, 60, 90, 120].includes(
                                  ev.minutes,
                                ) && (
                                  <option value={ev.minutes}>
                                    {ev.minutes} min
                                  </option>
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
                              No email for {missing.join(", ")}. Add it or they
                              won&apos;t get an invite.
                            </p>
                          )}
                          <textarea
                            aria-label="Notes"
                            value={ev.details ?? ""}
                            onChange={(e) =>
                              setEv({ ...ev, details: e.target.value })
                            }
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

                      {a && !busy && (a.next?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {a.next!.slice(0, 3).map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => ask(n)}
                              className="rounded-full border border-stone-200 bg-white px-3 py-1 text-left text-xs text-stone-600 hover:border-navy hover:text-navy"
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-end gap-2 border-t border-stone-100 px-3 py-2.5">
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
              rows={1}
              placeholder={turns.length ? "Ask a follow-up…" : "Ask Lana…"}
              className={`${field} max-h-32 resize-none`}
            />
            <button
              type="button"
              disabled={busy || !text.trim()}
              onClick={() => ask()}
              className="h-8 shrink-0 rounded-full bg-navy px-3.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              Go
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        aria-label="Ask Lana"
        aria-expanded={open}
        className="group relative rounded-full p-1"
      >
        <span className="pointer-events-none absolute right-full bottom-1/2 mr-1 translate-y-1/2 rounded-full bg-navy px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow transition group-hover:opacity-100 group-focus-visible:opacity-100">
          Ask Lana
        </span>
        {pout && (
          <span
            aria-hidden
            className="lana-huff pointer-events-none absolute -top-3 left-0 text-xl"
          >
            💢
          </span>
        )}
        <span
          className={`block ${zoomies ? "lana-zoomies" : pout ? "lana-pout" : ""}`}
        >
          <Lana size={64} mood={mood} className="drop-shadow-md" />
        </span>
      </button>
    </div>
  );
}
