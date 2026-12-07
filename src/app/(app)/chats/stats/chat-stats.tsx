"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

// Chat stats (0295): messages per day / week in the group chats Kai picks as
// the community (e.g. the WTF Sydney WhatsApp community's groups), which
// groups are busiest and which have gone quiet. Plain counting, no AI.

type Group = {
  chat_id: string;
  title: string;
  network: string | null;
  last_activity: string | null;
  stats: boolean;
  stats_oldest_at: string | null;
  stats_back_done: boolean;
  stats_checked_at: string | null;
};
type DayRow = {
  chat_id: string;
  day: string;
  messages: number;
  mine: number;
  people: number;
};

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 28, label: "4 weeks" },
  { days: 84, label: "12 weeks" },
] as const;

const DAY = 86400000;
function tzToday(tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
}
function addDays(day: string, n: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + n * DAY)
    .toISOString()
    .slice(0, 10);
}
function weekOf(day: string) {
  const wd = new Date(day + "T00:00:00Z").getUTCDay(); // 0 Sun
  return addDays(day, -((wd + 6) % 7));
}
function fmtDay(day: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-AU", {
    timeZone: "UTC",
    ...opts,
  });
}
function since(iso: string | null, now: number) {
  if (!iso) return "never";
  const d = Math.floor((now - Date.parse(iso)) / DAY);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  return `${Math.floor(d / 7)} weeks ago`;
}
function n(x: number) {
  return x.toLocaleString("en-AU");
}

