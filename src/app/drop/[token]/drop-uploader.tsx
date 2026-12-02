"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { shrink } from "@/components/photo-uploader";
import { hashBlob } from "@/lib/photo-hash";
import { EventPicker, eventSearchText } from "@/components/event-picker";
import { PHOTO_TAGS } from "@/lib/event-photos";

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

// Uploads photos through a temporary link: shrinks each one, puts it in the
// link's folder, then adds it to the Photo Hub (add_dropped_photo).
export function DropUploader({
  token,
  teamId,
  eventId,
  events = [],
  tz = "Australia/Sydney",
}: {
  token: string;
  teamId: string;
  eventId: string | null; // the link is for this event
  events?: { id: string; title: string; starts_at: string }[];
  tz?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [ended, setEnded] = useState(false);
  // The Photo Hub's details (Kai, 2 Dec 2026: "the full suite of tagging"),
  // used for every photo picked after they're set.
  const [pickEvent, setPickEvent] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [noPromo, setNoPromo] = useState(false);
  const [thisYear] = useState(() => new Date().getFullYear());
  const years = Array.from({ length: 12 }, (_, i) => thisYear - i);
  const choices = events.map((e) => {
    const d = new Date(e.starts_at);
    const date = d.toLocaleDateString("en-AU", {
      timeZone: tz,
      day: "numeric",
      month: "short",
      ...(d.getFullYear() !== thisYear ? { year: "numeric" } : {}),
    });
    return {
      id: e.id,
      label: `${date}: ${e.title}`,
      search: eventSearchText(e.title, e.starts_at),
    };
  });

  async function upload(files: File[]) {
    const list = files.filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    const supabase = createClient();
    setBusy(true);
    let done = 0;
    let failed = 0;
    for (const file of list) {
      setStatus(`Uploading ${done + failed + 1} of ${list.length}…`);
      try {
        const { blob, w, h } = await shrink(file);
        const phash = (await hashBlob(blob)) ?? "";
        const path = `${teamId}/${eventId ?? "library"}/drop-${token}-${crypto.randomUUID()}.jpg`;
        const up = await supabase.storage
          .from("event-photos")
          .upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        const { data } = await supabase.rpc("add_dropped_photo", {
          p_token: token,
          p_path: path,
          p_width: w,
          p_height: h,
          p_phash: phash,
          p_name: name,
          p_details: {
            event_id: eventId ? null : pickEvent || null,
            taken_year: !eventId && !pickEvent && year ? Number(year) : null,
            taken_month:
              !eventId && !pickEvent && year && month ? Number(month) : null,
            caption: caption.trim() || null,
            tags,
            no_promo: noPromo,
          },
        });
        if (data === "ended") {
          setEnded(true);
          break;
        }
        if (data !== "ok") throw new Error(String(data));
        done++;
      } catch {
        failed++;
      }
    }
    setBusy(false);
    setTotal((t) => t + done);
    setStatus(
      failed
        ? `${done} added, ${failed} didn't work. Try those again?`
        : `${done} photo${done === 1 ? "" : "s"} added. Thank you!`,
    );
  }

  if (ended)
    return (
      <p className="mt-6 rounded-2xl bg-white p-4 text-stone-700 shadow-sm ring-1 ring-black/5">
        This link has just ended
        {total
          ? `, but your ${total} photo${total === 1 ? " is" : "s are"} in`
          : ""}
        . Ask an organiser for a new QR code to add more.
      </p>
    );

  return (
    <div className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-stone-700">
          Your name (optional)
        </span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="So we know who took them"
          className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5"
        />
      </label>
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <p className="text-sm font-medium text-stone-700">
          About these photos{" "}
          <span className="font-normal text-stone-500">(all optional)</span>
        </p>
        {!eventId && choices.length > 0 && (
          <div>
            <span className="text-xs font-medium text-stone-500">
              Which event?
            </span>
            <EventPicker
              events={choices}
              value={pickEvent || null}
              onChange={(id) => setPickEvent(id ?? "")}
              noneLabel="Not from one event"
              placeholder="Pick the event (type to search)"
              className="mt-1 w-full"
            />
          </div>
        )}
        {!eventId && !pickEvent && (
          <div className="flex flex-wrap gap-2">
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                if (!e.target.value) setMonth("");
              }}
              className="rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-black/10"
              aria-label="Year"
            >
              <option value="">Year taken (if you know)</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={!year}
              className="rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-black/10 disabled:opacity-50"
              aria-label="Month"
            >
              <option value="">Month (optional)</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value.slice(0, 120))}
          placeholder="A note, e.g. Bondi outreach"
          className="w-full rounded-lg bg-white px-2.5 py-2 text-sm ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-cyan"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-500">Tags:</span>
          {PHOTO_TAGS.map((t) => {
            const on = tags.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setTags(on ? tags.filter((x) => x !== t.id) : [...tags, t.id])
                }
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={noPromo}
            onChange={(e) => setNoPromo(e.target.checked)}
            className="h-4 w-4 accent-pink"
          />
          Don&apos;t use these on social media
        </label>
        {total > 0 && (
          <p className="text-xs text-stone-500">
            These go on the next photos you add. Photos already added keep what
            they had.
          </p>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          upload(files);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy) upload([...e.dataTransfer.files]);
        }}
        className="flex w-full flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-pink bg-pink/10 px-4 py-10 text-navy hover:bg-pink/15 disabled:opacity-60"
      >
        <span className="text-xl font-bold">
          {total ? "Add more photos" : "Choose photos"}
        </span>
        <span className="text-sm text-stone-600">
          From your camera roll (or drop them here on a computer)
        </span>
      </button>
      {status && (
        <p
          className={`text-center ${status.includes("Thank") ? "font-semibold text-navy" : "text-stone-600"}`}
        >
          {status}
        </p>
      )}
    </div>
  );
}
