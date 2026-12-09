"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PERSONAL } from "@/lib/desk";
import { TaskDoneBox } from "@/components/task-done-box";
import { MoveTask } from "@/components/move-task";
import { dismissTask } from "@/app/actions";
import { ago, chatText } from "@/lib/beeper";
import { deskScript, DESK_SCRIPT_VERSION } from "@/lib/desk-script";
import { ChatReader, ChatTagPicker, EmailReader } from "./desk-reader";
import { DeskSearch } from "./desk-search";
import { DeskAssistant } from "./desk-assistant";
import { VoiceMenu } from "./desk-voice";
import { ScriptWalkthrough } from "./script-walkthrough";
import { AllowStep, GmailStep, PasteStep, TurnOnStep } from "./script-steps";
import { FailedSends, WrongAccount, type OutboxItem } from "./desk-failed";
import {
  SnoozeMenu,
  StarButton,
  StarIcon,
  wakeLabel,
  type Mark,
} from "./desk-marks";
import {
  AGENDA_COLUMNS,
  AgendaMenu,
  MeetingView,
  addAgendaItem,
  agendaFor,
  withSort,
  type AgendaItem,
  type AgendaRow,
} from "./desk-meeting";

export type DeskEmail = {
  msg_id: string;
  thread_id?: string | null;
  from_name: string | null;
  from_email: string | null;
  subject: string | null;
  snippet: string | null;
  unread: number;
  received_at: string;
  url: string | null;
  flag: "pressing" | "not" | "dismissed" | null;
  flag_reason: string | null;
  // One line from the AI on what it's about (0287).
  gist?: string | null;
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
  team?: string | null;
  at: string | null;
  // Last message from you / from them (for today's progress bar).
  mineAt?: string | null;
  theirsAt?: string | null;
  preview: string | null;
  flag: string | null;
  reason: string | null;
  gist?: string | null;
  // Marked as read on the desk (0287), for this activity.
  readAt?: string | null;
};
export type DeskAction = {
  id: string;
  title: string;
  dueAt: string;
  where: string;
  minutes: string;
  detail?: string;
};

type DeskLink = {
  token: string;
  lastSeenAt: string | null;
  version: string | null;
  account: string | null;
  error: string | null;
  oldVersion?: string | null;
  oldSeenAt?: string | null;
  // Set once the self-updating loader has claimed the link (0306).
  scriptId?: string | null;
};

