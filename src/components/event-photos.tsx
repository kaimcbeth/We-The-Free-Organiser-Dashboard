"use client";

import { useRef, useState } from "react";
import type { EventPhoto } from "@/lib/event-photos";
import { PhotoUploader } from "@/components/photo-uploader";
import { PhotoDropButton } from "@/components/photo-drop-button";
import {
  BulkBar,
  selectRange,
  PhotoTile,
  savePhoto,
  type PhotoChange,
} from "@/components/photo-tile";
import { UpvoteButtons, usePhotoUpvotes } from "@/components/photo-upvote";

// An event's photos: add more, tag and upvote them, or keep one out of promo.
export function EventPhotos({
  teamId,
  eventId,
  photos: initial,
}: {
  teamId: string;
  eventId: string;
  photos: EventPhoto[];
}) {
  const [photos, setPhotos] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string> | null>(null); // select mode
  const anchor = useRef<string | null>(null); // last photo clicked (shift-click)
  const up = usePhotoUpvotes(teamId);

  function flag(p: EventPhoto, c: PhotoChange) {
    setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, ...c } : x)));
    savePhoto(p.id, c);
  }

  function bulk(make: (p: EventPhoto) => PhotoChange) {
    for (const p of photos.filter((x) => sel?.has(x.id))) flag(p, make(p));
  }

  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-navy">
          Photos{" "}
          {photos.length > 0 && (
            <span className="font-normal text-stone-400">{photos.length}</span>
          )}
        </h2>
        <span className="flex items-center gap-3">
          {photos.length > 1 && !sel && (
            <button
              type="button"
              onClick={() => {
                setOpen(null);
                setSel(new Set());
              }}
              className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
            >
              Select
            </button>
          )}
          <PhotoUploader
            teamId={teamId}
            eventId={eventId}
            droppable
            dropLabel="Drop photos to add them to this event"
          />
          <PhotoDropButton
            teamId={teamId}
            eventId={eventId}
            eventLabel="this event"
          />
        </span>
      </div>
      {up.note && (
        <p className="mb-2 rounded-lg bg-yellow/30 px-3 py-2 text-sm text-navy">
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
      {photos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-5 text-center text-sm text-stone-500">
          No photos yet. Add a few from the event: they&apos;re used on your
          promo graphics.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <PhotoTile
              key={p.id}
              p={p}
              teamId={teamId}
              open={open === p.id}
              onToggle={() => setOpen(open === p.id ? null : p.id)}
              onChange={(c) => flag(p, c)}
              vote={
                up.ready && !sel ? (
                  <UpvoteButtons
                    v={up.get(p.id)}
                    left={up.supersLeft(p.year)}
                    onSet={(next) => up.set(p.id, p.year, next)}
                  />
                ) : undefined
              }
              selected={sel?.has(p.id)}
              onModSelect={() => {
                anchor.current = p.id;
                setOpen(null);
                setSel((s) => {
                  const n = new Set(s ?? []);
                  if (n.has(p.id)) n.delete(p.id);
                  else n.add(p.id);
                  return n;
                });
              }}
              onSelect={
                sel
                  ? () => {
                      anchor.current = p.id;
                      setSel((s) => {
                        const n = new Set(s);
                        if (n.has(p.id)) n.delete(p.id);
                        else n.add(p.id);
                        return n;
                      });
                    }
                  : undefined
              }
              onShiftSelect={() => {
                const from = anchor.current;
                anchor.current = p.id;
                setOpen(null);
                setSel((s) =>
                  selectRange(
                    s,
                    photos.map((x) => x.id),
                    from,
                    p.id,
                  ),
                );
              }}
            />
          ))}
        </ul>
      )}
      {sel && (
        <>
          <div className="h-40" aria-hidden />
          <BulkBar
            teamId={teamId}
            photos={photos.filter((p) => sel.has(p.id))}
            total={photos.length}
            onApply={bulk}
            onSelectAll={() => setSel(new Set(photos.map((p) => p.id)))}
            onDone={() => setSel(null)}
          />
        </>
      )}
    </section>
  );
}