export function ChatStats() {
  const supabase = useMemo(() => createClient(), []);
  const tz = useMemo(
    () =>
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Sydney",
    [],
  );
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [rows, setRows] = useState<DayRow[]>([]);
  const [people, setPeople] = useState<Record<string, number>>({});
  const [range, setRange] = useState<number>(28);
  const [byWeek, setByWeek] = useState(true);
  const [focus, setFocus] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const today = useMemo(() => tzToday(tz), [tz]);
  const start = addDays(today, -(range - 1));
  const prevStart = addDays(start, -range);

  const load = useCallback(async () => {
    const [{ data: g, error: ge }, stats, ppl] = await Promise.all([
      supabase
        .from("beeper_chats")
        .select(
          "chat_id, title, network, last_activity, stats, stats_oldest_at, stats_back_done, stats_checked_at",
        )
        .eq("chat_type", "group")
        .order("last_activity", { ascending: false, nullsFirst: false }),
      supabase.rpc("beeper_chat_stats", { p_from: prevStart, p_tz: tz }),
      supabase.rpc("beeper_chat_people", { p_from: start, p_tz: tz }),
    ]);
    setNow(Date.now());
    if (ge || stats.error) {
      setError(
        "Chat stats aren't switched on yet. The database update for them still needs to be added.",
      );
      setGroups((g ?? []).map((x) => ({ ...x, stats: false }) as Group));
      return;
    }
    setError(null);
    setGroups((g ?? []) as Group[]);
    setRows((stats.data ?? []) as DayRow[]);
    const p: Record<string, number> = {};
    for (const r of (ppl.data ?? []) as { chat_id: string; people: number }[])
      p[r.chat_id] = r.people;
    setPeople(p);
  }, [supabase, prevStart, start, tz]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const picked = useMemo(() => (groups ?? []).filter((g) => g.stats), [groups]);
  const counting = picked.filter((g) => !g.stats_back_done);
  const pickedIds = useMemo(
    () => new Set(picked.map((g) => g.chat_id)),
    [picked],
  );
  const live = rows.filter((r) => pickedIds.has(r.chat_id));
  const inRange = (r: DayRow) => r.day >= start;
  const shown = focus ? live.filter((r) => r.chat_id === focus) : live;

  const total = shown.filter(inRange).reduce((s, r) => s + r.messages, 0);
  const prevTotal = shown
    .filter((r) => r.day < start)
    .reduce((s, r) => s + r.messages, 0);
  const prevCovered =
    picked.length > 0 &&
    picked.every(
      (g) => g.stats_back_done || (g.stats_oldest_at ?? "9") <= prevStart,
    );

  // Bars: one per day, or per week (Monday start).
  const buckets = (() => {
    const keys: string[] = [];
    if (byWeek && range > 7) {
      for (let d = weekOf(start); d <= today; d = addDays(d, 7)) keys.push(d);
    } else {
      for (let d = start; d <= today; d = addDays(d, 1)) keys.push(d);
    }
    const sums = new Map(keys.map((k) => [k, 0]));
    for (const r of shown) {
      if (r.day < start) continue;
      const k = byWeek && range > 7 ? weekOf(r.day) : r.day;
      if (sums.has(k)) sums.set(k, (sums.get(k) ?? 0) + r.messages);
    }
    return keys.map((k) => ({ key: k, value: sums.get(k) ?? 0 }));
  })();

  const perGroup = (() => {
    const m = new Map<string, { cur: number; prev: number; mine: number }>();
    for (const g of picked) m.set(g.chat_id, { cur: 0, prev: 0, mine: 0 });
    for (const r of live) {
      const e = m.get(r.chat_id);
      if (!e) continue;
      if (r.day >= start) {
        e.cur += r.messages;
        e.mine += r.mine;
      } else e.prev += r.messages;
    }
    return picked
      .map((g) => ({ g, ...m.get(g.chat_id)! }))
      .sort((a, b) => b.cur - a.cur || a.g.title.localeCompare(b.g.title));
  })();

  const allTotal = perGroup.reduce((s, x) => s + x.cur, 0);
  const busiest = perGroup.find((x) => x.cur > 0);
  const quietest = [...perGroup].reverse()[0];
  const daysSoFar = range;
  const focusTitle = focus
    ? picked.find((g) => g.chat_id === focus)?.title
    : null;
  const peopleNow = focus ? people[focus] : people["*"];

  if (!groups)
    return (
      <div className="space-y-3">
        <Header />
        <p className="text-sm text-stone-500">Loading…</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <Header>
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="rounded-full border border-stone-300 px-3 py-1 text-xs font-medium hover:bg-stone-50"
        >
          {picked.length ? `Groups counted (${picked.length})` : "Pick groups"}
        </button>
      </Header>

      {error && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}
        </p>
      )}

      {!error && !picked.length && (
        <div className="rounded-2xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-600">
          <p>
            Pick the group chats that make up your community, for example the
            groups in your WhatsApp community.
          </p>
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="mt-3 rounded-full bg-[#1b1f3b] px-4 py-2 text-sm font-semibold text-white"
          >
            Pick groups
          </button>
        </div>
      )}

      {picked.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((r) => (
              <Chip
                key={r.days}
                on={range === r.days}
                onClick={() => setRange(r.days)}
              >
                {r.label}
              </Chip>
            ))}
            {range > 7 && (
              <span className="ml-auto flex gap-1">
                <Chip on={!byWeek} onClick={() => setByWeek(false)}>
                  By day
                </Chip>
                <Chip on={byWeek} onClick={() => setByWeek(true)}>
                  By week
                </Chip>
              </span>
            )}
          </div>

          {counting.length > 0 && (
            <p className="rounded-xl bg-cyan-50 px-4 py-2.5 text-xs text-cyan-900">
              Still counting older messages in {counting.length}{" "}
              {counting.length === 1 ? "group" : "groups"} (this goes back 90
              days and takes a few minutes while your computer is on), so
              earlier days may look low for now.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile
              label={focusTitle ? `Messages in ${focusTitle}` : "Messages"}
              value={n(total)}
              sub={
                prevCovered && prevTotal > 0
                  ? change(total, prevTotal) +
                    " on the " +
                    RANGES.find((r) => r.days === range)?.label +
                    " before"
                  : undefined
              }
            />
            <Tile
              label="A day, on average"
              value={n(Math.round(total / daysSoFar))}
            />
            <Tile
              label="People who posted"
              value={peopleNow != null ? n(peopleNow) : "0"}
            />
            <Tile
              label={focus ? "Share of all messages" : "Busiest group"}
              value={
                focus
                  ? allTotal
                    ? Math.round((total / allTotal) * 100) + "%"
                    : "0%"
                  : (busiest?.g.title ?? "None yet")
              }
              small={!focus}
            />
          </div>

          <section className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {byWeek && range > 7 ? "Messages per week" : "Messages per day"}
                {focusTitle ? ` · ${focusTitle}` : " · all groups"}
              </h2>
              {focus && (
                <button
                  type="button"
                  onClick={() => setFocus(null)}
                  className="text-xs text-stone-500 hover:underline"
                >
                  Show all groups
                </button>
              )}
            </div>
            <Bars
              buckets={buckets}
              week={byWeek && range > 7}
              hover={hover}
              setHover={setHover}
              today={today}
            />
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Groups, busiest first</h2>
              <span className="text-xs text-stone-500">
                Tap a group to see it on its own
              </span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] tracking-wide text-stone-500 uppercase">
                  <th className="py-2 font-medium">Group</th>
                  <th className="py-2 text-right font-medium">Messages</th>
                  <th className="hidden py-2 text-right font-medium sm:table-cell">
                    A day
                  </th>
                  <th className="hidden py-2 text-right font-medium sm:table-cell">
                    People
                  </th>
                  <th className="hidden py-2 text-right font-medium md:table-cell">
                    Change
                  </th>
                  <th className="hidden py-2 text-right font-medium md:table-cell">
                    Last message
                  </th>
                </tr>
              </thead>
              <tbody>
                {perGroup.map(({ g, cur, prev }) => {
                  const max = perGroup[0]?.cur || 1;
                  const on = focus === g.chat_id;
                  return (
                    <tr
                      key={g.chat_id}
                      onClick={() => setFocus(on ? null : g.chat_id)}
                      className={`cursor-pointer border-t border-stone-100 hover:bg-stone-50 ${on ? "bg-cyan-50" : ""}`}
                    >
                      <td className="py-2 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">
                            {g.title}
                          </span>
                          {cur === 0 && (
                            <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-500">
                              Quiet
                            </span>
                          )}
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-stone-100">
                          <div
                            className="h-1.5 rounded-full bg-[#1b1f3b]"
                            style={{ width: `${(cur / max) * 100}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2 text-right tabular-nums">{n(cur)}</td>
                      <td className="hidden py-2 text-right text-stone-600 tabular-nums sm:table-cell">
                        {(cur / daysSoFar).toFixed(
                          cur / daysSoFar < 10 ? 1 : 0,
                        )}
                      </td>
                      <td className="hidden py-2 text-right text-stone-600 tabular-nums sm:table-cell">
                        {people[g.chat_id] ?? 0}
                      </td>
                      <td className="hidden py-2 text-right text-xs text-stone-600 md:table-cell">
                        {prevCovered && (prev > 0 || cur > 0)
                          ? prev > 0
                            ? change(cur, prev)
                            : "new"
                          : ""}
                      </td>
                      <td className="hidden py-2 text-right text-xs text-stone-500 md:table-cell">
                        {since(g.last_activity, now)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {perGroup.length > 1 && quietest && busiest && (
              <p className="mt-3 text-xs text-stone-500">
                Busiest: {busiest.g.title} ({n(busiest.cur)}). Quietest:{" "}
                {quietest.g.title} ({n(quietest.cur)}).
              </p>
            )}
          </section>
          <p className="text-xs text-stone-400">
            Counted through the chats helper on your computer: only when each
            message was sent and a scrambled code for who sent it, never what it
            says. Days are in {tz.replace(/_/g, " ")} time.
          </p>
        </>
      )}

      {picking && (
        <Picker
          groups={groups}
          onClose={() => setPicking(false)}
          onSave={async (on, off) => {
            if (on.length)
              await supabase.rpc("beeper_set_stats", {
                p_chats: on,
                p_on: true,
              });
            if (off.length)
              await supabase.rpc("beeper_set_stats", {
                p_chats: off,
                p_on: false,
              });
            setPicking(false);
            setFocus(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function change(cur: number, prev: number) {
  const p = Math.round(((cur - prev) / prev) * 100);
  if (p === 0) return "Same";
  return (p > 0 ? "↑ " : "↓ ") + Math.abs(p) + "%";
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <div>
      <Link href="/chats" className="text-xs text-stone-500 hover:underline">
        ← Chats
      </Link>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Chat stats</h1>
        {children}
      </div>
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        on
          ? "bg-[#1b1f3b] text-white"
          : "border border-stone-300 text-stone-700 hover:bg-stone-50"
      }`}
    >
      {children}
    </button>
  );
}

function Tile({
  label,
  value,
  sub,
  small,
}: {
  label: string;
  value: string;
  sub?: string;
  small?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="truncate text-xs text-stone-500">{label}</div>
      <div
        className={`mt-1 truncate font-bold tabular-nums ${small ? "text-lg" : "text-2xl"}`}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-stone-500">{sub}</div>}
    </div>
  );
}

function Bars({
  buckets,
  week,
  hover,
  setHover,
  today,
}: {
  buckets: { key: string; value: number }[];
  week: boolean;
  hover: number | null;
  setHover: (i: number | null) => void;
  today: string;
}) {
  const W = 720;
  const H = 180;
  const top = 16;
  const bottom = 22;
  const max = Math.max(1, ...buckets.map((b) => b.value));
  const nice = niceMax(max);
  const slot = W / buckets.length;
  const bw = Math.max(2, Math.min(36, slot - 2));
  const y = (v: number) => top + (H - top - bottom) * (1 - v / nice);
  const labelEvery = Math.ceil(buckets.length / 12);
  const h = hover != null ? buckets[hover] : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label={`${week ? "Messages per week" : "Messages per day"}: ${buckets
          .map((b) => `${b.key} ${b.value}`)
          .join(", ")}`}
        onMouseLeave={() => setHover(null)}
      >
        {[0, nice / 2, nice].map((v) => (
          <g key={v}>
            <line
              x1={0}
              x2={W}
              y1={y(v)}
              y2={y(v)}
              stroke="#e7e5e4"
              strokeWidth={1}
            />
            <text x={0} y={y(v) - 3} fontSize={10} fill="#a8a29e">
              {n(v)}
            </text>
          </g>
        ))}
        {buckets.map((b, i) => {
          const x = i * slot + (slot - bw) / 2;
          const yy = y(b.value);
          const hgt = H - bottom - yy;
          const r = Math.min(4, bw / 2, hgt);
          return (
            <g key={b.key}>
              {b.value > 0 && (
                <path
                  d={`M${x},${H - bottom} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${H - bottom} Z`}
                  fill={hover === i ? "#e6007e" : "#1b1f3b"}
                />
              )}
              {i % labelEvery === 0 && (
                <text
                  x={i * slot + slot / 2}
                  y={H - 6}
                  fontSize={10}
                  textAnchor="middle"
                  fill="#78716c"
                >
                  {week
                    ? fmtDay(b.key, { day: "numeric", month: "short" })
                    : buckets.length <= 7
                      ? fmtDay(b.key, { weekday: "short" })
                      : fmtDay(b.key, { day: "numeric", month: "short" })}
                </text>
              )}
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(hover === i ? null : i)}
              />
            </g>
          );
        })}
      </svg>
      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-[#1b1f3b] px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow"
          style={{ left: `${((hover + 0.5) / buckets.length) * 100}%` }}
        >
          <div className="font-semibold">{n(h.value)} messages</div>
          <div className="text-white/70">
            {week
              ? "Week of " + fmtDay(h.key, { day: "numeric", month: "short" })
              : fmtDay(h.key, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}
            {(week ? addDays(h.key, 6) >= today : h.key === today)
              ? " (so far)"
              : ""}
          </div>
        </div>
      )}
    </div>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function Picker({
  groups,
  onClose,
  onSave,
}: {
  groups: Group[];
  onClose: () => void;
  onSave: (on: string[], off: string[]) => Promise<void>;
}) {
  const [sel, setSel] = useState(
    () => new Set(groups.filter((g) => g.stats).map((g) => g.chat_id)),
  );
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const nets = useMemo(() => {
    const m = new Map<string, Group[]>();
    for (const g of groups) {
      const k = g.network || "Other";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(g);
    }
    return [...m.entries()].sort(([a], [b]) =>
      a === "WhatsApp" ? -1 : b === "WhatsApp" ? 1 : a.localeCompare(b),
    );
  }, [groups]);
  const removing = groups.filter((g) => g.stats && !sel.has(g.chat_id)).length;
  const toggle = (id: string) =>
    setSel((s) => {
      const t = new Set(s);
      if (t.has(id)) t.delete(id);
      else t.add(id);
      return t;
    });
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl bg-white sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-stone-100 px-5 pt-4 pb-3">
          <h2 className="text-lg font-bold">
            Which groups make up your community?
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Tick each group in your WhatsApp community (or any other group chats
            you want counted). Counting starts within a minute and goes back 90
            days.
          </p>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search groups"
            className="mt-3 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-2">
          {nets.map(([net, gs]) => {
            const list = gs.filter((g) =>
              g.title.toLowerCase().includes(q.toLowerCase()),
            );
            if (!list.length) return null;
            return (
              <div key={net} className="py-2">
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  {net}
                  <button
                    type="button"
                    className="font-normal tracking-normal normal-case hover:underline"
                    onClick={() =>
                      setSel((s) => {
                        const t = new Set(s);
                        const all = list.every((g) => t.has(g.chat_id));
                        for (const g of list)
                          if (all) t.delete(g.chat_id);
                          else t.add(g.chat_id);
                        return t;
                      })
                    }
                  >
                    {list.every((g) => sel.has(g.chat_id))
                      ? "Untick all"
                      : "Tick all"}
                  </button>
                </div>
                {list.map((g) => (
                  <label
                    key={g.chat_id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 text-sm hover:bg-stone-50"
                  >
                    <input
                      type="checkbox"
                      checked={sel.has(g.chat_id)}
                      onChange={() => toggle(g.chat_id)}
                      className="h-4 w-4 accent-[#1b1f3b]"
                    />
                    <span className="truncate">{g.title}</span>
                  </label>
                ))}
              </div>
            );
          })}
          {!groups.length && (
            <p className="py-6 text-center text-sm text-stone-500">
              No group chats yet. Set up the chats helper on the Chats page
              first.
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-stone-100 px-5 py-3">
          {removing > 0 && (
            <span className="text-xs text-amber-700">
              Unticking forgets that group&apos;s counts.
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-full px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const was = new Set(
                groups.filter((g) => g.stats).map((g) => g.chat_id),
              );
              await onSave(
                [...sel].filter((id) => !was.has(id)),
                [...was].filter((id) => !sel.has(id)),
              );
              setBusy(false);
            }}
            className="rounded-full bg-[#1b1f3b] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy
              ? "Saving…"
              : `Count ${sel.size} ${sel.size === 1 ? "group" : "groups"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
