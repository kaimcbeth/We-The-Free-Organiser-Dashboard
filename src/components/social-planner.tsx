"use client";

import { saveFiles } from "@/lib/save-files";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/sheet";
import {
  PLAN_COLUMNS,
  PLAN_PLATFORMS,
  addDays,
  dayIn,
  isPlaceholder,
  planDayLabel,
  planImageUrls,
  slideCaptions,
  uploadPlanImage,
  type PlanItem,
} from "@/lib/social-plan";

// Social media planner: a month calendar with the community's events and
// the posts planned for each day. A post can start as a quick note and get
// its caption, platforms and images later (or be saved straight from Write
// post / Get graphic in Actions). It never posts anything itself.

type PlanEvent = {
  id: string;
  title: string;
  starts_at: string;
  time_unknown: boolean | null;
  day: string;
};

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const platformLabel = (id: string) =>
  PLAN_PLATFORMS.find((p) => p.id === id)?.label ?? id;

export function SocialPlanner({ teamId, tz }: { teamId: string; tz: string }) {
  const [today] = useState(() => dayIn(Date.now(), tz));
  const [month, setMonth] = useState(today.slice(0, 7)); // yyyy-mm
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);
  const [dragOver, setDragOver] = useState<string | null>(null);
  // Calendar, or a preview of the Instagram profile grid (Kai, 6 Nov).
  const [view, setView] = useState<"calendar" | "feed">("calendar");

  // Move a note or post to another day (drag and drop on the calendar).
  async function moveItem(id: string, day: string) {
    const item = items.find((p) => p.id === id);
    if (!item || item.day === day) return;
    setItems((list) => list.map((p) => (p.id === id ? { ...p, day } : p)));
    const { error } = await createClient()
      .from("social_plan")
      .update({ day, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) setReload((n) => n + 1);
  }

  // Grid: Monday on or before the 1st, to Sunday on or after the last day.
  const days = useMemo(() => {
    const first = `${month}-01`;
    const dow = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
    const start = addDays(first, -dow);
    const [y, m] = month.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const ldow = (new Date(`${last}T12:00:00Z`).getUTCDay() + 6) % 7;
    const end = addDays(last, 6 - ldow);
    const out: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);
  // Agenda: the next two weeks from today (or the month shown).
  const agendaFrom = month === today.slice(0, 7) ? today : `${month}-01`;
  const from = days[0] < agendaFrom ? days[0] : agendaFrom;
  const toDay = (() => {
    const a = addDays(agendaFrom, 14);
    const b = days[days.length - 1];
    return a > b ? a : b;
  })();

  const load = useCallback(async () => {
    const supabase = createClient();
    const [{ data: ev }, { data: plan }] = await Promise.all([
      supabase
        .from("events")
        .select("id, title, starts_at, time_unknown")
        .eq("team_id", teamId)
        .gte("starts_at", `${addDays(from, -1)}T00:00:00Z`)
        .lte("starts_at", `${addDays(toDay, 1)}T23:59:59Z`)
        .order("starts_at"),
      supabase
        .from("social_plan")
        .select(PLAN_COLUMNS)
        .eq("team_id", teamId)
        .gte("day", from)
        .lte("day", toDay)
        .order("created_at"),
    ]);
    const list = (plan as PlanItem[]) ?? [];
    setEvents(
      ((ev as Omit<PlanEvent, "day">[]) ?? []).map((e) => ({
        ...e,
        day: dayIn(e.starts_at, tz),
      })),
    );
    setItems(list);
    setUrls(await planImageUrls(list.flatMap((p) => p.image_paths)));
    setLoaded(true);
  }, [teamId, tz, from, toDay]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data
    load();
  }, [load, reload]);

  const byDay = (d: string) => ({
    ev: events.filter((e) => e.day === d),
    posts: items.filter((p) => p.day === d),
  });
  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const [y, m] = month.split("-").map(Number);
  const agenda: string[] = [];
  for (let d = agendaFrom; d < addDays(agendaFrom, 14); d = addDays(d, 1)) {
    const b = byDay(d);
    if (b.ev.length || b.posts.length) agenda.push(d);
  }

  const viewToggle = (
    <div className="mb-3 inline-flex rounded-xl bg-stone-100 p-0.5 text-sm">
      {(
        [
          ["calendar", "Calendar"],
          ["feed", "Instagram feed"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setView(id)}
          className={`rounded-lg px-3 py-1 font-medium ${view === id ? "bg-white text-navy shadow-sm" : "text-stone-500 hover:text-navy"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (view === "feed")
    return (
      <div>
        {viewToggle}
        <FeedView
          teamId={teamId}
          today={today}
          reload={reload}
          onOpen={(d) => {
            setMonth(d.slice(0, 7));
            setOpen(d);
          }}
          onChanged={() => setReload((n) => n + 1)}
        />
        {open && (
          <DaySheet
            key={open}
            day={open}
            teamId={teamId}
            tz={tz}
            events={byDay(open).ev}
            posts={byDay(open).posts}
            urls={urls}
            onChanged={() => setReload((n) => n + 1)}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
    );

  return (
    <div>
      {viewToggle}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-stone-500 hover:bg-stone-100"
          >
            ‹
          </button>
          <h2 className="min-w-36 text-center text-lg font-semibold">
            {MONTHS[m - 1]} {y}
          </h2>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-stone-500 hover:bg-stone-100"
          >
            ›
          </button>
        </div>
        {month !== today.slice(0, 7) && (
          <button
            type="button"
            onClick={() => setMonth(today.slice(0, 7))}
            className="text-sm text-stone-500 hover:text-navy hover:underline"
          >
            Today
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-cyan" /> Event
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-dashed border-stone-500" />{" "}
          Idea
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-pink" /> Post ready
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-stone-300" /> Posted
        </span>
      </div>

      <div className="mt-2 grid grid-cols-7 gap-px overflow-hidden rounded-2xl bg-stone-200 ring-1 ring-stone-200">
        {WEEK.map((w) => (
          <div
            key={w}
            className="bg-stone-50 py-1 text-center text-[11px] font-medium text-stone-500"
          >
            {w}
          </div>
        ))}
        {days.map((d) => {
          const { ev, posts } = byDay(d);
          const inMonth = d.startsWith(month);
          return (
            <div
              key={d}
              role="button"
              tabIndex={0}
              onClick={() => setOpen(d)}
              onKeyDown={(e) =>
                (e.key === "Enter" || e.key === " ") && setOpen(d)
              }
              // Drop a dragged note or post here to move it to this day.
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("text/x-plan")) return;
                e.preventDefault();
                if (dragOver !== d) setDragOver(d);
              }}
              onDragLeave={() => dragOver === d && setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData("text/x-plan");
                if (id) moveItem(id, d);
              }}
              className={`flex min-h-16 cursor-pointer flex-col items-stretch gap-0.5 p-1 text-left align-top hover:bg-cyan/5 sm:min-h-24 ${dragOver === d ? "!bg-cyan/15 ring-2 ring-inset ring-cyan" : inMonth ? "bg-white" : "bg-stone-50 text-stone-400"}`}
            >
              <span
                className={`self-start text-xs ${d === today ? "rounded-full bg-navy px-1.5 font-semibold text-white" : "px-0.5"}`}
              >
                {Number(d.slice(8))}
              </span>
              {/* Phones: dots. Bigger screens: short labels. */}
              <span className="flex flex-wrap gap-0.5 sm:hidden">
                {ev.map((e) => (
                  <span key={e.id} className="h-2 w-2 rounded-full bg-cyan" />
                ))}
                {posts.map((p) => (
                  <span
                    key={p.id}
                    className={`h-2 w-2 rounded-full ${p.posted_at ? "bg-stone-300" : isPlaceholder(p) ? "border border-dashed border-stone-500" : "bg-pink"}`}
                  />
                ))}
              </span>
              <span className="hidden flex-col gap-0.5 sm:flex">
                {ev.map((e) => (
                  <span
                    key={e.id}
                    className="truncate rounded bg-cyan/20 px-1 text-[11px] text-navy"
                  >
                    {e.title}
                  </span>
                ))}
                {posts.map((p) => (
                  <span
                    key={p.id}
                    draggable
                    title="Drag to another day to move it"
                    onDragStart={(e) => {
                      e.stopPropagation();
                      e.dataTransfer.setData("text/x-plan", p.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className={`cursor-grab truncate rounded px-1 text-[11px] active:cursor-grabbing ${p.posted_at ? "bg-stone-100 text-stone-400 line-through" : isPlaceholder(p) ? "border border-dashed border-stone-400 text-stone-600" : "bg-pink/25 text-navy"}`}
                  >
                    {p.note || p.caption || "Image post"}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-stone-500">
        Tap a day to jot an idea, plan a post or see what&apos;s on. Drag an
        idea or post to another day to move it. You can also save posts and
        graphics here from Write post and Get graphic in Actions.
      </p>

      <h3 className="mt-6 text-sm font-semibold">
        Next two weeks
        {agendaFrom !== today && ` from ${planDayLabel(agendaFrom)}`}
      </h3>
      {loaded && agenda.length === 0 && (
        <p className="mt-1 text-sm text-stone-500">
          Nothing planned yet. Tap a day above to add a post idea.
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {agenda.map((d) => {
          const { ev, posts } = byDay(d);
          return (
            <li key={d}>
              <button
                type="button"
                onClick={() => setOpen(d)}
                className="w-full rounded-xl bg-white p-3 text-left ring-1 ring-black/5 hover:ring-black/15"
              >
                <p className="text-xs font-semibold text-stone-500">
                  {planDayLabel(d)}
                  {d === today && " · today"}
                </p>
                {ev.map((e) => (
                  <p
                    key={e.id}
                    className="mt-1 flex items-center gap-1.5 text-sm"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-cyan" />
                    <span className="truncate">{e.title}</span>
                  </p>
                ))}
                {posts.map((p) => (
                  <p
                    key={p.id}
                    className={`mt-1 flex items-center gap-1.5 text-sm ${p.posted_at ? "text-stone-400 line-through" : ""}`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${p.posted_at ? "bg-stone-300" : isPlaceholder(p) ? "border border-dashed border-stone-500" : "bg-pink"}`}
                    />
                    <span className="truncate">
                      {p.note || p.caption || "Image post"}
                    </span>
                    {p.platforms.length > 0 && (
                      <span className="shrink-0 text-xs text-stone-400">
                        {p.platforms.map(platformLabel).join(", ")}
                      </span>
                    )}
                  </p>
                ))}
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <DaySheet
          key={open}
          day={open}
          teamId={teamId}
          tz={tz}
          events={byDay(open).ev}
          posts={byDay(open).posts}
          urls={urls}
          onChanged={() => setReload((n) => n + 1)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

// Instagram feed preview (Kai, 6 Nov: "an Instagram feed planner"): the
// planned and posted Instagram posts with images as the profile grid shows
// them, newest top left, cropped to the grid's 3:4. Drag one onto another
// to swap their days; tap one to open its day. We can't read the real
// account, so only posts in the planner show.
const FEED_BACK_DAYS = 90;

function FeedView({
  teamId,
  today,
  reload,
  onOpen,
  onChanged,
}: {
  teamId: string;
  today: string;
  reload: number;
  onOpen: (day: string) => void;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<PlanItem[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [over, setOver] = useState<string | null>(null);
  const [showPosted, setShowPosted] = useState(true);

  const load = useCallback(async () => {
    const { data } = await createClient()
      .from("social_plan")
      .select(PLAN_COLUMNS)
      .eq("team_id", teamId)
      .gte("day", addDays(today, -FEED_BACK_DAYS))
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(120);
    const list = ((data as PlanItem[]) ?? []).filter(
      (p) =>
        p.image_paths.length > 0 &&
        (p.platforms.length === 0 || p.platforms.includes("instagram")),
    );
    setItems(list);
    setUrls(await planImageUrls(list.map((p) => p.image_paths[0])));
  }, [teamId, today]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data
    load();
  }, [load, reload]);

  // Swap two posts' days.
  async function swap(a: string, b: string) {
    if (!items || a === b) return;
    const pa = items.find((p) => p.id === a);
    const pb = items.find((p) => p.id === b);
    if (!pa || !pb || pa.day === pb.day) return;
    setItems((list) =>
      (list ?? [])
        .map((p) =>
          p.id === a
            ? { ...p, day: pb.day }
            : p.id === b
              ? { ...p, day: pa.day }
              : p,
        )
        .sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : 0)),
    );
    const supabase = createClient();
    const at = new Date().toISOString();
    const [r1, r2] = await Promise.all([
      supabase
        .from("social_plan")
        .update({ day: pb.day, updated_at: at })
        .eq("id", a),
      supabase
        .from("social_plan")
        .update({ day: pa.day, updated_at: at })
        .eq("id", b),
    ]);
    if (r1.error || r2.error) load();
    onChanged();
  }

  if (!items) return <p className="text-sm text-stone-500">Loading…</p>;
  const shown = showPosted ? items : items.filter((p) => !p.posted_at);
  const planned = items.filter((p) => !p.posted_at).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-600">
          {planned === 0
            ? "No Instagram posts planned yet."
            : `${planned} planned post${planned === 1 ? "" : "s"}, newest first, the way your profile grid will show them.`}
        </p>
        <label className="flex items-center gap-1.5 text-xs text-stone-500">
          <input
            type="checkbox"
            checked={showPosted}
            onChange={(e) => setShowPosted(e.target.checked)}
          />
          Show posted
        </label>
      </div>

      <div className="mx-auto mt-3 max-w-md overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
        <div className="grid grid-cols-3 gap-0.5 bg-white">
          {shown.map((p) => {
            const url = urls[p.image_paths[0]];
            return (
              <button
                key={p.id}
                type="button"
                draggable
                title="Tap to open. Drag onto another post to swap their days."
                onClick={() => onOpen(p.day)}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/x-feed", p.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes("text/x-feed")) return;
                  e.preventDefault();
                  if (over !== p.id) setOver(p.id);
                }}
                onDragLeave={() => over === p.id && setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  swap(e.dataTransfer.getData("text/x-feed"), p.id);
                }}
                className={`group relative aspect-[3/4] cursor-grab overflow-hidden bg-stone-100 active:cursor-grabbing ${over === p.id ? "ring-4 ring-inset ring-cyan" : ""}`}
              >
                {url && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                  <img
                    src={url}
                    alt={p.note ?? ""}
                    draggable={false}
                    className={`h-full w-full object-cover ${p.posted_at ? "opacity-60" : ""}`}
                  />
                )}
                {p.image_paths.length > 1 && (
                  <span
                    aria-label="Carousel"
                    className="absolute right-1 top-1 rounded bg-black/50 px-1 text-[10px] font-semibold text-white"
                  >
                    1/{p.image_paths.length}
                  </span>
                )}
                <span
                  className={`absolute bottom-1 left-1 rounded px-1 text-[10px] font-semibold ${p.posted_at ? "bg-white/80 text-stone-500" : p.day < today ? "bg-red-600 text-white" : "bg-navy/80 text-white"}`}
                >
                  {p.posted_at ? "Posted" : planDayLabel(p.day)}
                </span>
              </button>
            );
          })}
        </div>
        {shown.length === 0 && (
          <p className="p-6 text-center text-sm text-stone-500">
            Save a graphic or post to the planner with Instagram ticked and it
            shows up here.
          </p>
        )}
      </div>
      <p className="mx-auto mt-2 max-w-md text-xs text-stone-500">
        Shows posts in the planner with an image and Instagram (or no platform)
        ticked, from the last {FEED_BACK_DAYS} days on. Drag a post onto another
        to swap their days. Red dates are past and not marked as posted. Your
        posts already on Instagram can&apos;t be shown here.
      </p>
    </div>
  );
}

