"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PhotoLightbox } from "@/components/photo-lightbox";
import {
  PHOTO_SIZES,
  PhotoSizeSlider,
  usePhotoSize,
  usePinchSize,
  wantsFullPhoto,
} from "@/components/photo-size";
import { loadCommunityPhotos, type EventPhoto } from "@/lib/event-photos";
import {
  TagFilter,
  matchesFilter,
  type PhotoFilter,
} from "@/components/photo-tile";
import { UpvoteButtons, usePhotoUpvotes } from "@/components/photo-upvote";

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
const when = (p: EventPhoto) =>
  !p.takenYear
    ? "Date unknown"
    : p.takenMonth
      ? `${MONTHS[p.takenMonth - 1]} ${p.takenYear}`
      : String(p.takenYear);

// The Photo Hub for members: look, filter, download and upvote (Kai, 14 Dec
// 2026). No other changes.
export function PhotoHubView({ teamId }: { teamId: string }) {
  const [photos, setPhotos] = useState<EventPhoto[] | null>(null);
  const [filter, setFilter] = useState<PhotoFilter>(null);
  const [big, setBig] = useState<EventPhoto | null>(null);
  const [size, setSize] = usePhotoSize();
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  usePinchSize(gridEl, size, setSize);
  const [sharing, setSharing] = useState(false);
  const up = usePhotoUpvotes(teamId);
  const [byVotes, setByVotes] = useState(false);

  // Share the photo itself (the link only works for an hour), through the
  // phone's share sheet. Where that isn't available, download it instead.
  async function share(p: EventPhoto) {
    setSharing(true);
    try {
      const blob = await (await fetch(p.url)).blob();
      const type = blob.type || "image/jpeg";
      const ext = type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      const file = new File([blob], `we-the-free-${p.id.slice(0, 8)}.${ext}`, {
        type,
      });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch {
      // Closing the share sheet counts as an error; nothing to do.
    }
    setSharing(false);
  }

  useEffect(() => {
    let live = true;
    loadCommunityPhotos(createClient(), teamId).then((p) => {
      if (live) setPhotos(p);
    });
    return () => {
      live = false;
    };
  }, [teamId]);

  if (photos === null)
    return <p className="text-sm text-stone-500">Loading…</p>;
  if (photos.length === 0)
    return (
      <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-5 text-center text-sm text-stone-500">
        No photos here yet.
      </p>
    );

  const groups: { label: string; list: EventPhoto[] }[] = [];
  if (byVotes && up.ready)
    groups.push({
      label: "Most upvoted",
      list: photos
        .filter((x) => up.get(x.id).votes > 0 && matchesFilter(x, filter))
        .sort((a, b) => up.get(b.id).votes - up.get(a.id).votes),
    });
  else
    for (const p of photos.filter((x) => matchesFilter(x, filter))) {
      const label = when(p);
      const g = groups.find((x) => x.label === label);
      if (g) g.list.push(p);
      else groups.push({ label, list: [p] });
    }

  return (
    <div>
      <TagFilter photos={photos} value={filter} onChange={setFilter} />
      {up.ready && (
        <div className="mt-3 flex gap-1.5 text-sm">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setByVotes(v)}
              aria-pressed={byVotes === v}
              className={`rounded-full px-3 py-1 font-medium ring-1 ${byVotes === v ? "bg-navy text-white ring-navy" : "bg-white text-stone-600 ring-stone-300"}`}
            >
              {v ? "Most upvoted" : "By date"}
            </button>
          ))}
        </div>
      )}
      {up.note && (
        <p className="mt-2 rounded-lg bg-yellow/30 px-3 py-2 text-sm text-navy">
          {up.note}{" "}
          <button
            type="button"
            onClick={up.clearNote}
            className="font-medium underline"
          >
            OK
          </button>
        </p>
      )}
      <PhotoSizeSlider
        size={size}
        setSize={setSize}
        className="mt-3 justify-end"
      />
      <div ref={setGridEl}>
        {groups.map((g) => (
          <div key={g.label} className="mt-4">
            <h2 className="mb-1.5 text-sm font-semibold text-navy">
              {g.label}{" "}
              <span className="font-normal text-stone-400">
                {g.list.length}
              </span>
            </h2>
            <ul className={`grid gap-2 ${PHOTO_SIZES[size].grid}`}>
              {g.list.map((p) => (
                <li key={p.id} className="relative">
                  <button
                    type="button"
                    onClick={() => setBig(p)}
                    className="block aspect-square w-full overflow-hidden rounded-xl bg-stone-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                    <img
                      src={wantsFullPhoto(size) ? p.url : (p.thumb ?? p.url)}
                      alt={p.caption ?? ""}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </button>
                  {up.ready && (
                    <span className="absolute left-1.5 top-1.5">
                      <UpvoteButtons
                        v={up.get(p.id)}
                        left={up.supersLeft(p.year)}
                        onSet={(next) => up.set(p.id, p.year, next)}
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {big && (
        <PhotoLightbox
          photos={groups.flatMap((g) => g.list)}
          id={big.id}
          onMove={(id) => setBig(photos.find((x) => x.id === id) ?? null)}
          onClose={() => setBig(null)}
        >
          {(q) => (
            <>
              <div className="flex gap-2">
                {!q.noPromo && (
                  <button
                    type="button"
                    disabled={sharing}
                    onClick={(e) => {
                      e.stopPropagation();
                      share(q);
                    }}
                    className="rounded-xl bg-pink px-4 py-2 text-sm font-semibold text-navy hover:bg-pink-strong disabled:opacity-60"
                  >
                    {sharing ? "Getting it ready…" : "Share"}
                  </button>
                )}
                <a
                  href={q.url}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-navy"
                >
                  Download
                </a>
              </div>
              {q.noPromo && (
                <p className="text-center text-xs text-white/60">
                  This one isn&apos;t for sharing on social media.
                </p>
              )}
            </>
          )}
        </PhotoLightbox>
      )}
    </div>
  );
}
