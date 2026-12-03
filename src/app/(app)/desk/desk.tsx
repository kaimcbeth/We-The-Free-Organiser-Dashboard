"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { TaskDoneBox } from "@/components/task-done-box";
import { ago, chatHref } from "@/lib/beeper";
import { deskScript, DESK_SCRIPT_VERSION } from "@/lib/desk-script";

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

  // Landing page cookie + fresh data every minute while the tab is open.
  useEffect(() => {
    document.cookie = DESK_COOKIE;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => clearInterval(id);
  }, [router]);

  function dismiss(kind: "email" | "chat", id: string) {
    setHidden((h) => new Set(h).add(`${kind}:${id}`));
    void supabase.rpc("desk_dismiss", { p_kind: kind, p_id: id });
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

  return (
    <div className="relative left-1/2 w-[calc(100vw-2rem)] max-w-7xl -translate-x-1/2 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My desk</h1>
          <p className="text-sm text-stone-500">
            {dayName(new Date(now).toISOString(), tz)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
          <Status
            live={!!emailLive}
            label="Email + calendar"
            detail={
              link?.error
                ? "Script hit a problem"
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
            onClick={() => setSetup((s) => !s)}
            className="underline decoration-stone-300 hover:text-navy"
          >
            {setup ? "Hide setup" : "Setup"}
          </button>
        </div>
      </header>

      {setup && <Setup link={link} now={now} />}

      <section
        aria-label="Pressing"
        className="rounded-2xl bg-navy p-4 text-white"
      >
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-pink">
          Pressing
        </h2>
        {pressing.length === 0 ? (
          <p className="text-sm text-white/70">Nothing pressing right now.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {pressing.map((p) => (
              <li
                key={p.key}
                className="flex items-start gap-3 rounded-xl bg-white/10 p-3"
              >
                <span className="mt-0.5 shrink-0 rounded-full bg-pink px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  {p.kind}
                </span>
                <a
                  href={p.href ?? "#"}
                  target={p.kind === "email" ? "_blank" : undefined}
                  rel="noreferrer"
                  className="min-w-0 flex-1"
                >
                  <span className="block truncate text-sm font-semibold">
                    {p.who}
                  </span>
                  <span className="block truncate text-xs text-white/70">
                    {p.what}
                  </span>
                  {p.reason && (
                    <span className="mt-1 block text-sm text-yellow">
                      {p.reason}
                    </span>
                  )}
                </a>
                <button
                  type="button"
                  onClick={() => dismiss(p.kind, p.id)}
                  title="Not pressing"
                  className="shrink-0 text-xs text-white/50 hover:text-white"
                >
                  Not pressing
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Column title="Today" count={todays.length}>
          {todays.length === 0 && (
            <Empty>Nothing in your calendar today.</Empty>
          )}
          <ul className="space-y-1.5">
            {todays.map((e) => (
              <EventRow key={e.event_id} e={e} tz={tz} now={now} />
            ))}
          </ul>
          {later.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-stone-500">
                Rest of the week ({later.length})
              </summary>
              <div className="mt-2 space-y-3">
                {[...laterByDay.entries()].map(([k, list]) => (
                  <div key={k}>
                    <p className="text-xs font-semibold text-stone-500">
                      {dayName(list[0].starts_at, tz)}
                    </p>
                    <ul className="mt-1 space-y-1.5">
                      {list.map((e) => (
                        <EventRow key={e.event_id} e={e} tz={tz} now={now} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          )}
        </Column>

        <Column
          title="Actions due"
          count={openActions.length}
          note={overdue ? `${overdue} overdue` : undefined}
          more={{ href: "/tasks", label: "All actions" }}
        >
          {actions.length === 0 && <Empty>Nothing due this week.</Empty>}
          <ul className="space-y-1.5">
            {actions.map((a) => {
              const chip = dueChip(a.dueAt, now);
              const isDone = done.has(a.id);
              return (
                <li
                  key={a.id}
                  className={`flex items-start gap-2.5 rounded-lg bg-white p-2 ring-1 ring-stone-200 ${isDone ? "opacity-50" : ""}`}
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
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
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
        </Column>

        <Column
          title="Inbox"
          count={emails.length}
          more={{
            href: "https://mail.google.com/mail/u/0/#inbox",
            label: "Gmail",
            external: true,
          }}
        >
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
                  <a
                    href={e.url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className={`block rounded-lg bg-white p-2 ring-1 hover:ring-navy ${flagged ? "ring-pink" : "ring-stone-200"}`}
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
                      <span className="block text-xs font-medium text-pink">
                        {e.flag_reason}
                      </span>
                    ) : (
                      <span className="line-clamp-1 text-xs text-stone-500">
                        {e.snippet}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </Column>

        <Column
          title="Chats"
          count={keptChats.length}
          more={{ href: "/chats", label: "Chats" }}
        >
          {!beeper && <Empty>Connect Beeper on the Chats page.</Empty>}
          {beeper && keptChats.length === 0 && <Empty>No unread chats.</Empty>}
          <ul className="space-y-1.5">
            {keptChats.map((c) => (
              <ChatRow
                key={c.id}
                c={c}
                now={now}
                flagged={c.flag === "pressing" && !hidden.has(`chat:${c.id}`)}
              />
            ))}
          </ul>
          {otherChats.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-stone-500">
                Not relevant ({otherChats.length})
              </summary>
              <ul className="mt-2 space-y-1.5">
                {otherChats.map((c) => (
                  <ChatRow key={c.id} c={c} now={now} flagged={false} />
                ))}
              </ul>
            </details>
          )}
        </Column>
      </div>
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
        className={`h-2 w-2 rounded-full ${live ? "bg-green-500" : "bg-amber-400"}`}
      />
      {label} · {detail}
    </span>
  );
}

function Column({
  title,
  count,
  note,
  more,
  children,
}: {
  title: string;
  count: number;
  note?: string;
  more?: { href: string; label: string; external?: boolean };
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">
          {title}
          {count > 0 && (
            <span className="ml-1.5 font-normal text-stone-400">{count}</span>
          )}
          {note && (
            <span className="ml-2 text-xs font-semibold text-red-600">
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
              className="text-xs text-stone-400 hover:text-navy"
            >
              {more.label} ↗
            </a>
          ) : (
            <Link
              href={more.href}
              className="text-xs text-stone-400 hover:text-navy"
            >
              {more.label}
            </Link>
          ))}
      </div>
      <div className="-m-0.5 max-h-[70vh] overflow-y-auto p-0.5 md:max-h-[34rem]">
        {children}
      </div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-stone-500">{children}</p>;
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
        className={`flex gap-2.5 rounded-lg bg-white p-2 ring-1 hover:ring-navy ${on ? "ring-cyan" : "ring-stone-200"} ${past ? "opacity-50" : ""}`}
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
}: {
  c: DeskChat;
  now: number;
  flagged: boolean;
}) {
  return (
    <li>
      <Link
        href={chatHref(c.id)}
        className={`block rounded-lg bg-white p-2 ring-1 hover:ring-navy ${flagged ? "ring-pink" : "ring-stone-200"}`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{c.title}</span>
          <span className="shrink-0 rounded-full bg-navy px-1.5 text-[11px] font-bold text-white">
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
          <span className="block text-xs font-medium text-pink">
            {c.reason}
          </span>
        ) : (
          c.preview && (
            <span className="line-clamp-1 text-xs text-stone-500">
              {c.preview}
            </span>
          )
        )}
      </Link>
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
