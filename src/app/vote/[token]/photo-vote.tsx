"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type VotePhoto = {
  id: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  event: string | null;
  date: string;
  v: string; // changes when the photo's file does (cache key)
  mine: boolean;
};

export type VoteInfo = {
  title: string;
  year: number;
  community: string;
  open: boolean;
  closes_at: string | null;
  photos: VotePhoto[];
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
  closed: "Voting has closed.",
  limit:
    "This photo has had a lot of votes from your internet connection already.",
  slow: "That's a lot of votes in a short time. Try again a bit later.",
  photo: "That photo isn't in the vote any more.",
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

function UpIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M12 4 4.5 12.5H9V20h6v-7.5h4.5L12 4Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function VoteButton({
  on,
  onClick,
  big = false,
}: {
  on: boolean;
  onClick: () => void;
  big?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={on}
      aria-label={on ? "Take back your upvote" : "Upvote this photo"}
      className={`flex items-center gap-1.5 rounded-full font-semibold shadow-md transition active:scale-95 ${
        big ? "px-5 py-2.5 text-base" : "px-3 py-1.5 text-sm"
      } ${
        on
          ? "bg-pink text-navy ring-2 ring-white"
          : "bg-white/90 text-navy ring-1 ring-stone-300 hover:bg-white"
      }`}
    >
      <UpIcon className={big ? "h-5 w-5" : "h-4 w-4"} />
      {on ? "Upvoted" : "Upvote"}
    </button>
  );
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
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [onlyMine, setOnlyMine] = useState(false);
  const [big, setBig] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [touchX, setTouchX] = useState<number | null>(null);

  // Which photos this browser has already upvoted.
  useEffect(() => {
    const id = voterId();
    const supabase = createClient();
    supabase
      .rpc("photo_vote_info", { p_token: token, p_voter: id ?? "" })
      .then(({ data }) => {
        setVoter(id);
        const fresh = data as VoteInfo | null;
        if (!Array.isArray(fresh?.photos)) return;
        setInfo(fresh!);
        setMine(new Set(fresh.photos.filter((p) => p.mine).map((p) => p.id)));
      });
  }, [token]);

  const shown = useMemo(
    () => (onlyMine ? info.photos.filter((p) => mine.has(p.id)) : info.photos),
    [info.photos, mine, onlyMine],
  );

  const toggle = useCallback(
    async (p: VotePhoto) => {
      if (!voter) {
        setNote(ERRORS.voter);
        return;
      }
      const on = !mine.has(p.id);
      const flip = (yes: boolean) =>
        setMine((m) => {
          const n = new Set(m);
          if (yes) n.add(p.id);
          else n.delete(p.id);
          return n;
        });
      flip(on);
      setNote(null);
      const { data, error } = await createClient().rpc("cast_photo_vote", {
        p_token: token,
        p_photo_id: p.id,
        p_voter: voter,
        p_on: on,
      });
      const res = data as { ok: boolean; error?: string } | null;
      if (error || !res?.ok) {
        flip(!on);
        setNote(
          ERRORS[res?.error ?? ""] ?? "Couldn't save that just now. Try again.",
        );
        if (res?.error === "closed") setInfo((i) => ({ ...i, open: false }));
      }
    },
    [mine, token, voter],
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

  if (!info.open)
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight">{info.title}</h1>
        <p className="mt-3 text-stone-600">
          Voting has closed. Thank you to everyone who voted!
        </p>
      </>
    );

  const current = big === null ? null : shown[big];

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">{info.title}</h1>
      <p className="mt-1 text-stone-600">
        Upvote your favourite photos from {info.year}. Pick as many as you like;
        tap a photo to see it bigger.
        {info.closes_at &&
          ` Voting closes ${new Date(info.closes_at).toLocaleString("en-AU", {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "numeric",
            minute: "2-digit",
          })}.`}
      </p>

      <div className="sticky top-0 z-10 -mx-4 mt-4 flex items-center gap-2 bg-stone-50/95 px-4 py-2 backdrop-blur">
        <button
          type="button"
          onClick={() => setOnlyMine(false)}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
            !onlyMine
              ? "bg-navy text-white ring-navy"
              : "bg-white text-navy ring-stone-300"
          }`}
        >
          All {info.photos.length}
        </button>
        <button
          type="button"
          onClick={() => setOnlyMine(true)}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
            onlyMine
              ? "bg-navy text-white ring-navy"
              : "bg-white text-navy ring-stone-300"
          }`}
        >
          My upvotes {mine.size}
        </button>
        {note && (
          <span className="ml-auto text-sm font-medium text-pink-ink">
            {note}
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 text-stone-500">
          {onlyMine
            ? "You haven't upvoted any photos yet."
            : "No photos in this vote yet."}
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
                mine.has(p.id) ? "ring-4 ring-pink" : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- cached by the vote's own image route */}
              <img
                src={src(token, p)}
                alt={p.caption ?? p.event ?? "Photo"}
                loading="lazy"
                className="h-full w-full object-cover transition group-hover:scale-[1.02]"
              />
              <div className="absolute bottom-2 right-2">
                <VoteButton on={mine.has(p.id)} onClick={() => toggle(p)} />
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
            <VoteButton
              big
              on={mine.has(current.id)}
              onClick={() => toggle(current)}
            />
          </div>
        </div>
      )}
    </>
  );
}