// The desk remembers it's Kai's landing page (proxy.ts sends a fresh visit
// to "/" here while this cookie is set).
const DESK_COOKIE = "wtf-desk=1; path=/; max-age=31536000; samesite=lax";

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
  chats: chatsIn,
  actions,
  outbox = [],
  wrongAccount = null,
  chatTeams = [],
  sentEmails = [],
  marks: marksIn = {},
  addRegionId = null,
}: {
  // Where "+ Add an action" puts one-offs: their RSL region (0209).
  addRegionId?: string | null;
  // Starred and snoozed emails and chats, keyed "email:<thread>" /
  // "chat:<id>" (0290).
  marks?: Record<string, Mark>;
  sentEmails?: { msg: string; at: string }[];
  chatTeams?: { id: string; name: string }[];
  outbox?: OutboxItem[];
  wrongAccount?: { account: string; home: string | null } | null;
  now: number;
  tz: string;
  link: DeskLink | null;
  beeper: {
    lastSeenAt: string | null;
    ok: boolean | null;
    newestAt?: string | null;
  } | null;
  emails: DeskEmail[];
  events: DeskEvent[];
  chats: DeskChat[];
  actions: DeskAction[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // Kai, 7 Dec 2026: "a star or priority option for emails and chats" and
  // "a reply in x days feature". Kept in step with the server on refresh.
  const [marks, setMarks] = useState(marksIn);
  const [marksSeen, setMarksSeen] = useState(marksIn);
  if (marksSeen !== marksIn) {
    setMarksSeen(marksIn);
    setMarks(marksIn);
  }
  const [done, setDone] = useState<Set<string>>(new Set());
  const [setup, setSetup] = useState(!link?.lastSeenAt);
  const [voice, setVoice] = useState(false);
  // Emails marked as read or archived from the desk (gone until the next
  // refresh confirms it), and a short note at the bottom.
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState("");
  // Kai, 4 Dec 2026: read emails and chats in full on the desk.
  const [reading, setReading] = useState<
    { kind: "email"; id: string } | { kind: "chat"; id: string } | null
  >(null);
  // Replied from the desk (Kai, 7 Dec 2026: chats were slow to clear while
  // Beeper caught up): treated as replied at once, until the sync agrees.
  const [sentAt, setSentAt] = useState<Record<string, string>>({});
  const [readNow, setReadNow] = useState<Record<string, string>>({});
  // Agenda items for meetings (0302) and the meeting open in the Hub (Kai,
  // 8 Dec 2026: clicking a meeting shouldn't go straight to Google Calendar).
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [meetingId, setMeetingId] = useState<string | null>(null);
  useEffect(() => {
    supabase
      .from("desk_agenda")
      .select(AGENDA_COLUMNS)
      .gte("starts_at", new Date(Date.now() - 60 * 864e5).toISOString())
      .order("sort_order")
      .limit(1000)
      .then(({ data }) => {
        if (data) setAgenda((data as AgendaRow[]).map(withSort));
      });
  }, [supabase]);
  // Chat replies still waiting for the computer to send them (Kai, 8 Dec
  // 2026: replies seemed not to go through while the helper was off).
  const [queuedChats, setQueuedChats] = useState(0);
  // Replies that failed to send (Kai, 8 Dec 2026: "Should notify me if it
  // fails"), with the chat to open.
  const [failedChats, setFailedChats] = useState<string[]>([]);
  useEffect(() => {
    const check = () => {
      supabase
        .from("beeper_outbox")
        .select("id", { count: "exact", head: true })
        .in("status", ["queued", "sending"])
        .is("sent_at", null)
        .lt("created_at", new Date(Date.now() - 60_000).toISOString())
        .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString())
        .then(({ count }) => setQueuedChats(count ?? 0));
      supabase
        .from("beeper_outbox")
        .select("chat_id")
        .eq("status", "failed")
        .gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString())
        .then(({ data }) =>
          setFailedChats(
            ((data ?? []) as { chat_id: string }[]).map((r) => r.chat_id),
          ),
        );
    };
    check();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, 180_000);
    return () => clearInterval(id);
  }, [supabase, reading]);
  // Meetings still to come, soonest first, for "Add to agenda".
  const comingMeetings = events
    .filter((e) => !e.all_day && Date.parse(e.ends_at ?? e.starts_at) > now)
    .slice(0, 30);
  const meeting = events.find((e) => e.event_id === meetingId) ?? null;
  async function addToAgenda(
    e: (typeof events)[number],
    body: string,
    from: { source: string; label: string },
  ) {
    const row = await addAgendaItem(
      e,
      body,
      agendaFor(e, agenda, events, now),
      from,
    );
    if ("error" in row) return setToast(row.error);
    setAgenda((a) => [...a, row]);
    setToast(`Added to ${e.title || "the meeting"}`);
  }
  const chats = useMemo(
    () =>
      chatsIn.map((c) => {
        if (readNow[c.id] && !c.readAt)
          c = { ...c, flag: "read", readAt: readNow[c.id] };
        const at = sentAt[c.id];
        if (!at || (c.mineAt && c.mineAt >= at)) return c;
        if (c.theirsAt && c.theirsAt > at) return c;
        return { ...c, unread: 0, mineAt: at };
      }),
    [chatsIn, sentAt, readNow],
  );
  const readingEmail =
    reading?.kind === "email"
      ? emails.find((e) => e.msg_id === reading.id)
      : undefined;
  // Search (Kai, 7 Dec 2026), and a chat opened from it that isn't on the desk.
  const [searching, setSearching] = useState(false);
  const [foundChat, setFoundChat] = useState<DeskChat | null>(null);
  // Search inside each card (Kai, 8 Dec 2026: "specific search as well for
  // each of the 4 tabs").
  const [find, setFind] = useState({
    today: "",
    actions: "",
    inbox: "",
    chats: "",
  });
  const setFindFor = (k: keyof typeof find) => (v: string) =>
    setFind((f) => ({ ...f, [k]: v }));
  const readingChat =
    reading?.kind === "chat"
      ? (chats.find((c) => c.id === reading.id) ??
        (foundChat?.id === reading.id ? foundChat : undefined))
      : undefined;

  // Landing page cookie + fresh data every 3 minutes while the tab is open
  // (was every minute; Kai, 9 Dec 2026: keep Supabase on the free plan).
  useEffect(() => {
    document.cookie = DESK_COOKIE;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 180_000);
    return () => clearInterval(id);
  }, [router]);

  // On a computer the desk fills the window under the Hub's top bar and the
  // cards scroll inside themselves (Kai, 7 Dec 2026: "keep it desktop
  // dimensions"). Phones and tablets just stack.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      if (window.innerWidth < 1024) {
        el.style.height = "";
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(620, window.innerHeight - top - 12)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    const ro = new ResizeObserver(fit);
    const header = document.querySelector("header");
    if (header) ro.observe(header);
    return () => {
      window.removeEventListener("resize", fit);
      ro.disconnect();
    };
  }, []);

  // Kai, 7 Dec 2026: "mark as read for some chats that don't require a
  // reply". Off the list until something new arrives.
  function chatRead(id: string) {
    setReadNow((m) => ({ ...m, [id]: new Date().toISOString() }));
    setToast("Marked as read");
    supabase.rpc("desk_chat_read", { p_chat: id }).then(({ error }) => {
      if (error) {
        setReadNow((m) => {
          const n = { ...m };
          delete n[id];
          return n;
        });
        setToast("Couldn't mark that as read");
      }
    });
  }

  function dismiss(kind: "email" | "chat", id: string) {
    setHidden((h) => new Set(h).add(`${kind}:${id}`));
    // Supabase requests are lazy: .then() makes it run.
    supabase.rpc("desk_dismiss", { p_kind: kind, p_id: id }).then(() => {});
  }

  const NO_MARK: Mark = { starred: false, snooze: null };
  const emailRef = (e: DeskEmail) => e.thread_id || e.msg_id;
  const markOf = (kind: "email" | "chat", ref: string) =>
    marks[`${kind}:${ref}`] ?? NO_MARK;
  // Snoozed and not due yet / due back now.
  const asleep = (m: Mark) => !!m.snooze && Date.parse(m.snooze) > now;
  const woke = (m: Mark) => !!m.snooze && Date.parse(m.snooze) <= now;
  // Back on its day at the top, then starred, then the rest as they were.
  function pinned<T>(list: T[], mark: (x: T) => Mark) {
    const rank = (x: T) => (woke(mark(x)) ? 0 : mark(x).starred ? 1 : 2);
    return list
      .map((x, i) => ({ x, i }))
      .sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i)
      .map((a) => a.x);
  }
  function setMark(kind: "email" | "chat", ref: string, patch: Partial<Mark>) {
    const key = `${kind}:${ref}`;
    const before = marks[key];
    const next = { ...(before ?? NO_MARK), ...patch };
    setMarks((m) => ({ ...m, [key]: next }));
    if ("snooze" in patch) {
      const open =
        kind === "email"
          ? readingEmail && emailRef(readingEmail) === ref
          : reading?.kind === "chat" && reading.id === ref;
      if (patch.snooze && open) setReading(null);
      setToast(
        patch.snooze
          ? `Snoozed until ${wakeLabel(patch.snooze, tz)}, 8 am`
          : "Back on the desk",
      );
    }
    supabase
      .from("desk_marks")
      .upsert(
        {
          kind,
          ref,
          starred: next.starred,
          snooze_until: next.snooze,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,kind,ref" },
      )
      .then(({ error }) => {
        if (!error) return;
        setMarks((m) => {
          const n = { ...m };
          if (before) n[key] = before;
          else delete n[key];
          return n;
        });
        setToast("Couldn't save that. Try again.");
      });
  }
  // Star + Reply later, for a row's hover bar and the pop-ups.
  function markTools(kind: "email" | "chat", ref: string, inReader = false) {
    const m = markOf(kind, ref);
    const em =
      kind === "email" ? emails.find((x) => emailRef(x) === ref) : null;
    const ch = kind === "chat" ? chats.find((x) => x.id === ref) : null;
    const from =
      kind === "email"
        ? {
            source: `email:${ref}`,
            label:
              em?.from_name || em?.from_email
                ? `${em.from_name || em.from_email}'s email`
                : "an email",
          }
        : { source: `chat:${ref}`, label: `the ${ch?.title || "chat"} chat` };
    const suggestion =
      kind === "email"
        ? em?.subject || `Email from ${em?.from_name || em?.from_email || ""}`
        : `Follow up: ${ch?.title || "chat"}`;
    return (
      <>
        {/* Not on chats (Kai, 8 Dec 2026: "Take away add agenda button on chats"). */}
        {kind === "email" && (
          <AgendaMenu
            meetings={comingMeetings}
            tz={tz}
            suggestion={suggestion}
            from={from}
            onAdd={addToAgenda}
            label={inReader}
            align={inReader ? "left" : "right"}
          />
        )}
        <StarButton
          on={m.starred}
          onClick={() => setMark(kind, ref, { starred: !m.starred })}
        />
        <SnoozeMenu
          tz={tz}
          now={now}
          snooze={m.snooze}
          label={inReader}
          align={inReader ? "left" : "right"}
          onSnooze={(until) => setMark(kind, ref, { snooze: until })}
        />
      </>
    );
  }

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
  const waiting = (c: DeskChat) =>
    c.flag !== "read" &&
    (c.unread > 0 || (!!c.theirsAt && (!c.mineAt || c.theirsAt > c.mineAt)));
  const chatMark = (c: DeskChat) => markOf("chat", c.id);
  // Back from a snooze and not answered since.
  const chatBack = (c: DeskChat) => {
    const m = chatMark(c);
    return woke(m) && (!c.mineAt || c.mineAt < m.snooze!);
  };
  const snoozedChats = chats.filter((c) => asleep(chatMark(c)));
  const keptChats = pinned(
    chats.filter(
      (c) =>
        !asleep(chatMark(c)) &&
        (chatBack(c) || (c.tag !== "other" && waiting(c))),
    ),
    chatMark,
  );
  const kept = new Set(keptChats.map((c) => c.id));
  const repliedChats = chats.filter(
    (c) =>
      !kept.has(c.id) &&
      !asleep(chatMark(c)) &&
      c.tag !== "other" &&
      !waiting(c) &&
      c.flag !== "read",
  );
  const otherChats = chats.filter(
    (c) =>
      !kept.has(c.id) &&
      !asleep(chatMark(c)) &&
      c.tag === "other" &&
      c.unread > 0 &&
      c.flag !== "read",
  );

  const emailLive =
    link?.lastSeenAt && now - Date.parse(link.lastSeenAt) < 20 * 60_000;
  const chatsLive =
    beeper?.lastSeenAt && now - Date.parse(beeper.lastSeenAt) < 10 * 60_000;

  async function tidyEmail(id: string, mode: "read" | "archive") {
    setGone((g) => new Set(g).add(id));
    if (reading?.kind === "email" && reading.id === id) setReading(null);
    const { error } = await supabase.rpc("desk_queue_reply", {
      p_msg: id,
      p_body: "",
      p_mode: mode,
      p_all: false,
    });
    if (error) {
      setGone((g) => {
        const n = new Set(g);
        n.delete(id);
        return n;
      });
      setToast(
        /function|schema cache/i.test(error.message)
          ? "Paste email_replies.sql into Supabase first, then this works."
          : "Couldn't do that. Try again.",
      );
    } else {
      setToast(
        mode === "archive"
          ? "Archived. Gmail catches up within a few minutes."
          : "Marked as read. Gmail catches up within a few minutes.",
      );
    }
  }

  async function removeAction(id: string) {
    setDone((s) => new Set(s).add(id));
    const r = await dismissTask(id);
    if (r.error) {
      setDone((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      setToast(r.error);
    }
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const emailMark = (e: DeskEmail) => markOf("email", emailRef(e));
  const allMail = emails.filter((e) => !gone.has(e.msg_id));
  // Snoozed emails stay off the desk (and out of the progress bar) until
  // their day.
  const snoozedEmails = allMail.filter((e) => asleep(emailMark(e)));
  // Pressing emails first (Kai, 8 Dec 2026: "should auto flag anything
  // pressing"), then back-from-snooze and starred, then newest.
  const isPressing = (e: DeskEmail) =>
    e.flag === "pressing" && !hidden.has(`email:${e.msg_id}`);
  const inbox = pinned(
    allMail.filter((e) => !asleep(emailMark(e))),
    emailMark,
  )
    .map((x, i) => ({ x, i }))
    .sort(
      (a, b) => Number(isPressing(b.x)) - Number(isPressing(a.x)) || a.i - b.i,
    )
    .map((a) => a.x);

  // What each card shows once its own search box has words in it.
  const evText = (e: DeskEvent) => [e.title, e.location];
  const showTodays = todays.filter((e) => matches(find.today, evText(e)));
  const showLater = later.filter((e) => matches(find.today, evText(e)));
  const showLaterByDay = new Map<string, DeskEvent[]>();
  for (const e of showLater) {
    const k = dayKey(e.starts_at, tz);
    showLaterByDay.set(k, [...(showLaterByDay.get(k) ?? []), e]);
  }
  const showActions = openActions.filter((a) =>
    matches(find.actions, [a.title, a.detail, a.where]),
  );
  const mailText = (e: DeskEmail) => [
    e.from_name,
    e.from_email,
    e.subject,
    e.gist,
    e.snippet,
  ];
  const showInbox = inbox.filter((e) => matches(find.inbox, mailText(e)));
  const showSnoozedEmails = snoozedEmails.filter((e) =>
    matches(find.inbox, mailText(e)),
  );
  const chatFields = (c: DeskChat) => [
    c.title,
    c.network,
    c.gist,
    chatText(c.preview),
  ];
  const chatHit = (c: DeskChat) => matches(find.chats, chatFields(c));
  const showKept = keptChats.filter(chatHit);
  const showReplied = repliedChats.filter(chatHit);
  const showOther = otherChats.filter(chatHit);
  const showSnoozedChats = snoozedChats.filter(chatHit);

  // Today's replies (Kai, 7 Dec 2026: "a progress bar … how many I still
  // have to reply to for the day"; then "why does it say 3 … when there are
  // clearly more unread?"). Left = everything still waiting on you; done =
  // what you replied to, marked read or archived today.
  const isToday = (iso?: string | null) => !!iso && dayKey(iso, tz) === today;
  const emailsDone = new Set([
    ...sentEmails.filter((s) => isToday(s.at)).map((s) => s.msg),
    ...gone,
  ]).size;
  const emailsLeft = inbox.length;
  const chatsDone = chats.filter(
    (c) =>
      c.tag !== "other" &&
      !waiting(c) &&
      (isToday(c.readAt) || (isToday(c.mineAt) && isToday(c.theirsAt))),
  ).length;

  // Kai, 6 Dec 2026: "look more modern, looks like a mid two thousands flash
  // game atm". Clean cards on a soft grey background (was a wooden desk with
  // a mug, sticky notes, a legal pad, a letter tray and a phone). Covers the
  // whole window (its own slim bar replaces the Hub's header); on a computer
  // the four cards scroll inside themselves, on a phone they stack.
  return (
    // Inside the Hub now (Kai, 7 Dec 2026: "a section IN the hub"), as wide
    // as the window rather than the Hub's narrow column.
    <div
      ref={box}
      className="ml-[calc(50%-min(calc(50vw-0.75rem),900px))] flex w-[min(calc(100vw-1.5rem),1800px)] flex-col text-navy"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl bg-[var(--desk-bg,#f3f4f7)] p-3 ring-1 ring-black/5 sm:p-4 lg:overflow-hidden">
        <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 px-1">
          <h1 className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight">My Desk</span>
            <span className="text-sm text-stone-500">
              {dayName(new Date(now).toISOString(), tz)}
            </span>
          </h1>
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
            <Status
              live={!!emailLive}
              label="Email"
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
                !beeper?.lastSeenAt
                  ? "not set up"
                  : beeper.ok === false
                    ? "Beeper isn't open"
                    : `checked ${ago(beeper.lastSeenAt, now)}${beeper.newestAt ? ` · newest message ${ago(beeper.newestAt, now)}` : ""}`
              }
            />
            {!chatsLive &&
              (PERSONAL ? (
                <ChatsHelp seen={!!beeper?.lastSeenAt} />
              ) : (
                <Link
                  href="/chats?setup=1"
                  className="font-medium text-pink-ink hover:underline"
                >
                  Reconnect chats
                </Link>
              ))}
            {failedChats.length > 0 && (
              <button
                type="button"
                onClick={() => setReading({ kind: "chat", id: failedChats[0] })}
                className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800 hover:bg-red-200"
              >
                {failedChats.length === 1
                  ? "1 chat reply didn't send"
                  : `${failedChats.length} chat replies didn't send`}
              </button>
            )}
            {queuedChats > 0 && (
              <span
                title={
                  chatsLive
                    ? "Your computer is sending them now"
                    : "They'll send once your computer's chat helper is back"
                }
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${chatsLive ? "bg-stone-100 text-stone-600" : "bg-amber-100 text-amber-900"}`}
              >
                {queuedChats === 1
                  ? "1 chat reply waiting to send"
                  : `${queuedChats} chat replies waiting to send`}
              </span>
            )}
            <span className="hidden h-4 w-px bg-stone-200 sm:block" />
            <button
              type="button"
              onClick={() => setSearching(true)}
              aria-label="Search chats, emails and actions"
              title="Search chats, emails and actions"
              className="hover:text-navy"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setSetup(true)}
              className="font-medium hover:text-navy"
            >
              Setup
            </button>
            <button
              type="button"
              onClick={() => setVoice(true)}
              className="font-medium hover:text-navy"
            >
              My voice
            </button>
          </div>
        </header>
        {link?.lastSeenAt &&
          ((!link.scriptId && link.version !== DESK_SCRIPT_VERSION) ||
            (link.oldSeenAt &&
              now - Date.parse(link.oldSeenAt) < 15 * 60_000)) && (
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-yellow/60 px-4 py-2 text-sm">
              <span className="font-semibold">
                {link.oldSeenAt &&
                now - Date.parse(link.oldSeenAt) < 15 * 60_000
                  ? `An old copy of your desk script (version ${link.oldVersion}) is still running.`
                  : "One last update for your desk script: after this it keeps itself up to date."}
              </span>
              <span className="text-stone-700">
                {link.oldSeenAt &&
                now - Date.parse(link.oldSeenAt) < 15 * 60_000
                  ? "Go to script.google.com and delete that older project (click the three dots beside it, then Remove)."
                  : "Click Setup on the right: it takes about two minutes."}
              </span>
              <button
                type="button"
                onClick={() => setSetup(true)}
                className="ml-auto rounded-lg bg-navy px-3 py-1 text-xs font-semibold text-white"
              >
                Setup
              </button>
            </div>
          )}

        {wrongAccount && (
          <WrongAccount
            account={wrongAccount.account}
            home={wrongAccount.home}
          />
        )}
        <FailedSends items={outbox} />

        {/* Top row of tiles removed (Kai, 7 Dec 2026: "Ditch this whole
            row"). Pressing items still show a pink dot in their lists. */}
        <div
          className={`grid shrink-0 gap-4 md:grid-cols-2 lg:min-h-0 lg:flex-1 lg:shrink ${PERSONAL ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}
        >
          <Card
            icon={<CalendarIcon />}
            tint="bg-cyan/15 text-cyan-800"
            title="Today"
            count={todays.length}
            titleHref="https://calendar.google.com/calendar/u/0/r/week"
            more={{
              href: "https://calendar.google.com/calendar/u/0/r/week",
              label: "Calendar",
              external: true,
            }}
            search={{
              value: find.today,
              onChange: setFindFor("today"),
              placeholder: "Search this week's calendar",
            }}
          >
            <Scroll>
              {find.today &&
                showTodays.length === 0 &&
                showLater.length === 0 && (
                  <Empty>Nothing in this week&apos;s calendar matches.</Empty>
                )}
              {!find.today && todays.length === 0 && (
                <Empty>Nothing in your calendar today.</Empty>
              )}
              <ul className="space-y-1">
                {showTodays.map((e) => (
                  <EventRow
                    key={e.event_id}
                    e={e}
                    tz={tz}
                    now={now}
                    agenda={agendaFor(e, agenda, events, now)}
                    onOpen={() => setMeetingId(e.event_id)}
                  />
                ))}
              </ul>
              {showLater.length > 0 && (
                <details
                  key={find.today ? "week-find" : "week-all"}
                  className="mt-3"
                  open={!!find.today || todays.length === 0 || undefined}
                >
                  <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-navy">
                    Rest of the week ({showLater.length})
                  </summary>
                  <div className="mt-2 space-y-3">
                    {[...showLaterByDay.entries()].map(([k, list]) => (
                      <div key={k}>
                        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                          {dayName(list[0].starts_at, tz)}
                        </p>
                        <ul className="space-y-1">
                          {list.map((e) => (
                            <EventRow
                              key={e.event_id}
                              e={e}
                              tz={tz}
                              now={now}
                              agenda={agendaFor(e, agenda, events, now)}
                              onOpen={() => setMeetingId(e.event_id)}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </Scroll>
          </Card>

          {!PERSONAL && (
            <Card
              icon={<CheckIcon />}
              tint="bg-yellow/40 text-navy"
              title="Actions"
              count={openActions.length}
              note={overdue ? `${overdue} overdue` : undefined}
              more={{ href: "/tasks", label: "See all" }}
              search={{
                value: find.actions,
                onChange: setFindFor("actions"),
                placeholder: "Search your actions",
              }}
            >
              <Scroll>
                {addRegionId && (
                  <QuickAddAction
                    regionId={addRegionId}
                    tz={tz}
                    onAdded={(msg) => {
                      setToast(msg);
                      router.refresh();
                    }}
                  />
                )}
                {find.actions && showActions.length === 0 && (
                  <Empty>No actions match.</Empty>
                )}
                {!find.actions && openActions.length === 0 && (
                  <Empty>Nothing due this week.</Empty>
                )}
                <ul className="space-y-1">
                  {showActions.map((a) => {
                    const chip = dueChip(a.dueAt, now);
                    return (
                      <li
                        key={a.id}
                        className="group flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-stone-50"
                      >
                        <TaskDoneBox
                          taskId={a.id}
                          initialDone={false}
                          onChange={(d) => {
                            if (d)
                              setTimeout(
                                () => setDone((s) => new Set(s).add(a.id)),
                                600,
                              );
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug">{a.title}</p>
                          {a.detail && (
                            <p className="text-xs leading-snug text-stone-500">
                              {a.detail}
                            </p>
                          )}
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                            <span
                              className={`rounded-full px-2 py-px font-semibold ${chip.cls}`}
                            >
                              {chip.text}
                            </span>
                            {a.where && <span>{a.where}</span>}
                            {a.minutes && <span>· ~{a.minutes} min</span>}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                          <AgendaMenu
                            meetings={comingMeetings}
                            tz={tz}
                            suggestion={a.title}
                            from={{
                              source: `action:${a.id}`,
                              label: "an action",
                            }}
                            onAdd={addToAgenda}
                          />
                          <MoveTask
                            taskId={a.id}
                            tz={tz}
                            eventAt={null}
                            onMoved={() => {
                              setDone((s) => new Set(s).add(a.id));
                              setToast("Moved. It comes back that morning.");
                            }}
                          />
                          <IconButton
                            label="Remove this action"
                            onClick={() => removeAction(a.id)}
                          >
                            <XIcon />
                          </IconButton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Scroll>
            </Card>
          )}

          <Card
            icon={<MailIcon />}
            tint="bg-pink/10 text-pink-ink"
            title="Inbox"
            count={inbox.length}
            progress={{ done: emailsDone, total: emailsDone + emailsLeft }}
            more={{
              href: "https://mail.google.com/mail/u/0/#inbox",
              label: "Gmail",
              external: true,
            }}
            search={{
              value: find.inbox,
              onChange: setFindFor("inbox"),
              placeholder: "Search your inbox",
            }}
          >
            <Scroll>
              {!link?.lastSeenAt && (
                <Empty>Set up the email script to see your inbox here.</Empty>
              )}
              {find.inbox &&
                showInbox.length === 0 &&
                showSnoozedEmails.length === 0 && (
                  <Empty>No emails match.</Empty>
                )}
              {!find.inbox && link?.lastSeenAt && inbox.length === 0 && (
                <Empty>Inbox zero. Nice.</Empty>
              )}
              <ul className="space-y-1">
                {showInbox.map((e) => {
                  const flagged = isPressing(e);
                  const em = emailMark(e);
                  return (
                    <li
                      key={e.msg_id}
                      className={`group relative rounded-lg hover:bg-stone-50 ${flagged ? "bg-pink/5 ring-1 ring-pink/30" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setReading({ kind: "email", id: e.msg_id })
                        }
                        className="block w-full px-2 py-2 text-left"
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                            {flagged && (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pink" />
                            )}
                            {em.starred && (
                              <StarIcon on className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {e.from_name || e.from_email}
                            </span>
                            {woke(em) && <BackPill />}
                            {e.unread > 1 && (
                              <span className="font-normal text-stone-400">
                                {e.unread}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-[11px] text-stone-400 lg:group-hover:invisible">
                            {ago(e.received_at, now)}
                          </span>
                        </span>
                        {/* Just the AI summary, no subject or preview
                            (Kai, 8 Dec 2026: "I just want a clear summary
                            of the content of the email"). */}
                        {e.gist ? (
                          <span className="line-clamp-2 text-sm text-stone-700">
                            {e.gist}
                          </span>
                        ) : (
                          <span className="block text-xs text-stone-400 italic">
                            Summary on its way…
                          </span>
                        )}
                        {flagged && (
                          <span className="mt-1 flex items-start gap-1.5 text-xs font-medium text-pink-ink">
                            <span className="shrink-0 rounded-full bg-pink px-1.5 py-px text-[10px] font-bold tracking-wide text-white uppercase">
                              Pressing
                            </span>
                            {e.flag_reason && (
                              <span className="line-clamp-2">
                                {e.flag_reason}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                      <div className="absolute right-1 top-1 hidden items-center gap-0.5 rounded-lg bg-white shadow-sm ring-1 ring-black/5 lg:group-hover:flex lg:has-[[aria-expanded=true]]:flex">
                        {markTools("email", emailRef(e))}
                        <IconButton
                          label="Mark as read"
                          onClick={() => tidyEmail(e.msg_id, "read")}
                        >
                          <ReadIcon />
                        </IconButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {showSnoozedEmails.length > 0 && (
                <Snoozed
                  tz={tz}
                  items={showSnoozedEmails.map((e) => ({
                    key: e.msg_id,
                    title: e.from_name || e.from_email || "Email",
                    sub: e.gist || "",
                    until: emailMark(e).snooze!,
                    open: () => setReading({ kind: "email", id: e.msg_id }),
                    back: () => setMark("email", emailRef(e), { snooze: null }),
                  }))}
                />
              )}
            </Scroll>
          </Card>

          <Card
            icon={<ChatIcon />}
            tint="bg-[var(--desk-accent,#2f7cf6)]/10 text-[var(--desk-accent,#2f7cf6)]"
            title="Chats"
            count={keptChats.length}
            progress={{ done: chatsDone, total: chatsDone + keptChats.length }}
            more={PERSONAL ? undefined : { href: "/chats", label: "Open" }}
            search={{
              value: find.chats,
              onChange: setFindFor("chats"),
              placeholder: "Search your chats",
            }}
          >
            <Scroll>
              {!beeper && (
                <Empty>
                  {PERSONAL
                    ? "Your chats show here once Beeper is running on your Mac."
                    : "Connect Beeper on the Chats page."}
                </Empty>
              )}
              {find.chats &&
                showKept.length +
                  showReplied.length +
                  showOther.length +
                  showSnoozedChats.length ===
                  0 && <Empty>No chats match.</Empty>}
              {!find.chats && beeper && keptChats.length === 0 && (
                <Empty>No unread chats.</Empty>
              )}
              <ul className="space-y-1">
                {showKept.map((c) => (
                  <ChatRow
                    key={c.id}
                    c={c}
                    now={now}
                    starred={chatMark(c).starred}
                    back={chatBack(c)}
                    tools={markTools("chat", c.id)}
                    flagged={
                      c.flag === "pressing" && !hidden.has(`chat:${c.id}`)
                    }
                    onOpen={() => setReading({ kind: "chat", id: c.id })}
                    onRead={() => chatRead(c.id)}
                    teams={chatTeams}
                    onSorted={() => router.refresh()}
                  />
                ))}
              </ul>
              {showReplied.length > 0 && (
                <details
                  key={find.chats ? "replied-find" : "replied-all"}
                  className="mt-3"
                  open={!!find.chats || undefined}
                >
                  <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-navy">
                    Replied in the last day ({showReplied.length})
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {showReplied.map((c) => (
                      <ChatRow
                        key={c.id}
                        c={c}
                        now={now}
                        starred={chatMark(c).starred}
                        tools={markTools("chat", c.id)}
                        flagged={false}
                        onOpen={() => setReading({ kind: "chat", id: c.id })}
                        teams={chatTeams}
                        onSorted={() => router.refresh()}
                      />
                    ))}
                  </ul>
                </details>
              )}
              {showOther.length > 0 && (
                <details
                  key={find.chats ? "other-find" : "other-all"}
                  className="mt-3"
                  open={!!find.chats || undefined}
                >
                  <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-navy">
                    {PERSONAL ? "Not personal" : "Not relevant"} (
                    {showOther.length})
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {showOther.map((c) => (
                      <ChatRow
                        key={c.id}
                        c={c}
                        now={now}
                        flagged={false}
                        onOpen={() => setReading({ kind: "chat", id: c.id })}
                        teams={chatTeams}
                        onSorted={() => router.refresh()}
                      />
                    ))}
                  </ul>
                </details>
              )}
              {showSnoozedChats.length > 0 && (
                <Snoozed
                  tz={tz}
                  items={showSnoozedChats.map((c) => ({
                    key: c.id,
                    title: c.title,
                    sub: c.gist || chatText(c.preview) || c.network || "",
                    until: chatMark(c).snooze!,
                    open: () => setReading({ kind: "chat", id: c.id }),
                    back: () => setMark("chat", c.id, { snooze: null }),
                  }))}
                />
              )}
            </Scroll>
          </Card>
        </div>
      </div>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[80] flex justify-center px-4">
          <p className="rounded-full bg-navy px-4 py-2 text-sm text-white shadow-lg">
            {toast}
          </p>
        </div>
      )}

      {meeting && (
        <MeetingView
          event={meeting}
          tz={tz}
          items={agendaFor(meeting, agenda, events, now)}
          setItems={setAgenda}
          onClose={() => setMeetingId(null)}
        />
      )}
      {readingEmail && (
        <EmailReader
          email={readingEmail}
          now={now}
          onClose={() => {
            setReading(null);
            router.refresh();
          }}
          onTidy={(mode) => tidyEmail(readingEmail.msg_id, mode)}
          tools={markTools("email", emailRef(readingEmail), true)}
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
          helperSeenAt={beeper?.lastSeenAt ?? null}
          tools={
            <div className="flex items-center gap-1">
              {markTools("chat", readingChat.id, true)}
            </div>
          }
          teams={chatTeams}
          onRead={
            readingChat.flag !== "read"
              ? () => {
                  chatRead(readingChat.id);
                  setReading(null);
                }
              : undefined
          }
          onSent={() =>
            setSentAt((m) => ({
              ...m,
              [readingChat.id]: new Date().toISOString(),
            }))
          }
          onSorted={() => router.refresh()}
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

      {searching && (
        <Modal onClose={() => setSearching(false)}>
          <DeskSearch
            now={now}
            emails={allMail}
            actions={actions}
            onClose={() => setSearching(false)}
            onOpenChat={(c) => {
              setFoundChat(c);
              setSearching(false);
              setReading({ kind: "chat", id: c.id });
            }}
            onOpenEmail={(id) => {
              setSearching(false);
              setReading({ kind: "email", id });
            }}
          />
        </Modal>
      )}
      {!PERSONAL && <DeskAssistant tz={tz} />}
      {voice && (
        <Modal onClose={() => setVoice(false)}>
          <VoiceMenu />
        </Modal>
      )}
      {setup && (
        <Modal onClose={() => setSetup(false)}>
          <Setup link={link} now={now} />
        </Modal>
      )}
    </div>
  );
}

function Modal({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-navy/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 text-sm text-stone-500 hover:text-navy"
        >
          Close
        </button>
        {children}
      </div>
    </div>
  );
}

function Card({
  icon,
  tint,
  title,
  count,
  note,
  more,
  progress,
  titleHref,
  search,
  children,
}: {
  // Search just this card (Kai, 8 Dec 2026).
  search?: {
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
  };
  // Kai, 7 Dec 2026: "let me open my full calendar if I click this".
  titleHref?: string;
  progress?: { done: number; total: number };
  icon: React.ReactNode;
  tint: string;
  title: string;
  count: number;
  note?: string;
  more?: { href: string; label: string; external?: boolean };
  children: React.ReactNode;
}) {
  const [findOpen, setFindOpen] = useState(false);
  const finding = !!search?.value;
  const closeFind = () => {
    search?.onChange("");
    setFindOpen(false);
  };
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <div className="flex shrink-0 items-center gap-2.5 px-4 pb-2 pt-3.5">
        {titleHref ? (
          <a
            href={titleHref}
            target="_blank"
            rel="noreferrer"
            title="Open your full calendar"
            className="flex items-center gap-2.5 hover:text-navy/70"
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tint}`}
            >
              {icon}
            </span>
            <h2 className="whitespace-nowrap text-[15px] font-semibold tracking-tight">
              {title}
            </h2>
          </a>
        ) : (
          <>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tint}`}
            >
              {icon}
            </span>
            <h2 className="whitespace-nowrap text-[15px] font-semibold tracking-tight">
              {title}
            </h2>
          </>
        )}
        {((count > 0 && !progress) || note) && (
          // Kai, 8 Dec 2026: the badge + pill crowded the header ("clunky"),
          // so the counts are one quiet line that shortens before it wraps.
          <span className="min-w-0 truncate whitespace-nowrap text-xs text-stone-500">
            {note ? (
              <span className="font-semibold text-red-700">{note}</span>
            ) : (
              <b className="font-semibold">{count}</b>
            )}
          </span>
        )}
        {search && (
          <button
            type="button"
            aria-label={`Search ${title}`}
            title={`Search ${title}`}
            aria-pressed={findOpen || finding}
            onClick={() =>
              findOpen || finding ? closeFind() : setFindOpen(true)
            }
            className={`ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-stone-100 hover:text-navy ${findOpen || finding ? "bg-stone-100 text-navy" : "text-stone-400"}`}
          >
            <SearchIcon />
          </button>
        )}
        {more &&
          (more.external ? (
            <a
              href={more.href}
              target="_blank"
              rel="noreferrer"
              className={`${search ? "" : "ml-auto "}shrink-0 whitespace-nowrap text-xs text-stone-400 hover:text-navy`}
            >
              {more.label} ↗
            </a>
          ) : (
            <Link
              href={more.href}
              className={`${search ? "" : "ml-auto "}shrink-0 whitespace-nowrap text-xs text-stone-400 hover:text-navy`}
            >
              {more.label}
            </Link>
          ))}
      </div>
      {search && (findOpen || finding) && (
        <div className="shrink-0 px-4 pb-2">
          <input
            type="search"
            autoFocus
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                closeFind();
              }
            }}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm outline-none focus:border-navy/40 focus:bg-white"
          />
        </div>
      )}
      {progress && progress.total > 0 && !finding && <ReplyBar {...progress} />}
      {children}
    </section>
  );
}

// How many of today's replies are done (fills as you reply).
function ReplyBar({ done, total }: { done: number; total: number }) {
  const left = total - done;
  const all = left <= 0;
  return (
    <div className="shrink-0 px-4 pb-2">
      <div className="flex items-baseline justify-between text-[11px] text-stone-500">
        <span className={all ? "font-semibold text-cyan-700" : ""}>
          {all ? "All clear for today" : `${left} left to clear today`}
        </span>
        <span>
          {done} of {total} done
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div
          className={`h-full rounded-full transition-all ${all ? "bg-cyan" : "bg-pink"}`}
          style={{ width: `${Math.round((done / total) * 100)}%` }}
        />
      </div>
    </div>
  );
}

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-h-[60vh] min-h-0 flex-1 overflow-y-auto px-2 pb-3 lg:max-h-none">
      {children}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-navy ${className}`}
    >
      {children}
    </button>
  );
}

const icon = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
function XIcon() {
  return (
    <svg {...icon}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
function MailIcon() {
  return (
    <svg {...icon} width={14} height={14}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...icon} width={14} height={14}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}
function CalendarIcon() {
  return (
    <svg {...icon} width={14} height={14}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg {...icon} width={14} height={14}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
function ReadIcon() {
  return (
    <svg {...icon}>
      <path d="M3 9.5 12 4l9 5.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path d="m3 10 9 6 9-6" />
    </svg>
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
    <span className="flex items-center gap-1.5" title={`${label}: ${detail}`}>
      <span
        className={`h-2 w-2 rounded-full ${live ? "bg-green-500" : "bg-amber-400"}`}
      />
      {label}
      <span className="hidden text-stone-400 sm:inline">· {detail}</span>
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-2 text-sm text-stone-400">{children}</p>;
}

function EventRow({
  e,
  tz,
  now,
  agenda,
  onOpen,
}: {
  e: DeskEvent;
  tz: string;
  now: number;
  agenda: AgendaItem[];
  onOpen: () => void;
}) {
  const on =
    !e.all_day &&
    Date.parse(e.starts_at) <= now &&
    (!e.ends_at || Date.parse(e.ends_at) > now);
  const past = !e.all_day && e.ends_at && Date.parse(e.ends_at) <= now;
  const open = agenda.filter((i) => !i.done_at);
  // On now or starting within the hour: show what's still to cover.
  const soon =
    !e.all_day && !past && Date.parse(e.starts_at) - now < 36e5 && open.length;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full gap-3 rounded-lg px-2 py-2 text-left hover:bg-stone-50 ${on ? "bg-cyan/10" : ""} ${past ? "opacity-50" : ""}`}
      >
        <span
          className={`w-1 shrink-0 rounded-full ${on ? "bg-cyan" : "bg-stone-200"}`}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold text-stone-500">
            {e.all_day ? "All day" : time(e.starts_at, tz)}
            {on && <span className="ml-1.5 text-cyan-700">Now</span>}
            {agenda.length > 0 && !soon && (
              <span className="ml-1.5 font-medium text-stone-400">
                ·{" "}
                {open.length === 0
                  ? "Agenda covered"
                  : `${open.length} on the agenda`}
              </span>
            )}
          </span>
          <span className="block text-sm leading-snug">
            {e.title || "(no title)"}
          </span>
          {e.location && (
            <span className="block truncate text-xs text-stone-500">
              {e.location}
            </span>
          )}
          {soon ? (
            <span className="mt-1 block space-y-0.5 border-l-2 border-cyan/60 pl-2">
              {open.slice(0, 4).map((i) => (
                <span key={i.id} className="block truncate text-xs text-navy">
                  {i.body}
                </span>
              ))}
              {open.length > 4 && (
                <span className="block text-[11px] text-stone-400">
                  + {open.length - 4} more
                </span>
              )}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

export function ChatRow({
  c,
  now,
  flagged,
  onOpen,
  onRead,
  teams,
  onSorted,
  starred = false,
  back = false,
  tools,
}: {
  starred?: boolean;
  back?: boolean;
  tools?: React.ReactNode;
  c: DeskChat;
  now: number;
  flagged: boolean;
  onOpen: () => void;
  onRead?: () => void;
  teams: { id: string; name: string }[];
  onSorted: () => void;
}) {
  return (
    <li className="group relative">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        className={`block w-full cursor-pointer rounded-lg px-2 py-2 text-left hover:bg-stone-50 ${flagged ? "bg-pink/5" : ""}`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            {flagged && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pink" />
            )}
            {starred && <StarIcon on className="h-3.5 w-3.5 shrink-0" />}
            <span className="truncate">{c.title}</span>
            {back && <BackPill />}
          </span>
          {c.unread > 0 && (
            <span className="shrink-0 rounded-full bg-[var(--desk-accent,#2f7cf6)] px-1.5 text-[11px] font-bold text-white">
              {c.unread}
            </span>
          )}
        </span>
        <span className="flex items-baseline justify-between gap-2 text-[11px] text-stone-500">
          <span className="flex min-w-0 items-baseline truncate">
            <ChatTagPicker
              key={`${c.tag ?? ""}:${c.team ?? ""}`}
              chat={c}
              teams={teams}
              onSorted={onSorted}
              short
            />
            {c.network && <span className="truncate">&nbsp;· {c.network}</span>}
          </span>
          <span className="shrink-0">{c.at ? ago(c.at, now) : ""}</span>
        </span>
        {flagged && c.reason ? (
          <span className="block text-xs font-medium text-pink-ink">
            {c.reason}
          </span>
        ) : (
          (c.gist || c.preview) && (
            <span className="line-clamp-1 text-xs text-stone-500">
              {c.gist || chatText(c.preview)}
            </span>
          )
        )}
      </div>
      {(onRead || tools) && (
        <div className="absolute right-1 top-1 hidden items-center gap-0.5 rounded-lg bg-white shadow-sm ring-1 ring-black/5 lg:group-hover:flex lg:has-[[aria-expanded=true]]:flex">
          {tools}
          {onRead && (
            <IconButton label="Mark as read" onClick={onRead}>
              <ReadIcon />
            </IconButton>
          )}
        </div>
      )}
    </li>
  );
}

// Came back from a snooze today.
function BackPill() {
  return (
    <span className="shrink-0 rounded-full bg-cyan/20 px-1.5 text-[10px] font-semibold text-navy">
      Back
    </span>
  );
}

// Things put off with Reply later, folded at the bottom of their card.
function Snoozed({
  tz,
  items,
}: {
  tz: string;
  items: {
    key: string;
    title: string;
    sub: string;
    until: string;
    open: () => void;
    back: () => void;
  }[];
}) {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-navy">
        Snoozed ({items.length})
      </summary>
      <ul className="mt-1 space-y-1">
        {[...items]
          .sort((a, b) => a.until.localeCompare(b.until))
          .map((i) => (
            <li
              key={i.key}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-stone-50"
            >
              <button
                type="button"
                onClick={i.open}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-sm font-semibold">
                  {i.title}
                </span>
                <span className="block truncate text-xs text-stone-500">
                  {i.sub}
                </span>
              </button>
              <span className="shrink-0 text-[11px] text-stone-400">
                {wakeLabel(i.until, tz)}
              </span>
              <button
                type="button"
                onClick={i.back}
                className="shrink-0 text-[11px] font-medium text-pink-ink hover:underline"
              >
                Bring back
              </button>
            </li>
          ))}
      </ul>
    </details>
  );
}

function Setup({ link, now }: { link: DeskLink | null; now: number }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [token, setToken] = useState(link?.token ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  // The personal desk opens Google's script page in the personal account
  // (authuser), so it isn't made in the work Gmail by mistake.
  const [me, setMe] = useState("");
  useEffect(() => {
    if (!PERSONAL) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setMe(data.session?.user.email ?? ""));
  }, [supabase]);
  const newProject = `https://script.google.com/home/projects/create${me ? `?authuser=${encodeURIComponent(me)}` : ""}`;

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
        "Start again with a new script? The one in Google stops working until you paste the new one in.",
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
        `Disconnect? This forgets your email and calendar ${PERSONAL ? "on the desk" : "in the Hub"}, and the script in Google switches itself off.`,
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

  // The self-updating loader is in (0306): nothing to do but read status.
  const selfUpdating = !!link?.scriptId;
  const connected = !!link?.lastSeenAt;
  const projectUrl = link?.scriptId
    ? `https://script.google.com/home/projects/${link.scriptId}/edit`
    : "https://script.google.com/home";
  const needsGmailApi = /Gmail API/i.test(link?.error ?? "");

  const copyButton = (
    <button
      type="button"
      onClick={copy}
      className="rounded-lg bg-pink px-3 py-1.5 text-sm font-semibold text-white"
    >
      {copied ? "Copied" : "Copy the script"}
    </button>
  );

  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
      <h2 className="font-bold">Your email and calendar</h2>
      {connected && (
        <p className="text-sm text-stone-600">
          Connected{link?.account ? ` as ${link.account}` : ""}, last sent{" "}
          {ago(link!.lastSeenAt!, now)}.
          {selfUpdating && " It keeps itself up to date."}
        </p>
      )}
      {link?.error && (
        <p className="text-sm text-red-700">
          {needsGmailApi ? (
            <>
              <b>Your desk can&apos;t read Gmail yet.</b> One fix, once:
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-stone-700">
                <li>
                  Open{" "}
                  <a
                    href={projectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    your desk project
                  </a>{" "}
                  (it opens Google&apos;s script page in a new tab).
                </li>
                <li>
                  <GmailStep />
                </li>
                <li>
                  <TurnOnStep />
                </li>
              </ol>
            </>
          ) : (
            <>
              Something went wrong last time it checked your email ({link.error}
              ). Try Setup → More → Start again with a new script.
            </>
          )}
        </p>
      )}

      {!token && (
        <div className="space-y-2">
          <p className="text-sm text-stone-600">
            Your inbox and calendar on the desk, and replies sent from your
            Gmail. It takes about two minutes, once.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={makeToken}
            className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Making it…" : "Make my script"}
          </button>
        </div>
      )}

      {token && !selfUpdating && connected && (
        <div className="space-y-2 rounded-xl bg-yellow/40 p-3">
          <p className="text-sm font-semibold text-navy">
            One last update. After this it keeps itself up to date.
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
            <li>{copyButton}</li>
            <li>
              <PasteStep
                where={
                  <>
                    Open{" "}
                    <a
                      href="https://script.google.com/home"
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      your desk project
                    </a>{" "}
                    (the one that&apos;s working now).
                  </>
                }
              />
            </li>
            <li>
              <TurnOnStep />
            </li>
          </ol>
          <p className="text-xs text-stone-500">
            Got other desk projects at script.google.com? You can delete them:
            they stop working on their own once this one is on.
          </p>
        </div>
      )}

      {token && !connected && (
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-stone-700">
          <li>{copyButton}</li>
          <li>
            <PasteStep
              where={
                <>
                  Click{" "}
                  <a
                    href={newProject}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    this link
                  </a>{" "}
                  {PERSONAL && me ? (
                    <>
                      . It opens a new script page in <b>{me}</b>. If Google
                      shows a different account, switch to {me} first (your
                      picture, top right).
                    </>
                  ) : (
                    <>
                      while signed in to the Gmail you want on the desk. Google
                      opens a new script page.
                    </>
                  )}
                </>
              }
            />
          </li>
          <li>
            <GmailStep />
          </li>
          <li>
            <TurnOnStep />
          </li>
          <li>
            <AllowStep />
          </li>
        </ol>
      )}

      {token && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-stone-500 hover:text-navy">
            More
          </summary>
          <div className="mt-3 space-y-3">
            {!connected && <ScriptWalkthrough />}
            <div className="flex flex-wrap gap-3 text-xs text-stone-500">
              {selfUpdating && (
                <a
                  href={projectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Open your desk project
                </a>
              )}
              {selfUpdating && (
                <button type="button" onClick={copy} className="underline">
                  {copied ? "Copied" : "Copy the script again"}
                </button>
              )}
              <button
                type="button"
                onClick={makeToken}
                disabled={busy}
                className="underline"
              >
                Start again with a new script
              </button>
              {link && (
                <button
                  type="button"
                  onClick={disconnect}
                  className="underline"
                >
                  Disconnect
                </button>
              )}
            </div>
            <p className="text-xs text-stone-500">
              Keep the script to yourself: it lets anything that has it send
              email to your desk. Only one copy runs: starting it in another
              project switches the old one off.
            </p>
            <pre className="max-h-40 overflow-auto rounded-lg bg-stone-100 p-3 text-[11px] leading-snug text-stone-700">
              {script}
            </pre>
          </div>
        </details>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {connected && !PERSONAL && <ExtraInboxes now={now} />}
    </section>
  );
}

type ExtraInbox = {
  id: number;
  account: string | null;
  last_seen_at: string | null;
  last_error: string | null;
};

// Other Gmail accounts Lana can search (0307; Kai, 9 Dec 2026: join@
// "I don't want to see it in my emails but I want it in the context").
function ExtraInboxes({ now }: { now: number }) {
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState<ExtraInbox[] | null>(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase
      .from("desk_context_links")
      .select("id, account, last_seen_at, last_error")
      .order("created_at")
      .then(({ data, error }) => setList(error ? [] : (data ?? [])));
  }, [supabase, tick]);

  async function add() {
    setError("");
    const { data, error } = await supabase.rpc("desk_new_context_link");
    if (error)
      return setError(
        /function|does not exist/i.test(error.message)
          ? "This needs the Hub's database update first (desk_context_accounts.sql)."
          : "Couldn't make it. Try again.",
      );
    setToken(data as string);
  }
  async function remove(id: number) {
    if (!confirm("Remove this inbox? Lana stops searching it.")) return;
    await supabase.rpc("desk_remove_context_link", { p_id: id });
    setTick((t) => t + 1);
  }
  async function copy() {
    await navigator.clipboard.writeText(
      deskScript({
        url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
        apiKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        token,
        context: true,
      }),
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const live = (list ?? []).filter((l) => l.last_seen_at || l.account);
  return (
    <div className="space-y-2 border-t border-stone-100 pt-3">
      <h3 className="text-sm font-semibold">Other inboxes for Lana</h3>
      <p className="text-xs text-stone-500">
        Lana searches these when you ask her something. They don&apos;t show on
        your desk.
      </p>
      {live.map((l) => (
        <div key={l.id} className="flex items-center gap-2 text-sm">
          <span className="font-medium">{l.account ?? "Starting…"}</span>
          <span className="text-xs text-stone-500">
            {l.last_seen_at ? `checked ${ago(l.last_seen_at, now)}` : ""}
          </span>
          <button
            type="button"
            onClick={() => remove(l.id)}
            className="ml-auto text-xs text-stone-400 underline"
          >
            Remove
          </button>
          {l.last_error && (
            <span className="basis-full text-xs text-red-700">
              {/Gmail API/i.test(l.last_error)
                ? "Can't read that Gmail yet: open its script page, click + next to Services on the left, pick Gmail API, click Add. Then choose start in the box next to Debug and click ▷ Run."
                : l.last_error}
            </span>
          )}
        </div>
      ))}
      {!token ? (
        <button
          type="button"
          onClick={add}
          className="rounded-lg px-3 py-1.5 text-sm font-semibold text-navy ring-1 ring-navy/30 hover:bg-stone-50"
        >
          Add an inbox
        </button>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
          <li>
            <button
              type="button"
              onClick={copy}
              className="rounded-lg bg-pink px-3 py-1.5 text-sm font-semibold text-white"
            >
              {copied ? "Copied" : "Copy the script"}
            </button>
          </li>
          <li>
            <PasteStep
              where={
                <>
                  Sign in to that Gmail account, then click{" "}
                  <a
                    href="https://script.google.com/home/projects/create"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    this link
                  </a>
                  . Google opens a new script page.
                </>
              }
            />
          </li>
          <li>
            <GmailStep />
          </li>
          <li>
            <TurnOnStep />
          </li>
          <li>
            <AllowStep />{" "}
            <button
              type="button"
              onClick={() => {
                setToken("");
                setTick((t) => t + 1);
              }}
              className="text-xs text-stone-500 underline"
            >
              Done
            </button>
          </li>
        </ol>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

// "+ Add an action" on the desk (Kai, 8 Dec 2026: "Want to be able to add
// actions from the actions panel"): a name and a due date make a one-off
// RSL action (add_region_task 'once', 15 min), the same kind the Actions
// tab's "+ Add an action" makes.
function QuickAddAction({
  regionId,
  tz,
  onAdded,
}: {
  regionId: string;
  tz: string;
  onAdded: (msg: string) => void;
}) {
  const todayKey = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(todayKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    if (!title.trim()) return setError("Give it a name.");
    setBusy(true);
    setError("");
    const { data, error } = await createClient().rpc("add_region_task", {
      p_region: regionId,
      p_title: title.trim(),
      p_minutes: 15,
      p_how: "once",
      p_due: new Date(`${due}T23:59:00`).toISOString(),
    });
    setBusy(false);
    if (error || !data) return setError("Couldn't add it. Try again.");
    const days = Math.round(
      (Date.parse(`${due}T00:00:00`) - Date.parse(`${todayKey()}T00:00:00`)) /
        86_400_000,
    );
    onAdded(
      days > 7 ? "Added. It shows here in the week it's due." : "Action added.",
    );
    setTitle("");
    setDue(todayKey());
    setOpen(false);
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-1 w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-stone-400 hover:bg-stone-50 hover:text-navy"
      >
        + Add an action
      </button>
    );
  return (
    <div className="mb-2 space-y-2 rounded-lg bg-stone-50 p-2 ring-1 ring-stone-200">
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") add();
          if (e.key === "Escape") setOpen(false);
        }}
        maxLength={80}
        placeholder="What needs doing?"
        className="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm focus:border-navy/40 focus:outline-none"
      />
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-stone-500">
          Due
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="rounded-lg border border-stone-200 bg-white px-1.5 py-1 text-xs"
          />
        </label>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-stone-400 hover:text-navy"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy || !title.trim()}
          onClick={add}
          className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
        >
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

// Every word of the search has to appear somewhere in the item.
function matches(q: string, fields: (string | null | undefined)[]) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className="h-3.5 w-3.5"
      aria-hidden
    >
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m13 13 4 4" />
    </svg>
  );
}

// Personal desk: what "Chats · not set up" means (Kai, 9 Dec 2026: "Can't
// click this"). Chats come from the same Beeper helper on the Mac as the
// work desk; a helper older than 2026-12-09b doesn't know about this desk
// yet and needs its install line run once (from the Hub's Chats setup, which
// has the link code; the Keychain token is reused, so nothing is asked).
function ChatsHelp({ seen }: { seen: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="font-medium text-pink-ink hover:underline"
      >
        {seen ? "Chats not coming through?" : "Set up chats"}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/30 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 text-sm text-stone-700 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-navy">
              Your chats come from your Mac
            </h2>
            <p>
              There&apos;s nothing separate to set up. The same Beeper helper
              that feeds your work desk sends your personal chats here too.
            </p>
            {seen ? (
              <ol className="list-decimal space-y-1 pl-5">
                <li>Make sure Beeper is open on your Mac.</li>
                <li>Make sure the Mac is awake (lid open).</li>
                <li>Give it a minute, then refresh this page.</li>
              </ol>
            ) : (
              <>
                <p>The helper just needs a one-time update:</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>
                    Open the{" "}
                    <a
                      href="https://wtf-movement-hub.vercel.app/chats?setup=1"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-pink-ink underline"
                    >
                      chats setup in the Hub
                    </a>{" "}
                    (signed in as your work account).
                  </li>
                  <li>Click Get my install line, then Copy the line.</li>
                  <li>
                    Open Terminal on your Mac, paste it, and press Return. It
                    won&apos;t ask for anything.
                  </li>
                  <li>
                    Within a minute your chats start appearing here under To
                    sort. Mark the ones you want as Personal.
                  </li>
                </ol>
              </>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
