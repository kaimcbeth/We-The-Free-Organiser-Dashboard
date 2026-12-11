"use client";

// RSL panel on My Desk (Kai, 11 Dec 2026: "a specific little panel for the
// 4 people I line manage - Ewan, Shova, Merita and Nathe (the RSLs)": "a
// running thing of what they're up to pulled from their weekly standups but
// also my notes I take manually with them", their photos from the team
// page, notes typed or spoken, and smart: current focus, open loops,
// nudges, 1:1 prep, wins). 0313: desk_rsls / desk_rsl_entries /
// desk_rsl_loops / desk_rsl_briefs (own rows only, so it's private to the
// desk's owner); standups are copied from the staff Discord's
// #weekly-standup as it syncs through Beeper. Lana's read (focus, wins,
// prep, new loops) comes from the desk-rsl Edge Function, run whenever a
// newer entry than her last read is here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { DeskChat, DeskEvent } from "./desk";

export type Rsl = {
  id: string;
  name: string;
  role: string | null;
  region_ids: string[];
  photo_url: string | null;
  discord_name: string | null;
  dm_chat_id: string | null;
  sort_order: number;
};
type Entry = {
  id: string;
  rsl_id: string;
  kind: "standup" | "note" | "one_to_one";
  body: string;
  spoken: boolean;
  at: string;
  edited_at: string | null;
};
type Loop = {
  id: string;
  rsl_id: string;
  text: string;
  owner: "them" | "me";
  origin: "manual" | "lana";
  done_at: string | null;
  dismissed_at: string | null;
  created_at: string;
};
type Brief = {
  rsl_id: string;
  focus: string | null;
  mood: string | null;
  wins: { text: string; date: string }[];
  prep: {
    capacity?: number | null;
    changed?: string[];
    talking_points?: string[];
    care?: string | null;
  };
  based_on: string | null;
  updated_at: string;
};
type BigEvent = {
  region: string;
  team: string;
  title: string;
  starts_at: string;
  kind: string;
  special: boolean;
};
type Dm = {
  chat_id: string;
  last_theirs_at: string | null;
  title: string | null;
  network: string | null;
  unread: number;
  tag: string | null;
  last_activity: string | null;
};
type Nudge = { key: string; text: string; tone: "amber" | "red" | "cyan" };

const DAY = 864e5;
const first = (name: string) => name.split(/\s+/)[0];
const shortRole = (role: string | null) =>
  (role ?? "").replace(/^Regional Support Lead:\s*/i, "") || "RSL";

function when(iso: string, tz: string, now: number) {
  const d = new Date(iso);
  const days = Math.floor((now - d.getTime()) / DAY);
  const opts: Intl.DateTimeFormatOptions =
    days < 6 && days >= 0
      ? { weekday: "short" }
      : {
          day: "numeric",
          month: "short",
          ...(d.getFullYear() !== new Date(now).getFullYear()
            ? { year: "numeric" }
            : {}),
        };
  return d.toLocaleDateString("en-AU", { ...opts, timeZone: tz });
}
function ahead(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
  });
}
function aheadDay(iso: string, tz: string) {
  return new Date(iso).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: tz,
  });
}

