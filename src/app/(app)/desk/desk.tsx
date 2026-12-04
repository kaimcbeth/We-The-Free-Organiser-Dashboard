"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { TaskDoneBox } from "@/components/task-done-box";
import { ago, chatHref } from "@/lib/beeper";
import { deskScript, DESK_SCRIPT_VERSION } from "@/lib/desk-script";
import { ChatReader, EmailReader } from "./desk-reader";
import { VoiceMenu } from "./desk-voice";

export type DeskEmail = {
  msg_id: string;
  from_name: string | null;
  from_email: string | null;
  subject: string | null;
  snippet: string | null;
  unread: number;
  received_at: string;
  url: string | null;
  flag: "pressing" | "not" | "dismissed" | null;
  flag_reason: string | null;
};
export type DeskEvent = {
  event_id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  url: string | null;
};
export type DeskChat = {
  id: string;
  title: string;
  network: string | null;
  unread: number;
  tag: string | null;
  at: string | null;
  preview: string | null;
  flag: string | null;
  reason: string | null;
};
export type DeskAction = {
  id: string;
  title: string;
  dueAt: string;
  where: string;
  minutes: string;
};

type DeskLink = {
  token: string;
  lastSeenAt: string | null;
  version: string | null;
  account: string | null;
  error: string | null;
};

// The desk remembers it's Kai's landing page (proxy.ts sends a fresh visit
// to "/" here while this cookie is set).
const DESK_COOKIE = "wtf-desk=1; path=/; max-age=31536000; samesite=lax";

const TAG_LABEL: Record<string, string> = {
  organiser: "Regional organiser",
  team: "WTF team",
  local: "Local team",
  other: "Not relevant",
};

