"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/sheet";
import { createClient } from "@/lib/supabase/client";
import type { Agenda, GstMeeting } from "@/lib/gst-meetings";
import { AgendaDrop, saveAgenda, totalMinutes } from "@/components/gst-agenda";
import { zonedToUtc } from "@/components/meeting-planner";

// GST (Global Support Team) meetings on the Events tab for RSLs, Community
// Managers and God (Kai, 8 Dec 2026). God / CM add and change them here.

const REPEATS: [number, string][] = [
  [0, "Just once"],
  [1, "Every week"],
  [2, "Every 2 weeks"],
  [4, "Every 4 weeks"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// "+ Add a GST meeting" beside the Upcoming heading, or "Edit" on a row.
export function GstMeetingButton({
  meeting,
  label,
  className,
}: {
  meeting?: GstMeeting;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      {open && <GstSheet meeting={meeting} onClose={() => setOpen(false)} />}
    </>
  );
}

function GstSheet({
  meeting,
  onClose,
}: {
  meeting?: GstMeeting;
  onClose: () => void;
}) {
  const router = useRouter();
  const start = meeting ? new Date(meeting.starts_at) : null;
  const end = meeting?.ends_at ? new Date(meeting.ends_at) : null;
  const [title, setTitle] = useState(meeting?.title ?? "GST Meeting");
  const [date, setDate] = useState(start ? localDate(start) : "");
  const [from, setFrom] = useState(start ? localTime(start) : "08:00");
  const [to, setTo] = useState(end ? localTime(end) : start ? "" : "10:00");
  const [link, setLink] = useState(meeting?.link ?? "");
  const [notes, setNotes] = useState(meeting?.notes ?? "");
  const [repeat, setRepeat] = useState(0);
  const [count, setCount] = useState(6);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [agenda, setAgenda] = useState<{ a: Agenda; file: string } | null>(
    null,
  );

  // Fill the form from a dropped agenda (Kai, 10 Dec 2026): name, day and
  // times (converted from the document's time zone to this browser's).
  function fromAgenda(a: Agenda, file: string) {
    setAgenda({ a, file });
    setRepeat(0);
    if (a.title) setTitle(a.title.slice(0, 120));
    if (a.link) setLink(a.link);
    if (a.date && a.start) {
      let zone = a.timezone || "Etc/UTC";
      try {
        new Intl.DateTimeFormat("en", { timeZone: zone });
      } catch {
        zone = "Etc/UTC";
      }
      const at = new Date(zonedToUtc(a.date, a.start, zone));
      setDate(localDate(at));
      setFrom(localTime(at));
      const mins = a.end
        ? (zonedToUtc(a.date, a.end, zone) - +at) / 60000
        : totalMinutes(a);
      if (mins > 0) setTo(localTime(new Date(+at + mins * 60000)));
      else if (mins < 0)
        setTo(localTime(new Date(+at + (mins + 1440) * 60000)));
    }
  }

  async function save() {
    if (!date || !from) return setError("Pick the day and start time.");
    const startsAt = new Date(`${date}T${from}`);
    let endsAt = to ? new Date(`${date}T${to}`) : null;
    // Ends after midnight (e.g. 11pm – 1am).
    if (endsAt && endsAt <= startsAt) endsAt = new Date(+endsAt + 864e5);
    setBusy(true);
    setError("");
    const { data: id, error } = await createClient().rpc("save_gst_meeting", {
      p_id: meeting?.id ?? null,
      p_title: title.trim() || "GST Meeting",
      p_starts_at: startsAt.toISOString(),
      p_ends_at: endsAt?.toISOString() ?? null,
      p_link: link.trim() || null,
      p_notes: notes.trim() || null,
      p_repeat_weeks: meeting ? 0 : repeat,
      p_count: meeting || !repeat ? 1 : count,
    });
    if (error) {
      setBusy(false);
      return setError("Couldn't save it. Try again in a moment.");
    }
    if (agenda && id) {
      const e = await saveAgenda(id as string, agenda.a, agenda.file);
      setBusy(false);
      if (e) return setError(e);
      router.push(`/gst/${id}`);
      return;
    }
    setBusy(false);
    router.refresh();
    onClose();
  }

  async function remove() {
    if (!meeting || !confirm("Remove this GST meeting?")) return;
    setBusy(true);
    const { error } = await createClient().rpc("delete_gst_meeting", {
      p_id: meeting.id,
    });
    setBusy(false);
    if (error) return setError("Couldn't remove it. Try again in a moment.");
    router.refresh();
    onClose();
  }

  const input =
    "mt-1 block w-full rounded-xl bg-white px-3 py-2 text-sm text-navy ring-1 ring-stone-300 placeholder:text-stone-400";
  return (
    <Sheet
      title={meeting ? "GST meeting" : "Add a GST meeting"}
      onClose={onClose}
    >
      <div className="space-y-4">
        <p className="text-sm text-stone-500">
          Shows on the Events tab for Regional Support Leads and Community
          Managers. Times are in your time zone; everyone sees their own.
        </p>
        {!meeting &&
          (agenda ? (
            <p className="rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
              Filled in from {agenda.file}. The agenda ({agenda.a.items.length}{" "}
              items) is saved with the meeting.{" "}
              <button
                type="button"
                onClick={() => setAgenda(null)}
                className="text-xs text-stone-500 hover:underline"
              >
                Don&apos;t use it
              </button>
            </p>
          ) : (
            <AgendaDrop
              label="Got the agenda? Drop it here to fill this in"
              onAgenda={fromAgenda}
            />
          ))}
        <label className="block text-sm font-medium text-navy">
          Name
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            className={input}
          />
        </label>
        <div className="flex flex-wrap gap-4">
          <label className="block text-sm font-medium text-navy">
            Day
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-navy">
            From
            <input
              type="time"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-navy">
            To
            <input
              type="time"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={input}
            />
          </label>
        </div>
        <label className="block text-sm font-medium text-navy">
          Meeting link
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://zoom.us/j/…"
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-navy">
          Notes (optional)
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="e.g. Q1 review, bring your numbers"
            className={input}
          />
        </label>
        {!meeting && !agenda && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-navy">Repeat</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {REPEATS.map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRepeat(v)}
                  aria-pressed={repeat === v}
                  className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${
                    repeat === v
                      ? "bg-navy text-white ring-navy"
                      : "bg-white text-stone-500 ring-stone-300"
                  }`}
                >
                  {l}
                </button>
              ))}
              {repeat > 0 && (
                <label className="ml-2 flex items-center gap-1.5 text-xs text-stone-600">
                  for
                  <input
                    type="number"
                    min={2}
                    max={52}
                    value={count}
                    onChange={(e) =>
                      setCount(
                        Math.min(52, Math.max(2, Number(e.target.value) || 2)),
                      )
                    }
                    className="w-16 rounded-lg bg-white px-2 py-1 text-sm text-navy ring-1 ring-stone-300"
                  />
                  meetings
                </label>
              )}
            </div>
          </div>
        )}
        {error && <p className="text-sm text-[#b91c1c]">{error}</p>}
        <div className="flex items-center justify-end gap-2">
          {meeting && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="mr-auto text-xs font-medium text-stone-400 hover:text-[#b91c1c] hover:underline"
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : meeting ? "Save" : "Add"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