function DaySheet({
  day,
  teamId,
  tz,
  events,
  posts,
  urls,
  onChanged,
  onClose,
}: {
  day: string;
  teamId: string;
  tz: string;
  events: PlanEvent[];
  posts: PlanItem[];
  urls: Record<string, string>;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  async function addNote() {
    if (!note.trim()) return;
    setBusy(true);
    setError("");
    const { error } = await createClient()
      .from("social_plan")
      .insert({ team_id: teamId, day, note: note.trim() });
    setBusy(false);
    if (error) return setError("Couldn't add that. Try again?");
    setNote("");
    onChanged();
  }

  return (
    <Sheet title={planDayLabel(day)} onClose={onClose}>
      {events.length > 0 && (
        <div className="mb-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Events
          </p>
          {events.map((e) => (
            <p key={e.id} className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 shrink-0 rounded-full bg-cyan" />
              <span className="min-w-0 flex-1 truncate">{e.title}</span>
              {!e.time_unknown && (
                <span className="shrink-0 text-xs text-stone-500">
                  {new Date(e.starts_at).toLocaleTimeString("en-AU", {
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: tz,
                  })}
                </span>
              )}
            </p>
          ))}
        </div>
      )}

      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
        Posts
      </p>
      <div className="mt-1 flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addNote()}
          placeholder={
            events[0]
              ? `e.g. Countdown to ${events[0].title}`
              : "Quick idea, e.g. throwback from the potluck"
          }
          className="min-w-0 flex-1 rounded-lg bg-white px-2.5 py-1.5 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
        />
        <button
          type="button"
          onClick={addNote}
          disabled={busy || !note.trim()}
          className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          Add
        </button>
      </div>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}

      <ul className="mt-3 space-y-2">
        {posts.map((p) => (
          <PostEditor
            key={p.id}
            item={p}
            teamId={teamId}
            urls={urls}
            onChanged={onChanged}
          />
        ))}
        {adding && (
          <PostEditor
            teamId={teamId}
            day={day}
            urls={urls}
            onChanged={() => {
              setAdding(false);
              onChanged();
            }}
            onCancel={() => setAdding(false)}
          />
        )}
      </ul>
      {!adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 text-sm font-medium text-pink-ink hover:underline"
        >
          Plan a full post
        </button>
      )}
      {posts.length === 0 && !adding && (
        <p className="mt-2 text-xs text-stone-500">
          Start with a quick idea and fill in the post later, or plan the whole
          post now.
        </p>
      )}
    </Sheet>
  );
}

