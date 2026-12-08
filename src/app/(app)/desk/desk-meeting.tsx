"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { DeskEvent } from "./desk";

// Meeting view + agenda items on My Desk (Kai, 8 Dec 2026: "Want to be able to
// attach agenda items to meeting in calendar"; "Don't want clicking a meeting
// to go straight to google calendar, it should be an option but buried
// deeper"). Items live in desk_agenda (0302), keyed to desk_events.event_id
// (Google event id + "@" + start ms).

export type AgendaItem = {
  id: string;
  event_id: string;
  event_title: string | null;
  starts_at: string | null;
  body: string;
  done_at: string | null;
  sort_order: number;
  source: string | null;
  source_label: string | null;
  // created_at as a number, for a steady order.
  created_at_sort: number;
};

const base = (id: string) => id.split("@")[0];

// Items for a meeting: its own, plus unfinished ones from an earlier time of
// the same meeting that's no longer on the desk (moved, or last week's repeat
// of a weekly call), so nothing gets lost.
export function agendaFor(
  e: DeskEvent,
  items: AgendaItem[],
  events: DeskEvent[],
  now: number,
): AgendaItem[] {
  const live = new Set(events.map((x) => x.event_id));
  const b = base(e.event_id);
  // The first live instance of this meeting picks up the orphans.
  const first = events
    .filter((x) => base(x.event_id) === b)
    .sort((x, y) => x.starts_at.localeCompare(y.starts_at))
    .find((x) => !x.ends_at || Date.parse(x.ends_at) > now - 36e5);
  return items
    .filter(
      (i) =>
        i.event_id === e.event_id ||
        (first?.event_id === e.event_id &&
          !live.has(i.event_id) &&
          !i.done_at &&
          base(i.event_id) === b),
    )
    .sort(
      (x, y) =>
        x.sort_order - y.sort_order || x.created_at_sort - y.created_at_sort,
    );
}

function when(e: DeskEvent, tz: string) {
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(e.starts_at));
  if (e.all_day) return `${day} · All day`;
  const t = (iso: string) =>
    new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
    })
      .format(new Date(iso))
      .replace(" ", "")
      .toLowerCase();
  return `${day} · ${t(e.starts_at)}${e.ends_at ? `–${t(e.ends_at)}` : ""}`;
}

function isLink(s: string) {
  return /^https?:\/\/\S+$/.test(s.trim());
}