function dayKey(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
    new Date(iso),
  );
}
function time(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(" ", "")
    .toLowerCase();
}
function dayName(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

function dueChip(dueAt: string, now: number) {
  const h = (Date.parse(dueAt) - now) / 36e5;
  if (h < 0) return { text: "Overdue", cls: "bg-red-100 text-red-700" };
  if (h <= 24) return { text: "Today", cls: "bg-orange-100 text-orange-700" };
  const d = Math.ceil(h / 24);
  return {
    text: d === 1 ? "Tomorrow" : `In ${d} days`,
    cls: "bg-stone-100 text-stone-600",
  };
}

export function Desk({
  now,
  tz,
  link,
  beeper,
  emails,
  events,
  chats,
  actions,
}: {
  now: number;
  tz: string;
  link: DeskLink | null;
  beeper: { lastSeenAt: string | null; ok: boolean | null } | null;
  emails: DeskEmail[];
  events: DeskEvent[];
  chats: DeskChat[];
  actions: DeskAction[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Set<string>>(new Set());
  const [setup, setSetup] = useState(!link?.lastSeenAt);
  const [voice, setVoice] = useState(false);
  // Kai, 4 Dec 2026: read emails and chats in full on the desk.
  const [reading, setReading] = useState<
    { kind: "email"; id: string } | { kind: "chat"; id: string } | null
  >(null);
  const readingEmail =
    reading?.kind === "email"
      ? emails.find((e) => e.msg_id === reading.id)
      : undefined;
  const readingChat =
    reading?.kind === "chat"
      ? chats.find((c) => c.id === reading.id)
      : undefined;

  // Landing page cookie + fresh data every minute while the tab is open.
  useEffect(() => {
    document.cookie = DESK_COOKIE;
    // The desk covers the whole window, so the page behind mustn't scroll.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => {
      clearInterval(id);
      document.body.style.overflow = prev;
    };
  }, [router]);

  function dismiss(kind: "email" | "chat", id: string) {
    setHidden((h) => new Set(h).add(`${kind}:${id}`));
    // Supabase requests are lazy: .then() makes it run.
    supabase.rpc("desk_dismiss", { p_kind: kind, p_id: id }).then(() => {});
  }

  const pressing = [
    ...emails
      .filter((e) => e.flag === "pressing" && !hidden.has(`email:${e.msg_id}`))
      .map((e) => ({
        key: `email:${e.msg_id}`,
        kind: "email" as const,
        id: e.msg_id,
        who: e.from_name || e.from_email || "Someone",
        what: e.subject || "(no subject)",
        reason: e.flag_reason,
        at: e.received_at,
        href: e.url,
      })),
    ...chats
      .filter((c) => c.flag === "pressing" && !hidden.has(`chat:${c.id}`))
      .map((c) => ({
        key: `chat:${c.id}`,
        kind: "chat" as const,
        id: c.id,
        who: c.title,
        what: c.network ? `${c.network} chat` : "Chat",
        reason: c.reason,
        at: c.at ?? "",
        href: chatHref(c.id),
      })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const today = dayKey(new Date(now).toISOString(), tz);
  const todays = events.filter(
    (e) =>
      dayKey(e.starts_at, tz) === today ||
      (dayKey(e.starts_at, tz) < today &&
        e.ends_at &&
        dayKey(e.ends_at, tz) >= today),
  );
  const later = events.filter((e) => dayKey(e.starts_at, tz) > today);
  const laterByDay = new Map<string, DeskEvent[]>();
  for (const e of later) {
    const k = dayKey(e.starts_at, tz);
    laterByDay.set(k, [...(laterByDay.get(k) ?? []), e]);
  }

  const openActions = actions.filter((a) => !done.has(a.id));
  const overdue = openActions.filter((a) => Date.parse(a.dueAt) < now).length;
  const keptChats = chats.filter((c) => c.tag !== "other");
  const otherChats = chats.filter((c) => c.tag === "other");

  const emailLive =
    link?.lastSeenAt && now - Date.parse(link.lastSeenAt) < 20 * 60_000;
  const chatsLive =
    beeper?.lastSeenAt && now - Date.parse(beeper.lastSeenAt) < 10 * 60_000;

  const dayNum = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    day: "numeric",
  }).format(new Date(now));
  const monthName = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    month: "long",
  }).format(new Date(now));
  const weekday = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
  }).format(new Date(now));

  // Kai, 4 Dec 2026: "make the my desk ui look like a desk" and "show
  // everything on one screen". The desk covers the whole window (its own
  // slim bar replaces the Hub's header); on a computer the four things on
  // it scroll inside themselves, on a phone they stack and the desk scrolls.
  return (
    <div className="desk-wood fixed inset-0 z-[60] flex flex-col text-navy">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-navy px-4 py-2 text-white shadow-lg">
        <h1 className="text-base font-bold">
          My desk
          <span className="ml-2 font-normal text-white/60">
            {dayName(new Date(now).toISOString(), tz)}
          </span>
        </h1>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70">
          <Status
            live={!!emailLive}
            label="Email + calendar"
            detail={
              link?.error
                ? "script hit a problem"
                : link?.lastSeenAt
                  ? ago(link.lastSeenAt, now)
                  : "not set up"
            }
          />
          <Status
            live={!!chatsLive}
            label="Chats"
            detail={
              beeper?.lastSeenAt ? ago(beeper.lastSeenAt, now) : "not set up"
            }
          />
          <button
            type="button"
            onClick={() => setSetup(true)}
            className="hover:text-white"
          >
            Setup
          </button>
          <button
            type="button"
            onClick={() => setVoice(true)}
            className="hover:text-white"
          >
            My voice
          </button>
          <Link href="/" className="font-semibold text-white hover:text-yellow">
            Hub →
          </Link>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 sm:p-5 lg:overflow-hidden">
        <Mug />
        {/* Pressing: sticky notes stuck along the top of the desk. */}
        <section
          aria-label="Pressing"
          className="flex shrink-0 items-start gap-4"
        >
          <div className="flex min-w-0 flex-1 gap-3 overflow-x-auto px-1 pb-2 pt-3 lg:pr-40">
            {pressing.length === 0 ? (
              <div className="desk-sticky desk-tilt-a w-56 shrink-0 p-3 pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-pink-ink">
                  Pressing
                </p>
                <p className="mt-1 text-sm">Nothing pressing right now.</p>
              </div>
            ) : (
              pressing.map((p, i) => (
                <div
                  key={p.key}
                  className={`desk-sticky w-60 shrink-0 p-3 pt-4 ${i % 2 ? "desk-tilt-b" : "desk-tilt-a"}`}
                >
                  <button
                    type="button"
                    onClick={() => setReading({ kind: p.kind, id: p.id })}
                    className="block w-full text-left"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-pink-ink">
                      {p.kind} · {p.at ? ago(p.at, now) : ""}
                    </span>
                    <span className="block truncate text-sm font-bold">
                      {p.who}
                    </span>
                    <span className="block truncate text-xs text-navy/70">
                      {p.what}
                    </span>
                    {p.reason && (
                      <span className="mt-1 line-clamp-2 block text-sm">
                        {p.reason}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => dismiss(p.kind, p.id)}
                    className="mt-1 text-[11px] text-navy/50 hover:text-navy"
                  >
                    Not pressing
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="grid shrink-0 gap-5 md:grid-cols-2 lg:min-h-0 lg:flex-1 lg:shrink lg:grid-cols-4">
          {/* Today: a tear-off desk calendar. */}
          <section className="desk-object flex min-h-0 flex-col overflow-hidden rounded-md bg-white">
            <div className="shrink-0 bg-[#d94a4a] px-3 py-1.5 text-center text-xs font-bold uppercase tracking-[0.2em] text-white">
              {monthName}
            </div>
            <div className="shrink-0 border-b border-dashed border-stone-300 pb-2 pt-1 text-center">
              <p className="text-4xl font-black leading-none">{dayNum}</p>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                {weekday}
              </p>
            </div>
            <Scroll>
              {todays.length === 0 && (
                <Empty>Nothing in your calendar today.</Empty>
              )}
              <ul className="divide-y divide-stone-100">
                {todays.map((e) => (
                  <EventRow key={e.event_id} e={e} tz={tz} now={now} />
                ))}
              </ul>
              {later.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-stone-500">
                    Rest of the week ({later.length})
                  </summary>
                  <div className="mt-2 space-y-3">
                    {[...laterByDay.entries()].map(([k, list]) => (
                      <div key={k}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#d94a4a]">
                          {dayName(list[0].starts_at, tz)}
                        </p>
                        <ul className="divide-y divide-stone-100">
                          {list.map((e) => (
                            <EventRow
                              key={e.event_id}
                              e={e}
                              tz={tz}
                              now={now}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </Scroll>
          </section>

          {/* Actions due: a yellow legal pad. */}
          <section className="desk-object desk-notepad flex min-h-0 flex-col overflow-hidden rounded-b-md">
            <div className="desk-pad-top shrink-0" />
            <Heading
              title="Actions due"
              count={openActions.length}
              note={overdue ? `${overdue} overdue` : undefined}
              more={{ href: "/tasks", label: "All actions" }}
            />
            <Scroll>
              {actions.length === 0 && <Empty>Nothing due this week.</Empty>}
              <ul>
                {actions.map((a) => {
                  const chip = dueChip(a.dueAt, now);
                  const isDone = done.has(a.id);
                  return (
                    <li
                      key={a.id}
                      className={`flex items-start gap-2.5 border-b border-sky-300/70 py-2 ${isDone ? "opacity-50" : ""}`}
                    >
                      <TaskDoneBox
                        taskId={a.id}
                        initialDone={false}
                        onChange={(d) =>
                          setDone((s) => {
                            const n = new Set(s);
                            if (d) n.add(a.id);
                            else n.delete(a.id);
                            return n;
                          })
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm leading-snug ${isDone ? "line-through" : ""}`}
                        >
                          {a.title}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600">
                          <span
                            className={`rounded px-1.5 py-px font-semibold ${chip.cls}`}
                          >
                            {chip.text}
                          </span>
                          {a.where && <span>{a.where}</span>}
                          {a.minutes && <span>· ~{a.minutes} min</span>}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Scroll>
          </section>

          {/* Inbox: a letter tray. */}
          <section className="desk-object desk-tray flex min-h-0 flex-col overflow-hidden rounded-xl p-2">
            <div className="px-1">
              <Heading
                title="Inbox"
                count={emails.length}
                tag="IN"
                more={{
                  href: "https://mail.google.com/mail/u/0/#inbox",
                  label: "Gmail",
                  external: true,
                }}
              />
            </div>
            <Scroll>
              {!link?.lastSeenAt && (
                <Empty>Set up the email script to see your inbox here.</Empty>
              )}
              {link?.lastSeenAt && emails.length === 0 && (
                <Empty>Inbox zero. Nice.</Empty>
              )}
              <ul className="space-y-1.5">
                {emails.map((e) => {
                  const flagged =
                    e.flag === "pressing" && !hidden.has(`email:${e.msg_id}`);
                  return (
                    <li key={e.msg_id}>
                      <button
                        type="button"
                        onClick={() =>
                          setReading({ kind: "email", id: e.msg_id })
                        }
                        className={`desk-letter block w-full p-2 text-left ${flagged ? "ring-2 ring-pink" : ""}`}
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {e.from_name || e.from_email}
                            {e.unread > 1 && (
                              <span className="ml-1 font-normal text-stone-400">
                                {e.unread}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-[11px] text-stone-400">
                            {ago(e.received_at, now)}
                          </span>
                        </span>
                        <span className="block truncate text-sm">
                          {e.subject || "(no subject)"}
                        </span>
                        {flagged && e.flag_reason ? (
                          <span className="block text-xs font-medium text-pink-ink">
                            {e.flag_reason}
                          </span>
                        ) : (
                          <span className="line-clamp-1 text-xs text-stone-500">
                            {e.snippet}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Scroll>
          </section>

          {/* Chats: a phone lying on the desk. */}
          <section className="desk-object flex min-h-0 flex-col rounded-[2rem] bg-stone-900 p-2 md:mx-auto md:w-full md:max-w-sm lg:max-w-none">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.6rem] bg-white">
              <div className="mx-auto mt-1.5 h-4 w-20 shrink-0 rounded-full bg-stone-900" />
              <div className="px-3">
                <Heading
                  title="Chats"
                  count={keptChats.length}
                  more={{ href: "/chats", label: "Open" }}
                />
              </div>
              <Scroll>
                {!beeper && <Empty>Connect Beeper on the Chats page.</Empty>}
                {beeper && keptChats.length === 0 && (
                  <Empty>No unread chats.</Empty>
                )}
                <ul className="divide-y divide-stone-100">
                  {keptChats.map((c) => (
                    <ChatRow
                      key={c.id}
                      c={c}
                      now={now}
                      flagged={
                        c.flag === "pressing" && !hidden.has(`chat:${c.id}`)
                      }
                      onOpen={() => setReading({ kind: "chat", id: c.id })}
                    />
                  ))}
                </ul>
                {otherChats.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-semibold text-stone-500">
                      Not relevant ({otherChats.length})
                    </summary>
                    <ul className="mt-1 divide-y divide-stone-100">
                      {otherChats.map((c) => (
                        <ChatRow
                          key={c.id}
                          c={c}
                          now={now}
                          flagged={false}
                          onOpen={() => setReading({ kind: "chat", id: c.id })}
                        />
                      ))}
                    </ul>
                  </details>
                )}
              </Scroll>
              <div className="mx-auto mb-1.5 mt-1 h-1 w-24 shrink-0 rounded-full bg-stone-300" />
            </div>
          </section>
        </div>
      </div>

      {readingEmail && (
        <EmailReader
          email={readingEmail}
          now={now}
          onClose={() => setReading(null)}
          onNotPressing={
            readingEmail.flag === "pressing" &&
            !hidden.has(`email:${readingEmail.msg_id}`)
              ? () => {
                  dismiss("email", readingEmail.msg_id);
                  setReading(null);
                }
              : undefined
          }
        />
      )}
      {readingChat && (
        <ChatReader
          chat={readingChat}
          now={now}
          onClose={() => setReading(null)}
          onNotPressing={
            readingChat.flag === "pressing" &&
            !hidden.has(`chat:${readingChat.id}`)
              ? () => {
                  dismiss("chat", readingChat.id);
                  setReading(null);
                }
              : undefined
          }
        />
      )}

      {voice && (
        <div
          className="absolute inset-0 z-10 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVoice(false);
          }}
        >
          <div className="relative w-full max-w-2xl">
            <button
              type="button"
              onClick={() => setVoice(false)}
              className="absolute right-3 top-3 text-sm text-stone-500 hover:text-navy"
            >
              Close
            </button>
            <VoiceMenu />
          </div>
        </div>
      )}

      {setup && (
        <div
          className="absolute inset-0 z-10 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSetup(false);
          }}
        >
          <div className="relative w-full max-w-2xl">
            <button
              type="button"
              onClick={() => setSetup(false)}
              className="absolute right-3 top-3 text-sm text-stone-500 hover:text-navy"
            >
              Close
            </button>
            <Setup link={link} now={now} />
          </div>
        </div>
      )}
    </div>
  );
}

// A coffee mug seen from above, for the corner of the desk.
function Mug() {
  // Kai, 4 Dec 2026: "maybe just have the edge of a coffee in". A big mug
  // seen from above, mostly off the top-right corner of the desk.
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -right-28 -top-24 z-10 hidden lg:block"
    >
      <div className="absolute -left-16 top-1/2 h-24 w-28 -translate-y-1/2 rounded-l-full border-[14px] border-r-0 border-white/95 shadow-[0_10px_20px_rgba(0,0,0,0.3)]" />
      <div className="relative flex h-72 w-72 items-center justify-center rounded-full bg-white shadow-[0_14px_34px_rgba(0,0,0,0.4)]">
        <div className="h-[15.5rem] w-[15.5rem] rounded-full bg-[radial-gradient(circle_at_40%_35%,#a06a42,#6b3d1e_45%,#3a2010_75%)] shadow-[inset_0_6px_14px_rgba(0,0,0,0.45)]" />
        <div className="absolute left-16 top-20 h-10 w-16 rotate-[-25deg] rounded-full bg-white/15 blur-sm" />
      </div>
    </div>
  );
}

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-h-[60vh] min-h-0 flex-1 overflow-y-auto px-3 pb-3 lg:max-h-none">
      {children}
    </div>
  );
}

function Status({
  live,
  label,
  detail,
}: {
  live: boolean;
  label: string;
  detail: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={`h-2 w-2 rounded-full ${live ? "bg-green-400" : "bg-amber-400"}`}
      />
      {label} · {detail}
    </span>
  );
}

function Heading({
  title,
  count,
  note,
  tag,
  more,
}: {
  title: string;
  count: number;
  note?: string;
  tag?: string;
  more?: { href: string; label: string; external?: boolean };
}) {
  return (
    <div className="flex shrink-0 items-baseline justify-between gap-2 px-3 pb-1 pt-2">
      <h2 className="text-sm font-bold">
        {tag && (
          <span className="mr-1.5 rounded-sm bg-navy px-1.5 py-px text-[10px] tracking-widest text-white">
            {tag}
          </span>
        )}
        {title}
        {count > 0 && (
          <span className="ml-1.5 font-normal text-stone-500">{count}</span>
        )}
        {note && (
          <span className="ml-2 text-xs font-semibold text-red-700">
            {note}
          </span>
        )}
      </h2>
      {more &&
        (more.external ? (
          <a
            href={more.href}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-stone-500 hover:text-navy"
          >
            {more.label} ↗
          </a>
        ) : (
          <Link
            href={more.href}
            className="text-xs text-stone-500 hover:text-navy"
          >
            {more.label}
          </Link>
        ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="desk-empty py-2 text-sm text-stone-500">{children}</p>;
}

function EventRow({ e, tz, now }: { e: DeskEvent; tz: string; now: number }) {
  const on =
    !e.all_day &&
    Date.parse(e.starts_at) <= now &&
    (!e.ends_at || Date.parse(e.ends_at) > now);
  const past = !e.all_day && e.ends_at && Date.parse(e.ends_at) <= now;
  return (
    <li>
      <a
        href={e.url ?? "#"}
        target="_blank"
        rel="noreferrer"
        className={`flex gap-2.5 rounded py-2 hover:bg-stone-50 ${on ? "bg-cyan/10" : ""} ${past ? "opacity-50" : ""}`}
      >
        <span className="w-14 shrink-0 text-xs font-semibold text-stone-500">
          {e.all_day ? "All day" : time(e.starts_at, tz)}
          {on && (
            <span className="block text-[10px] font-bold uppercase text-cyan-700">
              Now
            </span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block text-sm leading-snug">
            {e.title || "(no title)"}
          </span>
          {e.location && (
            <span className="block truncate text-xs text-stone-500">
              {e.location}
            </span>
          )}
        </span>
      </a>
    </li>
  );
}

function ChatRow({
  c,
  now,
  flagged,
  onOpen,
}: {
  c: DeskChat;
  now: number;
  flagged: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`block w-full rounded py-2 text-left hover:bg-stone-50 ${flagged ? "bg-pink/10" : ""}`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{c.title}</span>
          <span className="shrink-0 rounded-full bg-[#2f7cf6] px-1.5 text-[11px] font-bold text-white">
            {c.unread}
          </span>
        </span>
        <span className="flex items-baseline justify-between gap-2 text-[11px] text-stone-500">
          <span className="truncate">
            {[c.tag ? TAG_LABEL[c.tag] : "To sort", c.network]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="shrink-0">{c.at ? ago(c.at, now) : ""}</span>
        </span>
        {flagged && c.reason ? (
          <span className="block text-xs font-medium text-pink-ink">
            {c.reason}
          </span>
        ) : (
          c.preview && (
            <span className="line-clamp-1 text-xs text-stone-500">
              {c.preview}
            </span>
          )
        )}
      </button>
    </li>
  );
}

function Setup({ link, now }: { link: DeskLink | null; now: number }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [token, setToken] = useState(link?.token ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const script = token
    ? deskScript({
        url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
        apiKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        token,
      })
    : "";

  async function makeToken() {
    if (
      token &&
      !confirm(
        "Make a new script? The one already in Google will stop working until you paste the new one in.",
      )
    )
      return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase.rpc("desk_new_link");
    setBusy(false);
    if (error) return setError("Couldn't make the script. Try again.");
    setToken(data as string);
    router.refresh();
  }
  async function disconnect() {
    if (
      !confirm(
        "Disconnect? This forgets your email and calendar in the Hub. To stop the script too, run stop in script.google.com or delete the project.",
      )
    )
      return;
    await supabase.rpc("desk_unlink");
    setToken("");
    router.refresh();
  }
  async function copy() {
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const outdated =
    link?.version && link.version !== DESK_SCRIPT_VERSION && link.lastSeenAt;

  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
      <h2 className="font-bold">Connect your email and calendar</h2>
      {link?.lastSeenAt && (
        <p className="text-sm text-stone-600">
          Connected{link.account ? ` as ${link.account}` : ""}, last sent{" "}
          {ago(link.lastSeenAt, now)}.
          {link.error && (
            <span className="block text-red-700">
              Last run hit a problem: {link.error}
            </span>
          )}
          {outdated && (
            <span className="block text-amber-700">
              There&apos;s a newer version of the script. Copy it again and
              paste it over the old one.
            </span>
          )}
        </p>
      )}
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-stone-700">
        <li>
          {token ? "Copy the script below." : "Make your script."}{" "}
          {!token && (
            <button
              type="button"
              disabled={busy}
              onClick={makeToken}
              className="ml-1 rounded-lg bg-navy px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Making it…" : "Make my script"}
            </button>
          )}
        </li>
        <li>
          Open{" "}
          <a
            href="https://script.google.com/home/projects/create"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            script.google.com
          </a>{" "}
          signed in as <b>kai@activism.wtf</b> (a new project opens). Name it
          &ldquo;Movement Hub desk&rdquo;.
        </li>
        <li>Delete what&apos;s there and paste the script in. Save.</li>
        <li>
          In the menu next to Debug, pick <b>start</b> and press Run. Google
          asks you to allow it to read your email and calendar and connect to an
          outside service: that&apos;s the Hub. Allow it.
        </li>
        <li>
          Come back here. Your inbox and calendar show up within a minute, then
          every 5 minutes.
        </li>
      </ol>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {token && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copy}
              className="rounded-lg bg-pink px-3 py-1.5 text-sm font-semibold text-white"
            >
              {copied ? "Copied" : "Copy the script"}
            </button>
            <button
              type="button"
              onClick={makeToken}
              disabled={busy}
              className="text-xs text-stone-500 underline"
            >
              Make a new one
            </button>
            {link && (
              <button
                type="button"
                onClick={disconnect}
                className="text-xs text-stone-500 underline"
              >
                Disconnect
              </button>
            )}
          </div>
          <p className="text-xs text-stone-500">
            Keep this script to yourself: it lets anything that has it send
            email to your desk.
          </p>
          <pre className="max-h-48 overflow-auto rounded-lg bg-stone-100 p-3 text-[11px] leading-snug text-stone-700">
            {script}
          </pre>
        </div>
      )}
    </section>
  );
}
