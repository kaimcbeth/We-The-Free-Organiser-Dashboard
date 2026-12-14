"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { deviceFingerprint } from "@/lib/device-fingerprint";
import {
  SUPERS_PER_YEAR,
  SUPER_ERROR,
  UpvoteButtons,
  type VoteState,
} from "@/components/photo-upvote";

export type VotePhoto = {
  id: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  event: string | null;
  date: string;
  year: number;
  v: string; // changes when the photo's file does (cache key)
  mine: VoteState;
};

export type VoteInfo = {
  community: string;
  photos: VotePhoto[];
  supers_used: Record<string, number>;
};

const VOTER_KEY = "wtf-photo-voter";

// A random id kept in this browser: one vote per photo per browser.
function voterId() {
  try {
    let id = localStorage.getItem(VOTER_KEY);
    if (!id || id.length < 16) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(VOTER_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

const ERRORS: Record<string, string> = {
  closed:
    "This voting link has been replaced. Ask an organiser for the new one.",
  device: "This photo already has a vote from this phone or computer.",
  limit:
    "This photo has had a lot of votes from your internet connection already.",
  slow: "That's a lot of votes in a short time. Try again a bit later.",
  photo: "That photo isn't in the Photo Hub any more.",
  voter: "Your browser won't let this page remember your votes.",
};

function src(token: string, p: VotePhoto, full = false) {
  return `/vote/${token}/photo/${p.id}?v=${p.v}${full ? "&full=1" : ""}`;
}

function when(p: VotePhoto) {
  return new Date(p.date).toLocaleDateString("en-AU", {
    month: "long",
    year: "numeric",
  });
}

export function PhotoVote({
  token,
  initial,
}: {
  token: string;
  initial: VoteInfo;
}) {
  const [info, setInfo] = useState(initial);
  const [voter, setVoter] = useState<string | null>(null);
  const [fp, setFp] = useState<string | null>(null);
  const [mine, setMine] = useState<Map<string, VoteState>>(new Map());
  const [used, setUsed] = useState<Record<string, number>>({});
  const years = useMemo(
    () => [...new Set(initial.photos.map((p) => p.year))].sort((a, b) => b - a),
    [initial.photos],
  );
  const [year, setYear] = useState<number | null>(years[0] ?? null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [big, setBig] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [touchX, setTouchX] = useState<number | null>(null);

  // Which photos this browser has already voted for, and this device's
  // fingerprint (so clearing the browser doesn't give fresh votes; 0317).
  useEffect(() => {
    const id = voterId();
    deviceFingerprint().then(setFp);
    createClient()
      .rpc("photo_vote_info", { p_token: token, p_voter: id ?? "" })
      .then(({ data }) => {
        setVoter(id);
        const fresh = data as VoteInfo | null;
        if (!Array.isArray(fresh?.photos)) return;
        setInfo(fresh!);
        setUsed(fresh.supers_used ?? {});
        setMine(
          new Map(
            fresh.photos.filter((p) => p.mine).map((p) => [p.id, p.mine]),
          ),
        );
      });
  }, [token]);

  const shown = useMemo(
    () =>
      info.photos.filter((p) =>
        onlyMine ? mine.has(p.id) : year === null || p.year === year,
      ),
    [info.photos, mine, onlyMine, year],
  );
  const left = (y: number) =>
    Math.max(0, SUPERS_PER_YEAR - (used[String(y)] ?? 0));

  const vote = useCallback(
    async (p: VotePhoto, next: VoteState) => {
      if (!voter) {
        setNote(ERRORS.voter);
        return;
      }
      const before = mine.get(p.id) ?? null;
      if (before === next) return;
      const y = String(p.year);
      const d = (next === "super" ? 1 : 0) - (before === "super" ? 1 : 0);
      if (d > 0 && (used[y] ?? 0) >= SUPERS_PER_YEAR) {
        setNote(SUPER_ERROR(p.year));
        return;
      }
      const put = (s: VoteState, dd: number) => {
        setMine((m) => {
          const n = new Map(m);
          if (s) n.set(p.id, s);
          else n.delete(p.id);
          return n;
        });
        setUsed((u) => ({ ...u, [y]: Math.max(0, (u[y] ?? 0) + dd) }));
      };
      put(next, d);
      setNote(null);
      const { data, error } = await createClient().rpc("cast_photo_vote", {
        p_token: token,
        p_photo_id: p.id,
        p_voter: voter,
        p_state: next ?? "none",
        p_fp: fp,
      });
      const res = data as { ok: boolean; error?: string } | null;
      if (error || !res?.ok) {
        put(before, -d);
        setNote(
          res?.error === "supers"
            ? SUPER_ERROR(p.year)
            : (ERRORS[res?.error ?? ""] ??
                "Couldn't save that just now. Try again."),
        );
      }
    },
    [fp, mine, token, used, voter],
  );

  // Arrow keys and Esc in the big view.
  useEffect(() => {
    if (big === null) return;
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") setBig(null);
      if (e.key === "ArrowRight")
        setBig((b) => (b === null ? b : Math.min(shown.length - 1, b + 1)));
      if (e.key === "ArrowLeft")
        setBig((b) => (b === null ? b : Math.max(0, b - 1)));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big, shown.length]);

  const current = big === null ? null : shown[big];

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        Vote for our best photos
      </h1>
      <p className="mt-1 text-stone-600">
        Tap the arrow to upvote as many photos as you like. The double arrow is
        a supervote: it counts as 3, and you get {SUPERS_PER_YEAR} for each
        year&apos;s photos. Tap a photo to see it bigger.
      </p>

      <div className="sticky top-0 z-10 -mx-4 mt-4 flex flex-wrap items-center gap-2 bg-stone-50/95 px-4 py-2 backdrop-blur">
        {years.map((y) => (
          <button
            key={y}
            type="button"
            onClick={() => {
              setOnlyMine(false);
              setYear(y);
            }}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
              !onlyMine && year === y
                ? "bg-navy text-white ring-navy"
                : "bg-white text-navy ring-stone-300"
            }`}
          >
            {y}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOnlyMine(true)}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
            onlyMine
              ? "bg-navy text-white ring-navy"
              : "bg-white text-navy ring-stone-300"
          }`}
        >
          My votes {mine.size}
        </button>
        {!onlyMine && year !== null && (
          <span className="text-xs text-stone-500">
            Supervotes left for {year}: {left(year)} of {SUPERS_PER_YEAR}
          </span>
        )}
        {note && (
          <span className="ml-auto text-sm font-medium text-pink-ink">
            {note}
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 text-stone-500">
          {onlyMine
            ? "You haven't voted for any photos yet."
            : "No photos here yet."}
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p, i) => (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              onClick={() => setBig(i)}
              onKeyDown={(e) => e.key === "Enter" && setBig(i)}
              className={`group relative aspect-square cursor-zoom-in overflow-hidden rounded-xl bg-stone-200 ${
                mine.get(p.id) === "super"
                  ? "ring-4 ring-yellow"
                  : mine.has(p.id)
                    ? "ring-4 ring-pink"
                    : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- cached by the vote's own image route */}
              <img
                src={src(token, p)}
                alt={p.caption ?? p.event ?? "Photo"}
                loading="lazy"
                className="h-full w-full object-cover transition group-hover:scale-[1.02]"
              />
              <div
                className="absolute bottom-2 right-2"
                onClick={(e) => e.stopPropagation()}
              >
                <UpvoteButtons
                  v={{
                    votes: 0,
                    ups: 0,
                    supers: 0,
                    mine: mine.get(p.id) ?? null,
                  }}
                  left={left(p.year)}
                  onSet={(next) => vote(p, next)}
                  showCount={false}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {current && big !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-navy/95 text-white"
          onClick={() => setBig(null)}
        >
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span>
              {big + 1} of {shown.length}
            </span>
            <button
              type="button"
              onClick={() => setBig(null)}
              className="rounded-full px-3 py-1 font-semibold hover:bg-white/10"
            >
              Close
            </button>
          </div>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-2"
            onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX === null) return;
              const dx = e.changedTouches[0].clientX - touchX;
              setTouchX(null);
              if (dx < -50 && big < shown.length - 1) setBig(big + 1);
              if (dx > 50 && big > 0) setBig(big - 1);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- cached by the vote's own image route */}
            <img
              key={current.id}
              src={src(token, current, true)}
              alt={current.caption ?? current.event ?? "Photo"}
              className="max-h-full max-w-full rounded-lg object-contain"
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundImage: `url(${src(token, current)})`,
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
              }}
            />
            {big > 0 && (
              <button
                type="button"
                aria-label="Previous photo"
                onClick={(e) => {
                  e.stopPropagation();
                  setBig(big - 1);
                }}
                className="absolute left-2 rounded-full bg-black/40 px-3 py-2 text-2xl hover:bg-black/60"
              >
                ‹
              </button>
            )}
            {big < shown.length - 1 && (
              <button
                type="button"
                aria-label="Next photo"
                onClick={(e) => {
                  e.stopPropagation();
                  setBig(big + 1);
                }}
                className="absolute right-2 rounded-full bg-black/40 px-3 py-2 text-2xl hover:bg-black/60"
              >
                ›
              </button>
            )}
          </div>
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{current.event ?? "Photo Hub"}</p>
              <p className="text-white/70">
                {when(current)}
                {current.caption ? ` · ${current.caption}` : ""}
              </p>
            </div>
            <UpvoteButtons
              v={{
                votes: 0,
                ups: 0,
                supers: 0,
                mine: mine.get(current.id) ?? null,
              }}
              left={left(current.year)}
              onSet={(next) => vote(current, next)}
              showCount={false}
              large
            />
          </div>
        </div>
      )}
    </>
  );
}