export function MeetingView({
  event,
  tz,
  items,
  setItems,
  onClose,
}: {
  event: DeskEvent;
  tz: string;
  // This meeting's items, in order.
  items: AgendaItem[];
  // Updates the desk's whole agenda list.
  setItems: (fn: (all: AgendaItem[]) => AgendaItem[]) => void;
  onClose: () => void;
}) {
  const supabase = createClient();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const esc = (k: KeyboardEvent) => {
      if (k.key === "Escape" && !editing) onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose, editing]);

  // Items carried over from an earlier time of this meeting move onto it.
  useEffect(() => {
    const moved = items.filter((i) => i.event_id !== event.event_id);
    if (!moved.length) return;
    setItems((all) =>
      all.map((i) =>
        moved.some((m) => m.id === i.id)
          ? { ...i, event_id: event.event_id, starts_at: event.starts_at }
          : i,
      ),
    );
    supabase
      .from("desk_agenda")
      .update({ event_id: event.event_id, starts_at: event.starts_at })
      .in(
        "id",
        moved.map((m) => m.id),
      )
      .then(() => {});
    // Only when the meeting opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.event_id]);

  function failed(msg: string) {
    setError(msg);
  }

  async function add() {
    const body = text.trim();
    if (!body) return;
    setText("");
    setError("");
    const row = await addAgendaItem(event, body, items);
    if ("error" in row) {
      setText(body);
      return failed(row.error);
    }
    setItems((all) => [...all, row]);
  }

  function patch(id: string, p: Partial<AgendaItem>) {
    const before = items.find((i) => i.id === id);
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...p } : i)));
    supabase
      .from("desk_agenda")
      .update(p)
      .eq("id", id)
      .then(({ error }) => {
        if (!error || !before) return;
        setItems((all) => all.map((i) => (i.id === id ? before : i)));
        failed("Couldn't save that. Try again.");
      });
  }

  function remove(id: string) {
    const before = items.find((i) => i.id === id);
    setItems((all) => all.filter((i) => i.id !== id));
    supabase
      .from("desk_agenda")
      .delete()
      .eq("id", id)
      .then(({ error }) => {
        if (!error || !before) return;
        setItems((all) => [...all, before]);
        failed("Couldn't remove that. Try again.");
      });
  }

  // Swap with the neighbour above (-1) or below (1): renumber this meeting.
  function move(id: string, dir: -1 | 1) {
    const i = items.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= items.length) return;
    const order = [...items];
    [order[i], order[j]] = [order[j], order[i]];
    const nums = new Map(order.map((x, n) => [x.id, n + 1]));
    setItems((all) =>
      all.map((x) =>
        nums.has(x.id) ? { ...x, sort_order: nums.get(x.id)! } : x,
      ),
    );
    for (const [rid, n] of nums)
      supabase
        .from("desk_agenda")
        .update({ sort_order: n })
        .eq("id", rid)
        .then(() => {});
  }

  const open = items.filter((i) => !i.done_at).length;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-start justify-center overflow-y-auto bg-navy/40 p-4 pt-[8vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={event.title || "Meeting"}
        className="w-full max-w-lg rounded-2xl bg-white text-navy shadow-2xl"
      >
        <div className="flex items-start gap-3 border-b border-stone-100 px-5 pb-3 pt-4">
          <span className="mt-1 h-10 w-1 shrink-0 rounded-full bg-cyan" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-stone-500">
              {when(event, tz)}
            </p>
            <h2 className="text-lg font-bold leading-snug">
              {event.title || "(no title)"}
            </h2>
            {event.location &&
              (isLink(event.location) ? (
                <a
                  href={event.location}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-sm text-cyan-700 underline"
                >
                  Join the call ↗
                </a>
              ) : (
                <p className="truncate text-sm text-stone-500">
                  {event.location}
                </p>
              ))}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-navy"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="mb-2 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-stone-400">
            Agenda
            {items.length > 0 && (
              <span className="normal-case tracking-normal">
                {open === 0 ? "All covered" : `${open} to cover`}
              </span>
            )}
          </p>
          {items.length === 0 && (
            <p className="mb-2 text-sm text-stone-400">
              Nothing on the agenda yet. Add what you want to bring up.
            </p>
          )}
          <ol className="space-y-1">
            {items.map((i, n) => (
              <li
                key={i.id}
                className="group flex items-start gap-2 rounded-lg px-1 py-1 hover:bg-stone-50"
              >
                <input
                  type="checkbox"
                  aria-label="Covered"
                  checked={!!i.done_at}
                  onChange={() =>
                    patch(i.id, {
                      done_at: i.done_at ? null : new Date().toISOString(),
                    })
                  }
                  className="mt-1 h-4 w-4 shrink-0 accent-cyan-600"
                />
                <div className="min-w-0 flex-1">
                  {editing === i.id ? (
                    <input
                      autoFocus
                      value={draft}
                      maxLength={500}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => {
                        const b = draft.trim();
                        if (b && b !== i.body) patch(i.id, { body: b });
                        setEditing(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          setDraft(i.body);
                          setEditing(null);
                        }
                      }}
                      className="w-full rounded-md border border-stone-300 px-2 py-0.5 text-sm"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(i.body);
                        setEditing(i.id);
                      }}
                      className={`block w-full text-left text-sm leading-snug ${i.done_at ? "text-stone-400 line-through" : ""}`}
                      title="Click to edit"
                    >
                      {i.body}
                    </button>
                  )}
                  {i.source_label && (
                    <p className="truncate text-[11px] text-stone-400">
                      From {i.source_label}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  <Tiny
                    label="Move up"
                    disabled={n === 0}
                    onClick={() => move(i.id, -1)}
                  >
                    ↑
                  </Tiny>
                  <Tiny
                    label="Move down"
                    disabled={n === items.length - 1}
                    onClick={() => move(i.id, 1)}
                  >
                    ↓
                  </Tiny>
                  <Tiny label="Remove" onClick={() => remove(i.id)}>
                    ×
                  </Tiny>
                </div>
              </li>
            ))}
          </ol>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              ref={input}
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add an agenda item"
              className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              Add
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-pink-700">{error}</p>}
        </div>

        <div className="flex justify-end border-t border-stone-100 px-5 py-2.5">
          {event.url && (
            <a
              href={event.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-stone-400 hover:text-navy hover:underline"
            >
              Open in Google Calendar ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function Tiny({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded text-sm text-stone-400 hover:bg-stone-200 hover:text-navy disabled:opacity-25"
    >
      {children}
    </button>
  );
}

// Saves one item at the end of a meeting's agenda.
export async function addAgendaItem(
  event: DeskEvent,
  body: string,
  existing: AgendaItem[],
  from?: { source: string; label: string },
): Promise<AgendaItem | { error: string }> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("desk_agenda")
    .insert({
      event_id: event.event_id,
      event_title: event.title,
      starts_at: event.starts_at,
      body: body.slice(0, 500),
      sort_order: Math.max(0, ...existing.map((i) => i.sort_order)) + 1,
      source: from?.source ?? null,
      source_label: from?.label.slice(0, 200) ?? null,
    })
    .select(AGENDA_COLUMNS)
    .single();
  if (error || !data) return { error: "Couldn't add that. Try again." };
  return withSort(data as AgendaRow);
}

export const AGENDA_COLUMNS =
  "id, event_id, event_title, starts_at, body, done_at, sort_order, source, source_label, created_at";

export type AgendaRow = Omit<AgendaItem, "created_at_sort"> & {
  created_at?: string;
};
export function withSort(row: AgendaRow): AgendaItem {
  return { ...row, created_at_sort: Date.parse(row.created_at ?? "") || 0 };
}

// "Add to a meeting's agenda" for an email, chat or action row.
export function AgendaMenu({
  meetings,
  tz,
  suggestion,
  from,
  onAdd,
  label = false,
  align = "right",
}: {
  // Coming up, soonest first.
  meetings: DeskEvent[];
  tz: string;
  suggestion: string;
  from: { source: string; label: string };
  onAdd: (
    e: DeskEvent,
    body: string,
    from: { source: string; label: string },
  ) => void;
  label?: boolean;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(suggestion);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const short = (iso: string, allDay: boolean) =>
    new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(allDay ? {} : { hour: "numeric", minute: "2-digit" }),
    }).format(new Date(iso));

  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title="Add to a meeting's agenda"
        aria-label="Add to a meeting's agenda"
        aria-expanded={open}
        onClick={() => {
          if (!open) setText(suggestion);
          setOpen(!open);
        }}
        className={
          label
            ? "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-navy"
            : "flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-navy"
        }
      >
        <AgendaIcon />
        {label && "Add to agenda"}
      </button>
      {open && (
        <div
          className={`absolute top-full z-[90] mt-1 w-72 rounded-xl bg-white p-2 text-navy shadow-xl ring-1 ring-black/10 ${align === "right" ? "right-0" : "left-0"}`}
        >
          <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Add to the agenda for…
          </p>
          <input
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            className="mb-1.5 w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
            aria-label="Agenda item"
          />
          {meetings.length === 0 ? (
            <p className="px-1 py-1 text-sm text-stone-400">
              No meetings in the next two weeks.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {meetings.map((m) => (
                <button
                  key={m.event_id}
                  type="button"
                  disabled={!text.trim()}
                  onClick={() => {
                    setOpen(false);
                    onAdd(m, text.trim(), from);
                  }}
                  className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-stone-100 disabled:opacity-40"
                >
                  <span className="block truncate text-sm">
                    {m.title || "(no title)"}
                  </span>
                  <span className="block text-[11px] text-stone-500">
                    {short(m.starts_at, m.all_day)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AgendaIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="3.5" y="3" width="13" height="14.5" rx="2" />
      <path d="M7 7.5h6M7 10.5h6M7 13.5h3.5" />
    </svg>
  );
}