type Img = { path?: string; file?: File; url: string };

function PostEditor({
  item,
  teamId,
  day,
  urls,
  onChanged,
  onCancel,
}: {
  item?: PlanItem;
  teamId: string;
  day?: string;
  urls: Record<string, string>;
  onChanged: () => void;
  onCancel?: () => void;
}) {
  const [editing, setEditing] = useState(!item);
  const [note, setNote] = useState(item?.note ?? "");
  const [caption, setCaption] = useState(item?.caption ?? "");
  const [platforms, setPlatforms] = useState<string[]>(item?.platforms ?? []);
  const [when, setWhen] = useState(item?.day ?? day ?? "");
  const [imgs, setImgs] = useState<Img[]>(
    (item?.image_paths ?? []).map((p) => ({ path: p, url: urls[p] ?? "" })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moving, setMoving] = useState(false);
  const [showCaps, setShowCaps] = useState(false);
  // Images fetched ahead (Kai, 19 Nov 2026: "share button doesn't work"):
  // phones only allow the share sheet straight after a tap, and fetching the
  // slides first used that moment up, so it failed silently.
  const [ready, setReady] = useState<{ files: File[]; base: string } | null>(
    null,
  );
  const [done, setDone] = useState("");
  const [zipping, setZipping] = useState(false);
  const caps = item ? slideCaptions(item) : [];
  const placeholder = item ? isPlaceholder(item) : true;

  async function save() {
    if (!note.trim() && !caption.trim() && imgs.length === 0)
      return setError("Add a note, a caption or an image.");
    setBusy(true);
    setError("");
    try {
      const paths: string[] = [];
      for (const i of imgs)
        paths.push(i.path ?? (await uploadPlanImage(teamId, i.file!)));
      const row = {
        team_id: teamId,
        day: when,
        note: note.trim() || null,
        caption: caption.trim() || null,
        platforms,
        image_paths: paths,
        updated_at: new Date().toISOString(),
      };
      const supabase = createClient();
      const { error } = item
        ? await supabase.from("social_plan").update(row).eq("id", item.id)
        : await supabase.from("social_plan").insert(row);
      if (error) throw error;
      const gone = (item?.image_paths ?? []).filter((p) => !paths.includes(p));
      if (gone.length) await supabase.storage.from("social-plan").remove(gone);
      setEditing(false);
      onChanged();
    } catch {
      setError("Couldn't save that. Try again?");
    }
    setBusy(false);
  }

  async function setPosted(on: boolean) {
    if (!item) return;
    await createClient()
      .from("social_plan")
      .update({ posted_at: on ? new Date().toISOString() : null })
      .eq("id", item.id);
    onChanged();
  }

  async function move() {
    if (!item || !when) return;
    await createClient()
      .from("social_plan")
      .update({ day: when, updated_at: new Date().toISOString() })
      .eq("id", item.id);
    setMoving(false);
    onChanged();
  }

  async function remove() {
    if (!item) return;
    const supabase = createClient();
    await supabase.from("social_plan").delete().eq("id", item.id);
    if (item.image_paths.length)
      await supabase.storage.from("social-plan").remove(item.image_paths);
    onChanged();
  }

  async function getFiles() {
    const files: File[] = [];
    const base =
      (item?.note || "post")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "post";
    for (const [n, i] of imgs.entries()) {
      if (i.file) files.push(i.file);
      else if (i.url) {
        const b = await fetch(i.url).then((r) => r.blob());
        files.push(
          new File(
            [b],
            `${base}-${n + 1}.${b.type === "image/jpeg" ? "jpg" : "png"}`,
            { type: b.type },
          ),
        );
      }
    }
    return { files, base };
  }

  useEffect(() => {
    if (editing || !imgs.some((i) => i.url || i.file)) return;
    let live = true;
    getFiles()
      .then((r) => live && setReady(r))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch when the images change
  }, [editing, imgs]);

  function share() {
    // No awaits before navigator.share: it must run in the tap itself.
    const files = ready?.files ?? [];
    if (caption) navigator.clipboard.writeText(caption).catch(() => {});
    const data: ShareData = { text: caption || undefined };
    if (files.length && navigator.canShare?.({ files })) data.files = files;
    navigator
      .share(data)
      .then(() => {
        setDone(caption ? "Shared · caption copied" : "Shared");
        setTimeout(() => setDone(""), 3000);
      })
      .catch((e: Error) => {
        if (e?.name === "AbortError") return; // closed the share sheet
        setDone("Couldn't open sharing here. Try Download.");
        setTimeout(() => setDone(""), 4000);
      });
  }

  // Download: every image as its own photo, caption copied (no zip since
  // Kai, 19 Nov 2026).
  async function download() {
    setBusy(true);
    try {
      const { files } = ready ?? (await getFiles());
      if (caption) await navigator.clipboard.writeText(caption).catch(() => {});
      await saveFiles(files);
      setDone(
        `${files.length === 1 ? "Saved" : `${files.length} photos saved`}${caption ? " · caption copied" : ""}`,
      );
      setTimeout(() => setDone(""), 3000);
    } catch {
      setDone("Couldn't download. Try again?");
      setTimeout(() => setDone(""), 4000);
    } finally {
      setBusy(false);
    }
  }

  // Download as zip (Kai, 11 Dec 2026: "option to download as compressed
  // file"; one-at-a-time missed some of a 20-slide carousel): one .zip with
  // every slide in order plus the caption(s). Images are stored, not
  // re-squeezed (PNG/JPEG are already compressed), so it's quick on phones.
  async function downloadZip() {
    setZipping(true);
    try {
      const { files, base } = ready ?? (await getFiles());
      const { zipSync, strToU8 } = await import("fflate");
      const pad = String(files.length).length;
      const entries: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> =
        {};
      for (const [n, f] of files.entries()) {
        const ext = f.name.split(".").pop() || "png";
        entries[
          `${base}-${String(n + 1).padStart(Math.max(2, pad), "0")}.${ext}`
        ] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }];
      }
      if (caption) entries["caption.txt"] = strToU8(caption);
      if (caps.length > 1)
        caps.forEach((c, n) => {
          entries[`caption-${String(n + 1).padStart(2, "0")}.txt`] = strToU8(c);
        });
      const zip = zipSync(entries);
      await saveFiles([
        new File([zip as BlobPart], `${base}.zip`, {
          type: "application/zip",
        }),
      ]);
      setDone(
        `Zip saved · ${files.length} ${files.length === 1 ? "image" : "images"}`,
      );
      setTimeout(() => setDone(""), 3000);
    } catch {
      setDone("Couldn't make the zip. Try again?");
      setTimeout(() => setDone(""), 4000);
    } finally {
      setZipping(false);
    }
  }

  if (!editing && item)
    return (
      <li
        className={`rounded-xl p-3 ring-1 ${item.posted_at ? "bg-stone-50 ring-black/5" : placeholder ? "border border-dashed border-stone-300 bg-white ring-transparent" : "bg-white ring-pink/40"}`}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {item.note && (
              <p
                className={`text-sm font-medium ${item.posted_at ? "text-stone-400 line-through" : ""}`}
              >
                {item.note}
              </p>
            )}
            {item.caption && (
              <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-sm text-stone-600">
                {item.caption}
              </p>
            )}
            <p className="mt-1 text-xs text-stone-500">
              {item.posted_at
                ? "Posted"
                : placeholder
                  ? "Idea"
                  : "Ready to post"}
              {item.platforms.length > 0 &&
                ` · ${item.platforms.map(platformLabel).join(", ")}`}
            </p>
          </div>
          {imgs[0]?.url && (
            // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
            <img
              src={imgs[0].url}
              alt=""
              className="h-14 w-14 shrink-0 rounded-lg object-cover"
            />
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="font-semibold text-navy hover:underline"
          >
            {placeholder ? "Fill in the post" : "Edit"}
          </button>
          {item.caption && caps.length < 2 && (
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(item.caption!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="text-stone-500 hover:text-navy"
            >
              {copied ? "Copied" : "Copy caption"}
            </button>
          )}
          {!placeholder &&
            typeof navigator !== "undefined" &&
            "share" in navigator && (
              <button
                type="button"
                onClick={share}
                disabled={imgs.length > 0 && !ready}
                className="text-stone-500 hover:text-navy disabled:opacity-50"
              >
                {imgs.length > 0 && !ready ? "Getting it ready…" : "Share"}
              </button>
            )}
          {imgs.length > 0 && (
            <button
              type="button"
              onClick={download}
              disabled={busy}
              className="text-stone-500 hover:text-navy disabled:opacity-50"
            >
              {busy ? "Downloading…" : "Download"}
            </button>
          )}
          {imgs.length > 0 && (
            <button
              type="button"
              onClick={downloadZip}
              disabled={zipping}
              className="text-stone-500 hover:text-navy disabled:opacity-50"
            >
              {zipping ? "Zipping…" : "Download zip"}
            </button>
          )}
          {done && <span className="font-medium text-navy">{done}</span>}
          {caps.length > 1 && (
            <button
              type="button"
              onClick={() => setShowCaps(!showCaps)}
              className="text-stone-500 hover:text-navy"
            >
              {showCaps ? "Hide captions" : "Captions one by one"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPosted(!item.posted_at)}
            className="text-stone-500 hover:text-navy"
          >
            {item.posted_at ? "Not posted yet" : "Mark as posted"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMoving(!moving);
              setConfirmDelete(false);
            }}
            className="text-stone-500 hover:text-navy"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(!confirmDelete);
              setMoving(false);
            }}
            className="text-stone-400 hover:text-red-700"
          >
            Delete
          </button>
        </div>
        {showCaps && <CaptionList captions={caps} name={item.note} />}
        {moving && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-600">Move to</span>
            <input
              type="date"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="rounded-lg bg-white px-2 py-1 text-sm ring-1 ring-black/10"
            />
            <button
              type="button"
              onClick={move}
              disabled={!when || when === item.day}
              className="rounded-lg bg-navy px-2.5 py-1 font-semibold text-white disabled:opacity-50"
            >
              Move
            </button>
            {[1, 7].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setWhen(addDays(item.day, n))}
                className="text-stone-500 hover:text-navy hover:underline"
              >
                {n === 1 ? "Next day" : "Next week"}
              </button>
            ))}
          </div>
        )}
        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="text-stone-600">Delete this?</span>
            <button
              type="button"
              onClick={remove}
              className="font-semibold text-red-700 hover:underline"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="text-stone-500 hover:underline"
            >
              Cancel
            </button>
          </div>
        )}
      </li>
    );

  return (
    <li className="rounded-xl bg-white p-3 ring-1 ring-black/10">
      <label className="block text-xs font-medium text-stone-600">
        Idea
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What's this post about?"
          className="mt-1 block w-full rounded-lg bg-white px-2.5 py-1.5 text-sm font-normal ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
        />
      </label>
      <label className="mt-2 block text-xs font-medium text-stone-600">
        Caption
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={Math.min(12, Math.max(3, caption.split("\n").length + 1))}
          placeholder="Paste or write the post"
          className="mt-1 block w-full resize-y rounded-lg bg-white px-2.5 py-1.5 text-sm font-normal ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PLAN_PLATFORMS.map((p) => {
          const on = platforms.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                setPlatforms(
                  on
                    ? platforms.filter((x) => x !== p.id)
                    : [...platforms, p.id],
                )
              }
              className={`rounded-full px-3 py-0.5 text-xs font-medium ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {imgs.map((i, n) => (
          <span key={i.path ?? i.url} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed or local URL */}
            <img
              src={i.url}
              alt=""
              className="h-16 w-16 rounded-lg object-cover ring-1 ring-black/10"
            />
            <button
              type="button"
              aria-label="Remove image"
              onClick={() => setImgs(imgs.filter((_, k) => k !== n))}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-navy text-xs text-white"
            >
              ×
            </button>
          </span>
        ))}
        <label className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-navy ring-1 ring-black/10 hover:bg-stone-50">
          Add images
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              setImgs([
                ...imgs,
                ...files.map((f) => ({ file: f, url: URL.createObjectURL(f) })),
              ]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs font-medium text-stone-600">
        Day
        <input
          type="date"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className="rounded-lg bg-white px-2 py-1 text-sm font-normal ring-1 ring-black/10"
        />
      </label>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        {item ? (
          confirmDelete ? (
            <span className="flex items-center gap-2 text-xs">
              Delete this post?
              <button
                type="button"
                onClick={remove}
                className="font-semibold text-red-700 hover:underline"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-stone-500 hover:underline"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-xs text-stone-400 hover:text-red-700 hover:underline"
            >
              Delete
            </button>
          )
        ) : (
          <span />
        )}
        <span className="flex gap-2">
          <button
            type="button"
            onClick={() => (item ? setEditing(false) : onCancel?.())}
            className="rounded-lg px-3 py-1.5 text-sm text-stone-500 hover:bg-stone-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </span>
      </div>
    </li>
  );
}

// Meet the Members (Kai, 6 Nov): each slide's caption on its own, to copy
// or download one at a time.
function CaptionList({
  captions,
  name,
}: {
  captions: string[];
  name: string | null;
}) {
  const [copied, setCopied] = useState(-1);
  const base =
    (name || "caption")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "caption";
  function download(text: string, n: number) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = `${base}-caption-${String(n + 1).padStart(2, "0")}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
  return (
    <ol className="mt-2 space-y-1.5">
      {captions.map((c, n) => (
        <li key={n} className="rounded-lg bg-stone-50 p-2 ring-1 ring-black/5">
          <div className="flex items-start gap-2">
            <span className="w-5 shrink-0 pt-0.5 text-xs font-semibold text-stone-400">
              {n + 1}
            </span>
            <p className="min-w-0 flex-1 whitespace-pre-line text-xs text-stone-700">
              {c}
            </p>
          </div>
          <div className="mt-1 flex justify-end gap-3 text-xs">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(c).catch(() => {});
                setCopied(n);
                setTimeout(() => setCopied(-1), 1500);
              }}
              className="font-semibold text-pink-ink hover:underline"
            >
              {copied === n ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={() => download(c, n)}
              className="text-stone-500 hover:text-navy"
            >
              Download
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}
