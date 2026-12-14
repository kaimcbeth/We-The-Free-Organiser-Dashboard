"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ShareLink } from "@/components/share-link";
import { Sheet } from "@/components/sheet";

// Upvotes in the Photo Hub (Kai, 14 Dec 2026: "You should just be able to
// upvote photos", plus supervotes that "count as 3 votes but you're limited
// to 5 per year of photos"). Saved by 0317 (photo_upvotes); people without
// an account vote through the community's link (/vote/<token>).

export type VoteState = "up" | "super" | null;
export type PhotoVotes = {
  votes: number; // supervotes count 3
  ups: number;
  supers: number;
  mine: VoteState;
};
export const SUPERS_PER_YEAR = 5;
export const SUPER_WORTH = 3;
const NONE: PhotoVotes = { votes: 0, ups: 0, supers: 0, mine: null };

const worth = (s: VoteState) => (s === "super" ? SUPER_WORTH : s ? 1 : 0);

// Takes this person's old vote off a photo's counts and puts the new one on.
export function withVote(v: PhotoVotes, next: VoteState): PhotoVotes {
  const ups = v.ups - (v.mine === "up" ? 1 : 0) + (next === "up" ? 1 : 0);
  const supers =
    v.supers - (v.mine === "super" ? 1 : 0) + (next === "super" ? 1 : 0);
  return {
    votes: v.votes - worth(v.mine) + worth(next),
    ups,
    supers,
    mine: next,
  };
}

export const SUPER_ERROR = (year: number) =>
  `You've used your ${SUPERS_PER_YEAR} supervotes for ${year} photos. Take one off another ${year} photo to use it here.`;

// Votes for a community's Photo Hub (signed in). `ready` is false until the
// database has 0317, so nothing shows before then.
export function usePhotoUpvotes(teamId: string | null) {
  const [ready, setReady] = useState(false);
  const [votes, setVotes] = useState<Map<string, PhotoVotes>>(new Map());
  const [used, setUsed] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!teamId) return;
    let live = true;
    createClient()
      .rpc("team_photo_upvotes", { p_team_id: teamId })
      .then(({ data, error }) => {
        if (!live || error || !data) return;
        const d = data as {
          photos: ({ id: string } & PhotoVotes)[];
          supers_used: Record<string, number>;
        };
        setVotes(new Map(d.photos.map((p) => [p.id, p])));
        setUsed(d.supers_used ?? {});
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, [teamId]);

  const get = useCallback((id: string) => votes.get(id) ?? NONE, [votes]);
  const supersLeft = (year: number) =>
    Math.max(0, SUPERS_PER_YEAR - (used[String(year)] ?? 0));

  async function set(id: string, year: number, next: VoteState) {
    const before = votes.get(id) ?? NONE;
    if (before.mine === next) return;
    const y = String(year);
    const dUsed =
      (next === "super" ? 1 : 0) - (before.mine === "super" ? 1 : 0);
    if (dUsed > 0 && (used[y] ?? 0) >= SUPERS_PER_YEAR) {
      setNote(SUPER_ERROR(year));
      return;
    }
    setNote("");
    const apply = (v: PhotoVotes, d: number) => {
      setVotes((m) => new Map(m).set(id, v));
      setUsed((u) => ({ ...u, [y]: Math.max(0, (u[y] ?? 0) + d) }));
    };
    apply(withVote(before, next), dUsed);
    const { data, error } = await createClient().rpc("set_photo_upvote", {
      p_photo_id: id,
      p_state: next ?? "none",
    });
    const out = data as { ok: boolean; error?: string } | null;
    if (error || !out?.ok) {
      apply(before, -dUsed);
      setNote(
        out?.error === "supers"
          ? SUPER_ERROR(year)
          : "That vote didn't save. Try again.",
      );
    }
  }

  return { ready, get, supersLeft, set, note, clearNote: () => setNote("") };
}

function UpIcon({ double = false }: { double?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {double ? (
        <>
          <path d="M3.5 8.5 8 4l4.5 4.5" />
          <path d="M3.5 13 8 8.5l4.5 4.5" />
        </>
      ) : (
        <path d="M3.5 10.5 8 6l4.5 4.5" />
      )}
    </svg>
  );
}