// A 1:1 in the calendar: their first name in the title.
function oneToOneFor(r: Rsl, events: DeskEvent[], now: number) {
  const name = first(r.name).toLowerCase();
  return events
    .filter(
      (e) =>
        !e.all_day &&
        Date.parse(e.ends_at ?? e.starts_at) > now &&
        new RegExp(`\\b${name}\\b`, "i").test(e.title),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
}

function nudgesFor(
  r: Rsl,
  o: {
    entries: Entry[];
    dm: Dm | undefined;
    big: BigEvent[];
    brief: Brief | undefined;
    linked: boolean;
    now: number;
    tz: string;
    meeting: DeskEvent | undefined;
  },
): Nudge[] {
  const out: Nudge[] = [];
  const standup = o.entries.find((e) => e.kind === "standup");
  const standupAt = standup ? Date.parse(standup.at) : 0;
  if (o.meeting)
    out.push({
      key: "meet",
      tone: "cyan",
      text: `1:1 ${ahead(o.meeting.starts_at, o.tz)}`,
    });
  // Standups go up on Wednesdays; more than 8 days = this week's is missing.
  if (o.linked && (!standupAt || o.now - standupAt > 8 * DAY))
    out.push({
      key: "standup",
      tone: "amber",
      text: standupAt
        ? `No standup since ${when(standup!.at, o.tz, o.now)}`
        : "No standup yet",
    });
  const heard = Math.max(
    standupAt,
    o.dm?.last_theirs_at ? Date.parse(o.dm.last_theirs_at) : 0,
  );
  if (heard && o.now - heard > 14 * DAY)
    out.push({
      key: "quiet",
      tone: "red",
      text: `Quiet for ${Math.floor((o.now - heard) / DAY)} days`,
    });
  const cap = o.brief?.prep?.capacity;
  if (typeof cap === "number" && cap <= 3)
    out.push({ key: "cap", tone: "red", text: `Capacity ${cap}/10` });
  if (o.big.length) {
    const e = o.big[0];
    out.push({
      key: "big",
      tone: "cyan",
      text: `${o.big.length > 1 ? `${o.big.length} big events · next ` : ""}${e.title.replace(/^WTF\s+/i, "")} · ${aheadDay(e.starts_at, o.tz)}`,
    });
  }
  return out;
}

const TONE: Record<Nudge["tone"], string> = {
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  cyan: "bg-cyan/15 text-cyan-800",
};
const KIND: Record<Entry["kind"], { label: string; tint: string }> = {
  standup: { label: "Standup", tint: "bg-cyan/15 text-cyan-800" },
  note: { label: "Note", tint: "bg-yellow/70 text-navy" },
  one_to_one: { label: "1:1", tint: "bg-pink/15 text-pink-ink" },
};

export function RslPanel({
  now,
  tz,
  events,
  onOpenChat,
}: {
  now: number;
  tz: string;
  events: DeskEvent[];
  onOpenChat?: (c: DeskChat) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<"loading" | "missing" | "ready">(
    "loading",
  );
  const [rsls, setRsls] = useState<Rsl[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loops, setLoops] = useState<Loop[]>([]);
  const [briefs, setBriefs] = useState<Record<string, Brief>>({});
  const [dms, setDms] = useState<Record<string, Dm>>({});
  const [big, setBig] = useState<BigEvent[]>([]);
  const [linked, setLinked] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reading, setReading] = useState<Set<string>>(new Set());
  const tried = useRef(new Set<string>());
  const setupDone = useRef(false);

  const load = useCallback(async () => {
    const people = await supabase
      .from("desk_rsls")
      .select(
        "id, name, role, region_ids, photo_url, discord_name, dm_chat_id, sort_order",
      )
      .is("archived_at", null)
      .order("sort_order");
    if (people.error) {
      setState("missing");
      return;
    }
    let list = (people.data ?? []) as Rsl[];
    if (!setupDone.current) {
      // First open (and once a visit): the four RSLs, their chats and the
      // standup channel.
      setupDone.current = true;
      const s = await supabase.rpc("desk_rsl_setup");
      if (!s.error && (s.data?.added || !list.length)) {
        const again = await supabase
          .from("desk_rsls")
          .select(
            "id, name, role, region_ids, photo_url, discord_name, dm_chat_id, sort_order",
          )
          .is("archived_at", null)
          .order("sort_order");
        list = (again.data ?? []) as Rsl[];
      }
    }
    const since = new Date(Date.now() - 180 * DAY).toISOString();
    const regions = [...new Set(list.flatMap((r) => r.region_ids))];
    const chats = list.map((r) => r.dm_chat_id).filter(Boolean) as string[];
    const [e, l, b, d, ev, st] = await Promise.all([
      supabase
        .from("desk_rsl_entries")
        .select("id, rsl_id, kind, body, spoken, at, edited_at")
        .gte("at", since)
        .order("at", { ascending: false })
        .limit(600),
      supabase
        .from("desk_rsl_loops")
        .select(
          "id, rsl_id, text, owner, origin, done_at, dismissed_at, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(400),
      supabase
        .from("desk_rsl_briefs")
        .select("rsl_id, focus, mood, wins, prep, based_on, updated_at"),
      chats.length
        ? supabase
            .from("beeper_chats")
            .select(
              "chat_id, last_theirs_at, title, network, unread, tag, last_activity",
            )
            .in("chat_id", chats)
        : Promise.resolve({ data: [] as Dm[] }),
      regions.length
        ? supabase.rpc("desk_rsl_events", { p_regions: regions, p_days: 21 })
        : Promise.resolve({ data: [] }),
      supabase.from("desk_rsl_settings").select("standup_chat_id").limit(1),
    ]);
    setRsls(list);
    setEntries((e.data ?? []) as Entry[]);
    setLoops((l.data ?? []) as Loop[]);
    setBriefs(
      Object.fromEntries(((b.data ?? []) as Brief[]).map((x) => [x.rsl_id, x])),
    );
    setDms(
      Object.fromEntries(((d.data ?? []) as Dm[]).map((x) => [x.chat_id, x])),
    );
    setBig(((ev.data as BigEvent[] | null) ?? []).filter(Boolean));
    setLinked(!!st.data?.[0]?.standup_chat_id);
    setState("ready");
  }, [supabase]);

  useEffect(() => {
    let live = true;
    const tick = () => {
      if (live) load();
    };
    tick();
    // New standups arrive as Beeper syncs; look again every 5 minutes.
    const t = setInterval(tick, 5 * 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [load]);

  const byRsl = useMemo(() => {
    const m: Record<string, Entry[]> = {};
    for (const e of entries) (m[e.rsl_id] ??= []).push(e);
    return m;
  }, [entries]);

  // Ask Lana to read anyone with something newer than her last read.
  const refresh = useCallback(
    async (id: string) => {
      setReading((s) => new Set(s).add(id));
      const { data, error } = await supabase.functions.invoke("desk-rsl", {
        body: { rsl_id: id },
      });
      setReading((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      if (error || !data || data.error) return;
      if (data.rsl_id) setBriefs((b) => ({ ...b, [id]: data as Brief }));
      if (data.added_loops) {
        const l = await supabase
          .from("desk_rsl_loops")
          .select(
            "id, rsl_id, text, owner, origin, done_at, dismissed_at, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(400);
        if (l.data) setLoops(l.data as Loop[]);
      }
    },
    [supabase],
  );
  useEffect(() => {
    if (state !== "ready") return;
    const stale = rsls.filter((r) => {
      const newest = byRsl[r.id]?.[0]?.at;
      if (!newest || tried.current.has(`${r.id}:${newest}`)) return false;
      const based = briefs[r.id]?.based_on;
      return !based || Date.parse(based) < Date.parse(newest);
    });
    if (!stale.length) return;
    let live = true;
    (async () => {
      for (const r of stale) {
        if (!live) return;
        tried.current.add(`${r.id}:${byRsl[r.id][0].at}`);
        await refresh(r.id);
      }
    })();
    return () => {
      live = false;
    };
  }, [state, rsls, byRsl, briefs, refresh]);

  if (state === "loading") return null;
  if (state === "missing")
    return (
      <p className="shrink-0 px-1 text-xs text-stone-400">
        Your RSL panel is ready to switch on: it needs one database update.
      </p>
    );

  const current = rsls.find((r) => r.id === open) ?? null;
  const bigFor = (r: Rsl) => big.filter((e) => r.region_ids.includes(e.region));

  return (
    <section className="shrink-0">
      <div className="mb-2 flex items-baseline gap-3 px-1">
        <h2 className="text-[15px] font-semibold tracking-tight">My RSLs</h2>
        <span className="text-xs text-stone-500">
          Standups from Discord and your own notes. Only you see this.
        </span>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="ml-auto text-xs text-stone-400 hover:text-navy"
        >
          + Add someone
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rsls.map((r) => {
          const list = byRsl[r.id] ?? [];
          const brief = briefs[r.id];
          const openLoops = loops.filter(
            (l) => l.rsl_id === r.id && !l.done_at && !l.dismissed_at,
          );
          const nudges = nudgesFor(r, {
            entries: list,
            dm: r.dm_chat_id ? dms[r.dm_chat_id] : undefined,
            big: bigFor(r),
            brief,
            linked,
            now,
            tz,
            meeting: oneToOneFor(r, events, now),
          });
          const standup = list.find((e) => e.kind === "standup");
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setOpen(r.id)}
              className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-black/5 transition hover:ring-navy/20"
            >
              <div className="flex items-center gap-2.5">
                <Avatar r={r} size={40} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {first(r.name)}
                  </div>
                  <div className="truncate text-xs text-stone-500">
                    {shortRole(r.role)}
                    {brief?.mood ? ` · ${brief.mood}` : ""}
                  </div>
                </div>
                {typeof brief?.prep?.capacity === "number" && (
                  <span
                    title="Capacity from their latest standup"
                    className="ml-auto shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600"
                  >
                    {brief.prep.capacity}/10
                  </span>
                )}
              </div>
              <p className="line-clamp-2 min-h-[2.5em] text-[13px] leading-snug text-stone-700">
                {reading.has(r.id) && !brief?.focus
                  ? "Lana is reading their standups…"
                  : (brief?.focus ??
                    (list.length
                      ? "Lana will sum this up in a moment."
                      : "Nothing yet. Their next standup or your first note shows here."))}
              </p>
              {nudges.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {nudges.slice(0, 3).map((n) => (
                    <span
                      key={n.key}
                      className={`max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[n.tone]}`}
                    >
                      {n.text}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-auto flex gap-3 text-[11px] text-stone-500">
                <span>
                  {standup
                    ? `Standup ${when(standup.at, tz, now)}`
                    : "No standup yet"}
                </span>
                {openLoops.length > 0 && (
                  <span>
                    {openLoops.length} open loop
                    {openLoops.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {current && (
        <Sheet onClose={() => setOpen(null)}>
          <RslView
            key={current.id}
            r={current}
            entries={byRsl[current.id] ?? []}
            loops={loops.filter((l) => l.rsl_id === current.id)}
            brief={briefs[current.id]}
            nudges={nudgesFor(current, {
              entries: byRsl[current.id] ?? [],
              dm: current.dm_chat_id ? dms[current.dm_chat_id] : undefined,
              big: bigFor(current),
              brief: briefs[current.id],
              linked,
              now,
              tz,
              meeting: oneToOneFor(current, events, now),
            })}
            big={bigFor(current)}
            reading={reading.has(current.id)}
            now={now}
            tz={tz}
            onRefresh={() => refresh(current.id)}
            onChanged={load}
            onEntries={setEntries}
            onLoops={setLoops}
            onOpenChat={
              current.dm_chat_id && dms[current.dm_chat_id] && onOpenChat
                ? () => {
                    const c = dms[current.dm_chat_id!];
                    setOpen(null);
                    onOpenChat({
                      id: c.chat_id,
                      title: c.title || current.name,
                      network: c.network,
                      unread: c.unread,
                      tag: c.tag,
                      at: c.last_activity,
                      preview: null,
                      flag: null,
                      reason: null,
                    });
                  }
                : undefined
            }
            onRemoved={() => {
              setOpen(null);
              load();
            }}
          />
        </Sheet>
      )}
      {adding && (
        <Sheet onClose={() => setAdding(false)}>
          <EditPerson
            onDone={() => {
              setAdding(false);
              load();
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

function Avatar({ r, size }: { r: Rsl; size: number }) {
  const [broken, setBroken] = useState(false);
  if (!r.photo_url || broken)
    return (
      <span
        style={{ width: size, height: size }}
        className="flex shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white"
      >
        {first(r.name).slice(0, 1)}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={r.photo_url}
      alt=""
      width={size}
      height={size}
      onError={() => setBroken(true)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover ring-1 ring-black/5"
    />
  );
}

function Sheet({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-navy/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl rounded-2xl bg-white p-5 text-navy shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-sm text-stone-500 hover:text-navy"
        >
          Close
        </button>
        {children}
      </div>
    </div>
  );
}

function RslView({
  r,
  entries,
  loops,
  brief,
  nudges,
  big,
  reading,
  now,
  tz,
  onRefresh,
  onChanged,
  onEntries,
  onLoops,
  onOpenChat,
  onRemoved,
}: {
  r: Rsl;
  entries: Entry[];
  loops: Loop[];
  brief: Brief | undefined;
  nudges: Nudge[];
  big: BigEvent[];
  reading: boolean;
  now: number;
  tz: string;
  onRefresh: () => void;
  onChanged: () => void;
  onEntries: React.Dispatch<React.SetStateAction<Entry[]>>;
  onLoops: React.Dispatch<React.SetStateAction<Loop[]>>;
  onOpenChat?: () => void;
  onRemoved: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [editing, setEditing] = useState(false);
  const [newLoop, setNewLoop] = useState("");
  const [filter, setFilter] = useState<"all" | "standup" | "notes">("all");
  const name = first(r.name);
  const openLoops = loops.filter((l) => !l.done_at && !l.dismissed_at);
  const doneLoops = loops.filter((l) => l.done_at).slice(0, 5);
  const shown = entries.filter((e) =>
    filter === "all"
      ? true
      : filter === "standup"
        ? e.kind === "standup"
        : e.kind !== "standup",
  );

  async function setLoop(l: Loop, patch: Partial<Loop>) {
    onLoops((all) => all.map((x) => (x.id === l.id ? { ...x, ...patch } : x)));
    await supabase.from("desk_rsl_loops").update(patch).eq("id", l.id);
  }
  async function addLoop(owner: "them" | "me") {
    const text = newLoop.trim();
    if (!text) return;
    setNewLoop("");
    const { data } = await supabase
      .from("desk_rsl_loops")
      .insert({ rsl_id: r.id, text, owner })
      .select(
        "id, rsl_id, text, owner, origin, done_at, dismissed_at, created_at",
      )
      .single();
    if (data) onLoops((all) => [data as Loop, ...all]);
  }

  if (editing)
    return (
      <EditPerson
        r={r}
        onDone={() => {
          setEditing(false);
          onChanged();
        }}
        onRemoved={onRemoved}
      />
    );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 pr-12">
        <Avatar r={r} size={64} />
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight">{r.name}</h2>
          <p className="text-sm text-stone-500">
            {r.role ?? "Regional Support Lead"}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-stone-500">
            {brief?.mood && <span>{brief.mood}</span>}
            {typeof brief?.prep?.capacity === "number" && (
              <span>Capacity {brief.prep.capacity}/10</span>
            )}
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="text-stone-500 underline-offset-2 hover:text-navy hover:underline"
              >
                Message {name}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-stone-400 hover:text-navy"
            >
              Edit
            </button>
          </div>
        </div>
      </div>

      {(brief?.focus || nudges.length > 0) && (
        <div className="space-y-2">
          {brief?.focus && (
            <p className="text-[15px] leading-snug">
              <span className="font-semibold">Focus: </span>
              {brief.focus}
            </p>
          )}
          {nudges.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {nudges.map((n) => (
                <span
                  key={n.key}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[n.tone]}`}
                >
                  {n.text}
                </span>
              ))}
            </div>
          )}
          {big.length > 1 && (
            <ul className="space-y-0.5 text-xs text-stone-500">
              {big.slice(0, 5).map((e) => (
                <li key={e.title + e.starts_at}>
                  {aheadDay(e.starts_at, tz)} · {e.title} ·{" "}
                  {e.team.replace(/, .*$/, "")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <NoteBox rsl={r} onSaved={(e) => onEntries((all) => [e, ...all])} />

      <Prep
        brief={brief}
        name={name}
        reading={reading}
        hasEntries={entries.length > 0}
        onRefresh={onRefresh}
      />

      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Open loops</h3>
        {openLoops.length === 0 && (
          <p className="text-sm text-stone-500">
            Nothing open. Lana adds things {name} says they&apos;ll do, and
            anything you promise in your notes.
          </p>
        )}
        <ul className="space-y-1">
          {openLoops.map((l) => (
            <li key={l.id} className="group flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                aria-label="Done"
                className="mt-1 accent-navy"
                onChange={() =>
                  setLoop(l, { done_at: new Date().toISOString() })
                }
              />
              <span
                className={`mt-0.5 shrink-0 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wide ${l.owner === "me" ? "bg-pink/15 text-pink-ink" : "bg-stone-100 text-stone-600"}`}
              >
                {l.owner === "me" ? "You" : name}
              </span>
              <span className="min-w-0 flex-1">{l.text}</span>
              <button
                type="button"
                aria-label="Not a loop"
                title="Not a loop"
                onClick={() =>
                  setLoop(l, { dismissed_at: new Date().toISOString() })
                }
                className="text-stone-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-1.5">
          <input
            value={newLoop}
            onChange={(e) => setNewLoop(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addLoop("them");
            }}
            placeholder="Add a loop"
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm outline-none focus:border-navy/40 focus:bg-white"
          />
          <button
            type="button"
            disabled={!newLoop.trim()}
            onClick={() => addLoop("them")}
            className="rounded-lg bg-stone-100 px-2.5 text-xs font-semibold disabled:opacity-40"
          >
            {name}&apos;s
          </button>
          <button
            type="button"
            disabled={!newLoop.trim()}
            onClick={() => addLoop("me")}
            className="rounded-lg bg-stone-100 px-2.5 text-xs font-semibold disabled:opacity-40"
          >
            Mine
          </button>
        </div>
        {doneLoops.length > 0 && (
          <details className="mt-2 text-xs text-stone-500">
            <summary className="cursor-pointer">Recently closed</summary>
            <ul className="mt-1 space-y-0.5">
              {doneLoops.map((l) => (
                <li key={l.id} className="flex gap-2">
                  <span className="line-through">{l.text}</span>
                  <button
                    type="button"
                    onClick={() => setLoop(l, { done_at: null })}
                    className="hover:text-navy"
                  >
                    Reopen
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {(brief?.wins?.length ?? 0) > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold">Wins to celebrate</h3>
          <ul className="space-y-1 text-sm">
            {brief!.wins.map((w) => (
              <li key={w.text} className="flex gap-2">
                <span className="text-yellow-600">★</span>
                <span className="min-w-0 flex-1">{w.text}</span>
                <span className="shrink-0 text-xs text-stone-400">
                  {w.date ? when(w.date + "T12:00:00Z", tz, now) : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center gap-2">
          <h3 className="text-sm font-semibold">Timeline</h3>
          <div className="ml-auto flex gap-1 text-xs">
            {(
              [
                ["all", "Everything"],
                ["standup", "Standups"],
                ["notes", "My notes"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full px-2.5 py-0.5 ${filter === k ? "bg-navy text-white" : "bg-stone-100 text-stone-600 hover:text-navy"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 && (
          <p className="text-sm text-stone-500">
            {filter === "notes"
              ? "No notes yet. Add one above."
              : `No standups from ${name} yet. Their next one in #weekly-standup shows here.`}
          </p>
        )}
        <ol className="space-y-3">
          {shown.map((e) => (
            <TimelineEntry
              key={e.id}
              e={e}
              tz={tz}
              now={now}
              onChange={(next) =>
                onEntries((all) =>
                  next
                    ? all.map((x) => (x.id === e.id ? next : x))
                    : all.filter((x) => x.id !== e.id),
                )
              }
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

function Prep({
  brief,
  name,
  reading,
  hasEntries,
  onRefresh,
}: {
  brief: Brief | undefined;
  name: string;
  reading: boolean;
  hasEntries: boolean;
  onRefresh: () => void;
}) {
  const p = brief?.prep ?? {};
  const has =
    (p.changed?.length ?? 0) > 0 || (p.talking_points?.length ?? 0) > 0;
  return (
    <div className="rounded-xl bg-[#f3f4f7] p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">1:1 prep</h3>
        {hasEntries && (
          <button
            type="button"
            disabled={reading}
            onClick={onRefresh}
            className="ml-auto text-xs text-stone-500 hover:text-navy disabled:opacity-50"
          >
            {reading ? "Lana is reading…" : "Read again"}
          </button>
        )}
      </div>
      {!has && (
        <p className="mt-1 text-sm text-stone-500">
          {reading
            ? `Lana is reading ${name}'s standups and your notes…`
            : hasEntries
              ? "Lana hasn't read these yet."
              : `Once ${name} posts a standup or you add a note, Lana gets your next 1:1 ready here.`}
        </p>
      )}
      {(p.changed?.length ?? 0) > 0 && (
        <>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
            Since your last 1:1
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
            {p.changed!.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      {(p.talking_points?.length ?? 0) > 0 && (
        <>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-stone-500">
            Talk about
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
            {p.talking_points!.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      {p.care && (
        <p className="mt-3 text-sm text-stone-700">
          <span className="font-semibold">Check in gently: </span>
          {p.care}
        </p>
      )}
    </div>
  );
}

// Typed or spoken (Kai, 11 Dec 2026: "voice memos turned into text"). The
// browser's own speech recognition writes as you talk (Chrome, Edge,
// Safari); nothing is recorded or uploaded.
type Recogniser = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
function getRecogniser(): Recogniser | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recogniser;
    webkitSpeechRecognition?: new () => Recogniser;
  };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

function NoteBox({ rsl, onSaved }: { rsl: Rsl; onSaved: (e: Entry) => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [oneToOne, setOneToOne] = useState(true);
  const [listening, setListening] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const rec = useRef<Recogniser | null>(null);
  const [canTalk] = useState(
    () =>
      typeof window !== "undefined" &&
      ("SpeechRecognition" in window || "webkitSpeechRecognition" in window),
  );

  useEffect(() => () => rec.current?.stop(), []);

  function talk() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = getRecogniser();
    if (!r) return;
    r.lang = "en-AU";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let done = "";
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) done += res[0].transcript;
        else live += res[0].transcript;
      }
      if (done)
        setText(
          (t) =>
            (t && !/\s$/.test(t) ? t + " " : t) +
            done.trim().replace(/^./, (c) => c.toUpperCase()),
        );
      setInterim(live);
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed")
        setErr("Allow the microphone for this site to talk your note.");
    };
    rec.current = r;
    setErr("");
    setSpoken(true);
    setListening(true);
    r.start();
  }

  async function save() {
    const body = text.trim();
    if (!body) return;
    rec.current?.stop();
    setBusy(true);
    const { data, error } = await supabase
      .from("desk_rsl_entries")
      .insert({
        rsl_id: rsl.id,
        kind: oneToOne ? "one_to_one" : "note",
        body,
        spoken,
      })
      .select("id, rsl_id, kind, body, spoken, at, edited_at")
      .single();
    setBusy(false);
    if (error || !data) {
      setErr("Couldn't save that. Try again.");
      return;
    }
    setText("");
    setSpoken(false);
    // The panel sees a newer entry than Lana's last read and asks her again.
    onSaved(data as Entry);
  }

  return (
    <div>
      <div
        className={`rounded-xl border bg-white ${listening ? "border-pink ring-2 ring-pink/20" : "border-stone-200"}`}
      >
        <textarea
          value={text + (interim ? (text ? " " : "") + interim : "")}
          onChange={(e) => {
            setInterim("");
            setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          }}
          rows={3}
          placeholder={
            listening
              ? "Listening… talk away"
              : `A note about ${first(rsl.name)}: how your catch-up went, what you agreed, anything to remember`
          }
          className="block w-full resize-y rounded-xl bg-transparent px-3 py-2 text-sm outline-none"
        />
        <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 px-3 py-2">
          {canTalk && (
            <button
              type="button"
              onClick={talk}
              aria-pressed={listening}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${listening ? "bg-pink text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
            >
              <MicIcon />
              {listening ? "Stop" : "Talk"}
            </button>
          )}
          <label className="flex items-center gap-1.5 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={oneToOne}
              onChange={(e) => setOneToOne(e.target.checked)}
              className="accent-navy"
            />
            From a 1:1
          </label>
          {err && <span className="text-xs text-red-700">{err}</span>}
          <button
            type="button"
            disabled={busy || !text.trim()}
            onClick={save}
            className="ml-auto rounded-lg bg-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save note"}
          </button>
        </div>
      </div>
    </div>
  );
}

function TimelineEntry({
  e,
  tz,
  now,
  onChange,
}: {
  e: Entry;
  tz: string;
  now: number;
  onChange: (next: Entry | null) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [more, setMore] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const lines = e.body.split("\n");
  const long =
    e.kind === "standup" && (lines.length > 6 || e.body.length > 420);
  const body =
    long && !more
      ? lines.slice(0, 6).join("\n").slice(0, 420).trimEnd() + "…"
      : e.body;
  const k = KIND[e.kind];

  async function saveEdit() {
    const text = (edit ?? "").trim();
    if (!text) return;
    const at = new Date().toISOString();
    await supabase
      .from("desk_rsl_entries")
      .update({ body: text, edited_at: at })
      .eq("id", e.id);
    onChange({ ...e, body: text, edited_at: at });
    setEdit(null);
  }
  async function remove() {
    if (!window.confirm("Delete this note?")) return;
    await supabase.from("desk_rsl_entries").delete().eq("id", e.id);
    onChange(null);
  }

  return (
    <li className="group">
      <div className="mb-0.5 flex items-center gap-2 text-xs text-stone-500">
        <span
          className={`rounded px-1.5 text-[10px] font-semibold uppercase tracking-wide ${k.tint}`}
        >
          {k.label}
        </span>
        <span>{when(e.at, tz, now)}</span>
        {e.spoken && <span title="Spoken">· spoken</span>}
        {e.kind !== "standup" && edit === null && (
          <span className="ml-auto hidden gap-2 group-hover:flex">
            <button
              type="button"
              onClick={() => setEdit(e.body)}
              className="hover:text-navy"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={remove}
              className="hover:text-red-700"
            >
              Delete
            </button>
          </span>
        )}
      </div>
      {edit !== null ? (
        <div className="space-y-1.5">
          <textarea
            value={edit}
            onChange={(ev) => setEdit(ev.target.value)}
            rows={4}
            className="block w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-navy/40"
          />
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={saveEdit}
              className="rounded-lg bg-navy px-3 py-1 font-semibold text-white"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEdit(null)}
              className="text-stone-500 hover:text-navy"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-line text-sm leading-relaxed text-stone-800">
          {body}
          {long && (
            <button
              type="button"
              onClick={() => setMore(!more)}
              className="ml-1 text-xs text-stone-500 hover:text-navy"
            >
              {more ? "Less" : "More"}
            </button>
          )}
        </p>
      )}
    </li>
  );
}

function EditPerson({
  r,
  onDone,
  onRemoved,
}: {
  r?: Rsl;
  onDone: () => void;
  onRemoved?: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState(r?.name ?? "");
  const [role, setRole] = useState(r?.role ?? "Regional Support Lead: ");
  const [discord, setDiscord] = useState(r?.discord_name ?? "");
  const [photo, setPhoto] = useState(r?.photo_url ?? "");
  const [err, setErr] = useState("");

  async function save() {
    if (!name.trim()) return;
    const row = {
      name: name.trim(),
      role: role.trim() || null,
      discord_name:
        discord.trim().replace(/[^\p{L}\p{N} '|.-]/gu, "") ||
        first(name.trim()),
      photo_url: /^https:\/\//.test(photo.trim()) ? photo.trim() : null,
    };
    const { error } = r
      ? await supabase.from("desk_rsls").update(row).eq("id", r.id)
      : await supabase.from("desk_rsls").insert({ ...row, sort_order: 99 });
    if (error) {
      setErr("Couldn't save. Try again.");
      return;
    }
    onDone();
  }
  async function remove() {
    if (!r || !window.confirm(`Take ${first(r.name)} off your panel?`)) return;
    await supabase
      .from("desk_rsls")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", r.id);
    onRemoved?.();
  }

  const field =
    "mt-1 block w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm outline-none focus:border-navy/40";
  return (
    <div className="space-y-3 pr-12">
      <h2 className="text-lg font-bold">
        {r ? `Edit ${first(r.name)}` : "Add someone to your panel"}
      </h2>
      <label className="block text-sm">
        Name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={field}
        />
      </label>
      <label className="block text-sm">
        Role
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className={field}
        />
      </label>
      <label className="block text-sm">
        Name in #weekly-standup
        <input
          value={discord}
          onChange={(e) => setDiscord(e.target.value)}
          placeholder="Their first name, as Discord shows it"
          className={field}
        />
        <span className="mt-0.5 block text-xs text-stone-500">
          Standups from someone whose Discord name starts with this land on
          their card.
        </span>
      </label>
      <label className="block text-sm">
        Photo link
        <input
          value={photo}
          onChange={(e) => setPhoto(e.target.value)}
          placeholder="https://…"
          className={field}
        />
      </label>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!name.trim()}
          className="rounded-lg bg-navy px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onDone}
          className="text-sm text-stone-500 hover:text-navy"
        >
          Cancel
        </button>
        {r && (
          <button
            type="button"
            onClick={remove}
            className="ml-auto text-xs text-stone-400 hover:text-red-700"
          >
            Take off my panel
          </button>
        )}
      </div>
    </div>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
