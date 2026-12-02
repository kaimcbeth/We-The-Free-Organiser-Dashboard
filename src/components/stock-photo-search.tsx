"use client";

import { useEffect, useRef, useState } from "react";

type Photo = {
  id: string;
  thumb: string;
  width: number;
  height: number;
  credit: string;
};

// Words that don't help a photo search ("Vegan Picnic & Pickleball" →
// "picnic pickleball").
const SKIP =
  /\b(vegan|plant[- ]based|wtf|we the free|community|event|social|the|and|of|in|at|with|for)\b|[^\p{L}\p{N}\s]/giu;
export const stockQuery = (heading: string) =>
  heading.replace(SKIP, " ").replace(/\s+/g, " ").trim().toLowerCase();

// Search box + results; tapping one fetches it through /stock-photos/image
// (our own address, so the canvas can use it) and hands it over as a File.
export function StockPhotoSearch({
  initial,
  onPick,
  onDevice,
  onClose,
}: {
  initial: string;
  onPick: (file: File) => void;
  onDevice: () => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState(initial);
  const [ran, setRan] = useState("");
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const box = useRef<HTMLInputElement>(null);

  const search = async (text: string) => {
    const t = text.trim();
    if (t.length < 2) return;
    setRan(t);
    setPhotos(null);
    setError("");
    try {
      const r = await fetch(`/stock-photos?q=${encodeURIComponent(t)}`);
      const j = (await r.json()) as {
        source: string;
        photos: Photo[];
        error?: string;
      };
      setSource(j.source);
      setPhotos(j.photos);
      if (j.error)
        setError("The photo search isn't answering. Try again soon.");
    } catch {
      setPhotos([]);
      setError("The photo search isn't answering. Try again soon.");
    }
  };

  // Search straight away with the event's words.
  useEffect(() => {
    box.current?.focus();
    if (initial.trim().length >= 2)
      fetch(`/stock-photos?q=${encodeURIComponent(initial.trim())}`)
        .then((r) => r.json())
        .then((j: { source: string; photos: Photo[] }) => {
          setRan(initial.trim());
          setSource(j.source);
          setPhotos(j.photos);
        })
        .catch(() => setPhotos([]));
  }, [initial]);

  const pick = async (p: Photo) => {
    setBusy(p.id);
    setError("");
    try {
      const r = await fetch(
        `/stock-photos/image?id=${encodeURIComponent(p.id)}`,
      );
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      onPick(
        new File([blob], `stock-${p.id.replace(":", "-")}.jpg`, {
          type: blob.type || "image/jpeg",
        }),
      );
      onClose();
    } catch {
      setError("That photo wouldn't load. Try another one.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-black/10">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy">Add a photo</p>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-stone-500 hover:text-navy"
        >
          Close
        </button>
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(q);
        }}
      >
        <input
          ref={box}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search stock photos, e.g. pickleball"
          className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm ring-1 ring-black/15"
        />
        <button
          type="submit"
          className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white"
        >
          Search
        </button>
      </form>
      <button
        type="button"
        onClick={onDevice}
        className="mt-1.5 text-xs text-stone-500 hover:text-navy hover:underline"
      >
        Or choose a photo from your device
      </button>
      <p className="mt-1 text-xs text-stone-500">
        <a
          href={`https://www.google.com/search?tbm=isch&tbs=il:cl&q=${encodeURIComponent(q.trim() || initial)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-navy hover:underline"
        >
          Search Google Images ↗
        </a>{" "}
        (free-to-reuse photos only): copy one you like, come back and press
        Ctrl+V.
      </p>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {photos === null && ran && (
        <p className="mt-3 text-xs text-stone-500">Searching…</p>
      )}
      {photos && photos.length === 0 && ran && !error && (
        <p className="mt-3 text-xs text-stone-500">
          No photos for &ldquo;{ran}&rdquo;. Try a simpler word.
        </p>
      )}
      {photos && photos.length > 0 && (
        <>
          <div className="mt-3 grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!!busy}
                onClick={() => pick(p)}
                title={p.credit ? `Photo: ${p.credit}` : undefined}
                className="relative aspect-square overflow-hidden rounded-lg bg-stone-100 ring-pink hover:ring-2 disabled:opacity-60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- stock thumbnail */}
                <img
                  src={p.thumb}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {busy === p.id && (
                  <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-semibold text-navy">
                    Adding…
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-stone-400">
            Free photos from {source}, no credit needed.
          </p>
        </>
      )}
    </div>
  );
}