// The two buttons on a photo: upvote (with the count) and supervote.
export function UpvoteButtons({
  v,
  left,
  onSet,
  showCount = true,
  large = false,
}: {
  v: PhotoVotes;
  left: number; // supervotes left for this photo's year
  onSet: (next: VoteState) => void;
  showCount?: boolean;
  large?: boolean;
}) {
  const up = v.mine === "up";
  const sup = v.mine === "super";
  const pad = large ? "h-9 px-3 text-sm" : "h-7 px-2 text-xs";
  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onSet(up || sup ? null : "up")}
        aria-pressed={up}
        aria-label={up ? "Take your upvote off" : "Upvote"}
        title={up ? "Take your upvote off" : "Upvote"}
        className={`flex items-center gap-0.5 rounded-full font-semibold shadow-sm transition ${pad} ${
          up
            ? "bg-pink text-navy"
            : sup
              ? "bg-yellow text-navy"
              : "bg-white/85 text-navy hover:bg-white"
        }`}
      >
        <UpIcon double={sup} />
        {large && !showCount && <span>{up ? "Upvoted" : "Upvote"}</span>}
        {showCount && v.votes > 0 && <span>{v.votes}</span>}
      </button>
      <button
        type="button"
        onClick={() => onSet(sup ? null : "super")}
        aria-pressed={sup}
        disabled={!sup && left <= 0}
        aria-label={
          sup
            ? "Take your supervote off"
            : `Supervote: counts as ${SUPER_WORTH} (${left} left)`
        }
        title={
          sup
            ? "Take your supervote off"
            : left > 0
              ? `Supervote: counts as ${SUPER_WORTH} votes. ${left} of ${SUPERS_PER_YEAR} left for this year's photos.`
              : `No supervotes left for this year's photos`
        }
        className={`flex items-center gap-0.5 rounded-full font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${pad} ${
          sup
            ? "bg-yellow text-navy ring-2 ring-yellow/60"
            : "bg-white/70 text-navy/80 hover:bg-white"
        }`}
      >
        <UpIcon double />
        {large && <span>{sup ? "Supervoted" : "Supervote"}</span>}
      </button>
    </span>
  );
}

// The community's permanent voting link for people without an account
// (Core Team and up). "Make a new link" stops the old one working.
export function PhotoVoteShare({
  teamId,
  className = "",
}: {
  teamId: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"" | "loading" | "error">("");
  const [sure, setSure] = useState(false);

  async function load(fresh = false) {
    setState("loading");
    const { data, error } = await createClient().rpc("photo_vote_link", {
      p_team_id: teamId,
      p_new: fresh,
    });
    if (error || typeof data !== "string") return setState("error");
    setToken(data);
    setState("");
    setSure(false);
  }

  const url =
    token && typeof window !== "undefined"
      ? `${window.location.origin}/vote/${token}`
      : "";
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (!token) load();
        }}
        className={`text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline ${className}`}
      >
        Voting link
      </button>
      {open && (
        <Sheet title="Voting link" onClose={() => setOpen(false)}>
          <p className="text-sm text-stone-600">
            Anyone with this link can upvote and supervote the community&apos;s
            photos, no account needed. Photos marked &ldquo;not for promo&rdquo;
            aren&apos;t shown. Votes land in the Photo Hub: pick Most upvoted to
            see the top ones.
          </p>
          {state === "loading" && (
            <p className="mt-4 text-sm text-stone-500">Getting the link…</p>
          )}
          {state === "error" && (
            <p className="mt-4 text-sm text-red-700">
              Couldn&apos;t get the link. Try again in a minute.
            </p>
          )}
          {url && state === "" && (
            <div className="mt-4">
              <ShareLink
                url={url}
                title="Vote for our best photos"
                text="Help pick our best We The Free photos: upvote the ones you love!"
                qrLabel="Scan to vote"
                linkFirst
              />
              <p className="mt-4 text-xs text-stone-500">
                {sure ? (
                  <>
                    The old link will stop working.{" "}
                    <button
                      type="button"
                      onClick={() => load(true)}
                      className="font-semibold text-red-700 underline"
                    >
                      Make a new link
                    </button>{" "}
                    <button
                      type="button"
                      onClick={() => setSure(false)}
                      className="underline"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSure(true)}
                    className="underline hover:text-stone-800"
                  >
                    Make a new link (stops this one)
                  </button>
                )}
              </p>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
