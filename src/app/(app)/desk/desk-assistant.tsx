"use client";

// My Desk assistant (Kai, 7 Dec 2026: "an ai assistant built into my desk
// that I can say, add a calendar event to book a call with someone").
// Type what you want → desk-assistant proposes it → a card to check and
// change → "Add to Google Calendar" opens Google Calendar with it filled in,
// ready to save. Nothing is created without that last click.
// Questions (Kai, 8 Dec 2026): "What's happening with Devin Campbell?" gets
// a short answer from the Hub with sources; when it asks the desk script to
// search all of Gmail, the card waits for that and answers again.
// Doing things (Kai, 9 Dec 2026: "Need lana to be able to do these things"):
// she lines up a chat message (sent through Beeper, lana_send_chat) and a
// calendar invite (made in Google Calendar by the desk script, 0305); each
// is a card to check and change, and nothing goes until Send is pressed.

import { useEffect, useMemo, useRef, useState } from "react";
import { Lana } from "@/components/lana";
import { createClient } from "@/lib/supabase/client";

type Guest = { name: string; email?: string };
type ChatPick = { chat_id: string; title: string; network: string };
type ChatMessage = ChatPick & { text: string; options: ChatPick[] };
type Proposal = {
  kind: "event" | "message" | "both" | "answer";
  chat?: ChatMessage | null;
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

type Sending = {
  status: "idle" | "adding" | "queued" | "sending" | "sent" | "failed";
  id?: string;
  error?: string;
  url?: string;
  slow?: boolean;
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
export function DeskAssistant({ tz: homeTz }: { tz: string }) {
  const supabase = useMemo(() => createClient(), []);
  // Where they are now, so "tomorrow" is their tomorrow (Kai, 9 Dec 2026).
  const [tz] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || homeTz;
    } catch {
      return homeTz;
    }
  });
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // "Still working" after 15 s (Kai, 9 Dec 2026: she looked like she'd hung).
  const [longWait, setLongWait] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setLongWait(true), 15_000);
    return () => {
      clearTimeout(t);
      setLongWait(false);
    };
  }, [busy]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ev, setEv] = useState<Proposal["event"] | null>(null);
  const [guests, setGuests] = useState("");
  const [added, setAdded] = useState(false);
  const [msg, setMsg] = useState<ChatMessage | null>(null);
  const [msgSend, setMsgSend] = useState<Sending>({ status: "idle" });
  const [evSend, setEvSend] = useState<Sending>({ status: "idle" });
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
      if (Date.now() - started > 360_000) {
        setSlow(true);
        clearInterval(t);
        return;
      }
      // Extra inboxes (0307) answer too: wait for them, but not past 4 min.
      const full = await supabase
        .from("desk_lookups")
        .select("status, context_wanted, context_done")
        .eq("id", waiting)
        .maybeSingle();
      const data = full.error
        ? (
            await supabase
              .from("desk_lookups")
              .select("status")
              .eq("id", waiting)
              .maybeSingle()
          ).data
        : full.data;
      const extras =
        !full.data ||
        full.data.context_done >= full.data.context_wanted ||
        Date.now() - started > 240_000;
      if (
        data &&
        (data.status === "done" || data.status === "error") &&
        extras
      ) {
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

  // Follow a sent chat message until the chat helper has sent it.
  useEffect(() => {
    if (!msgSend.id || !["queued", "sending"].includes(msgSend.status)) return;
    const t = setInterval(async () => {
      const { data } = await supabase
        .from("beeper_outbox")
        .select("status, error")
        .eq("id", msgSend.id!)
        .maybeSingle();
      if (!data) return;
      if (data.status === "sent") setMsgSend((m) => ({ ...m, status: "sent" }));
      else if (data.status === "failed")
        setMsgSend((m) => ({
          ...m,
          status: "failed",
          error: data.error || "It didn't send.",
        }));
      else if (data.status === "sending")
        setMsgSend((m) => ({ ...m, status: "sending" }));
    }, 3000);
    return () => clearInterval(t);
  }, [msgSend.id, msgSend.status, supabase]);

  // Follow an invite until the desk script has made it.
  useEffect(() => {
    if (!evSend.id || !["queued", "sending"].includes(evSend.status)) return;
    const started = Date.now();
    const t = setInterval(async () => {
      const { data } = await supabase
        .from("desk_calendar_out")
        .select("status, error, event_url")
        .eq("id", Number(evSend.id))
        .maybeSingle();
      if (!data) return;
      if (data.status === "done")
        setEvSend((e) => ({
          ...e,
          status: "sent",
          url: data.event_url ?? undefined,
        }));
      else if (data.status === "error")
        setEvSend((e) => ({
          ...e,
          status: "failed",
          error: data.error || "Google Calendar said no.",
        }));
      else if (data.status === "taken")
        setEvSend((e) => ({ ...e, status: "sending" }));
      else if (Date.now() - started > 330_000)
        setEvSend((e) => ({ ...e, slow: true }));
    }, 4000);
    return () => clearInterval(t);
  }, [evSend.id, evSend.status, supabase]);

  async function sendMessage() {
    if (!msg || !msg.text.trim()) return;
    setMsgSend({ status: "adding" });
    const { data, error } = await supabase.rpc("lana_send_chat", {
      p_chat: msg.chat_id,
      p_body: msg.text,
    });
    if (error || !data)
      return setMsgSend({
        status: "failed",
        error: /lana_send_chat|function/i.test(error?.message ?? "")
          ? "Lana can't send yet: the Hub's update hasn't been approved."
          : error?.message || "It didn't send.",
      });
    setMsgSend({ status: "queued", id: String(data) });
  }

  async function sendInvite() {
    if (!finalEvent) return;
    setEvSend({ status: "adding" });
    const { data, error } = await supabase.rpc("desk_calendar_add", {
      p_title: finalEvent.title,
      p_date: finalEvent.date,
      p_start: finalEvent.start || null,
      p_minutes: finalEvent.minutes || 30,
      p_tz: tz,
      p_guests: (finalEvent.attendees ?? []).map((a) => a.email!),
      p_location: finalEvent.location || null,
      p_details: finalEvent.details || null,
    });
    if (error || !data)
      return setEvSend({
        status: "failed",
        error: /desk_calendar_add|function/i.test(error?.message ?? "")
          ? "Lana can't send invites yet: the Hub's update hasn't been approved."
          : error?.message || "That didn't work.",
      });
    setEvSend({ status: "queued", id: String(data) });
  }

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
      setMsg(null);
      setMsgSend({ status: "idle" });
      setEvSend({ status: "idle" });
      setTurns((ts) => [...ts, { q, a: null }]);
    }
    // Never hang: give up after 90 s with a Try again. A request that
    // doesn't get through is tried once more by itself (Kai, 9 Dec 2026).
    const call = () =>
      Promise.race([
        supabase.functions.invoke("desk-assistant", {
          body: { text: q, tz, lookup, history: earlier },
        }),
        new Promise<{ data: null; error: Error }>((r) =>
          setTimeout(
            () => r({ data: null, error: new Error("timeout") }),
            90_000,
          ),
        ),
      ]);
    let res = await call();
    if (res.error && res.error.name === "FunctionsFetchError")
      res = await call();
    const { data, error } = res;
    setBusy(false);
    // A non-2xx answer comes back as an error: read her own words from it.
    let said = "";
    const ctx = (error as { context?: Response } | null)?.context;
    if (ctx && typeof ctx.json === "function") {
      try {
        said = String((await ctx.json())?.error ?? "");
      } catch {
        // not JSON
      }
    }
    const empty =
      data &&
      !data.error &&
      !String(data.message ?? "").trim() &&
      !data.chat &&
      !data.event;
    if (error || !data || data.error || empty) {
      if (error) console.error("Lana:", error);
      const msg =
        error?.message === "timeout"
          ? "Lana took too long to answer."
          : said ||
            data?.error ||
            (empty
              ? "Lana lost her train of thought."
              : error?.name === "FunctionsFetchError"
                ? "Lana couldn't be reached. Check your internet, then"
                : `Lana couldn't answer just now (${error?.name ?? "no answer"}).`);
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
    // After a Gmail search comes back, keep whatever was already sent.
    const keepEv = lookup && evSend.status !== "idle";
    const keepMsg = lookup && msgSend.status !== "idle";
    if (!keepMsg) setMsg(p.chat ?? null);
    if (!keepEv) {
      setEv(
        p.event && p.kind !== "answer" && p.kind !== "message" ? p.event : null,
      );
      setGuests(
        (p.event?.attendees ?? [])
          .map((a) => (a.email ? a.email : a.name))
          .join(", "),
      );
    }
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
                  setMsg(null);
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
                Devin Campbell?&rdquo;), to message someone (&ldquo;Tell Matt
                tomorrow arvo works&rdquo;) or to send an invite (&ldquo;Book a
                30 minute call with Neil on Thursday afternoon&rdquo;). Nothing
                sends until you press Send.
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
                  {t.error && (
                    <p className="text-sm text-red-700">
                      {t.error}{" "}
                      {latest && !busy && (
                        <button
                          type="button"
                          onClick={() => ask(t.q)}
                          className="font-semibold underline hover:text-red-900"
                        >
                          Try again
                        </button>
                      )}
                    </p>
                  )}
                  {latest && busy && !a && (
                    <p className="w-fit rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-stone-500">
                      {longWait
                        ? "Still working on it. Big asks can take up to a minute…"
                        : "Sniffing around…"}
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
                          few minutes.
                        </p>
                      )}
                      {latest && slow && (
                        <p className="text-xs text-amber-700">
                          Your Gmail connection didn&apos;t answer. Click Setup
                          at the top of the desk: it shows what to fix. Then ask
                          again.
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
                      {msg && (
                        <div className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                            <span className="font-semibold text-navy">
                              Message to {msg.title}
                            </span>
                            {msg.options.length > 1 ? (
                              <select
                                aria-label="Send on"
                                value={msg.chat_id}
                                disabled={msgSend.status !== "idle"}
                                onChange={(e) => {
                                  const o = msg.options.find(
                                    (x) => x.chat_id === e.target.value,
                                  );
                                  if (o) setMsg({ ...msg, ...o });
                                }}
                                className="rounded border border-stone-200 bg-white px-1 py-0.5 text-xs"
                              >
                                {msg.options.map((o) => (
                                  <option key={o.chat_id} value={o.chat_id}>
                                    on {o.network}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span>on {msg.network}</span>
                            )}
                          </div>
                          <textarea
                            aria-label="Message"
                            value={msg.text}
                            disabled={
                              msgSend.status !== "idle" &&
                              msgSend.status !== "failed"
                            }
                            onChange={(e) =>
                              setMsg({ ...msg, text: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                (e.metaKey || e.ctrlKey) &&
                                msg.text.trim()
                              ) {
                                e.preventDefault();
                                sendMessage();
                              }
                            }}
                            rows={Math.min(
                              6,
                              Math.max(2, Math.ceil(msg.text.length / 48)),
                            )}
                            className={`${field} resize-none disabled:bg-stone-100 disabled:text-stone-500`}
                          />
                          <div className="flex items-center gap-3">
                            {msgSend.status === "idle" ||
                            msgSend.status === "failed" ? (
                              <button
                                type="button"
                                disabled={!msg.text.trim()}
                                onClick={sendMessage}
                                className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-white hover:bg-pink/90 disabled:opacity-40"
                              >
                                {msgSend.status === "failed"
                                  ? "Try again"
                                  : "Send"}
                              </button>
                            ) : null}
                            <span
                              className={`text-[11px] ${msgSend.status === "failed" ? "text-red-700" : msgSend.status === "sent" ? "font-semibold text-emerald-700" : "text-stone-500"}`}
                            >
                              {msgSend.status === "idle"
                                ? "Check it, then press Send."
                                : msgSend.status === "adding"
                                  ? "Sending…"
                                  : msgSend.status === "queued"
                                    ? "Waiting for your computer to send it…"
                                    : msgSend.status === "sending"
                                      ? "Sending through your computer…"
                                      : msgSend.status === "sent"
                                        ? `Sent to ${msg.title} on ${msg.network}.`
                                        : msgSend.error}
                            </span>
                          </div>
                        </div>
                      )}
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
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                (e.metaKey || e.ctrlKey) &&
                                ev.title.trim() &&
                                ev.date
                              ) {
                                e.preventDefault();
                                sendInvite();
                              }
                            }}
                            rows={2}
                            placeholder="Notes (optional)"
                            className={`${field} resize-none`}
                          />
                          {evSend.status === "idle" ||
                          evSend.status === "failed" ? (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <button
                                type="button"
                                disabled={!ev.title.trim() || !ev.date}
                                onClick={sendInvite}
                                className="rounded-full bg-pink px-4 py-2 text-sm font-semibold text-white hover:bg-pink/90 disabled:opacity-40"
                              >
                                {evSend.status === "failed"
                                  ? "Try again"
                                  : finalEvent.attendees?.length
                                    ? "Send invite"
                                    : "Add to my calendar"}
                              </button>
                              <a
                                href={calendarLink(finalEvent, tz)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => setAdded(true)}
                                className="text-[11px] text-stone-400 hover:text-navy hover:underline"
                              >
                                {added
                                  ? "Press Save in Google Calendar to finish."
                                  : "Or open it in Google Calendar"}
                              </a>
                              {evSend.error && (
                                <p className="w-full text-xs text-red-700">
                                  {evSend.error}
                                </p>
                              )}
                            </div>
                          ) : (
                            <p
                              className={`text-xs ${evSend.status === "sent" ? "font-semibold text-emerald-700" : "text-stone-500"}`}
                            >
                              {evSend.status === "sent" ? (
                                <>
                                  {finalEvent.attendees?.length
                                    ? `Invite sent to ${finalEvent.attendees.map((a) => a.email).join(", ")}.`
                                    : "Added to your calendar."}{" "}
                                  {evSend.url && (
                                    <a
                                      href={evSend.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-normal text-stone-500 underline hover:text-navy"
                                    >
                                      See it
                                    </a>
                                  )}
                                </>
                              ) : evSend.slow ? (
                                "Your Gmail connection hasn't picked it up yet. Click Setup at the top of the desk to see what to fix, and it'll go out after that."
                              ) : (
                                "Your desk script is adding it to Google Calendar (up to 3 minutes)…"
                              )}
                            </p>
                          )}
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
