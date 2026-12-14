"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ShareLink } from "@/components/share-link";
import { Sheet } from "@/components/sheet";

export type VoteRow = {
  id: string;
  token: string;
  title: string;
  year: number;
  closes_at: string | null;
  stopped_at: string | null;
  created_at: string;
  open: boolean;
  votes: number;
  voters: number;
};

type Result = {
  id: string;
  path: string;
  thumb_path: string | null;
  caption: string | null;
  event: string | null;
  date: string;
  out: boolean;
  votes: number;
  url?: string;
  full?: string;
};

// datetime-local value in the browser's own time zone.
function localInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function when(iso: string) {
  return new Date(iso).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function StartVote({
  teamId,
  thisYear,
  hasOpen,
}: {
  teamId: string;
  thisYear: number;
  hasOpen: Set<number>;
}) {
  const router = useRouter();
  const [year, setYear] = useState(thisYear);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const years = [thisYear, thisYear - 1].filter((y) => !hasOpen.has(y));
  if (years.length === 0) return null;
  const picked = years.includes(year) ? year : years[0];

  async function start() {
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc("create_photo_vote", {
      p_team_id: teamId,
      p_year: picked,
      p_title: title.trim() || `Best photos of ${picked}`,
    });
    setBusy(false);
    if (error || !data) {
      setError(
        error?.message.includes("Could not find")
          ? "Voting isn't switched on yet (the database change still needs adding)."
          : "Couldn't start the vote. Only organisers can.",
      );
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
      <p className="font-semibold text-navy">Start a vote</p>
      <p className="mt-1 text-sm text-stone-600">
        Every Photo Hub photo from that year goes in, except ones marked not for
        promo. You can leave any out afterwards.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {years.map((y) => (
          <button
            key={y}
            type="button"
            onClick={() => setYear(y)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
              picked === y
                ? "bg-navy text-white ring-navy"
                : "bg-white text-navy ring-stone-300"
            }`}
          >
            {y}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-medium text-stone-700">
        Name
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`Best photos of ${picked}`}
          maxLength={80}
          className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
        />
      </label>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="mt-3 rounded-xl bg-pink px-4 py-2.5 text-sm font-semibold text-navy hover:bg-pink-strong disabled:opacity-50"
      >
        {busy ? "Starting…" : "Start the vote"}
      </button>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function VoteSettings({ vote }: { vote: VoteRow }) {
  const router = useRouter();
  const [closes, setCloses] = useState(localInput(vote.closes_at));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(stopped: boolean, closesAt: string) {
    setBusy(true);
    await createClient().rpc("update_photo_vote", {
      p_vote_id: vote.id,
      p_title: vote.title,
      p_closes_at: closesAt ? new Date(closesAt).toISOString() : null,
      p_stopped: stopped,
    });
    setBusy(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-3 text-sm">
      <label className="block font-medium text-stone-700">
        Voting closes (optional)
        <span className="mt-1 flex flex-wrap gap-2">
          <input
            type="datetime-local"
            value={closes}
            onChange={(e) => setCloses(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => save(false, closes)}
            className="rounded-xl bg-white px-3 py-2 font-semibold text-navy ring-1 ring-stone-300 hover:bg-stone-50"
          >
            {saved ? "Saved" : "Save"}
          </button>
        </span>
      </label>
      {vote.open ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (
              confirm("Stop voting now? The link will say voting has closed.")
            )
              save(true, closes);
          }}
          className="font-semibold text-stone-500 hover:text-red-700 hover:underline"
        >
          Stop voting now
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCloses("");
            save(false, "");
          }}
          className="font-semibold text-navy hover:underline"
        >
          Reopen voting
        </button>
      )}
    </div>
  );
}

function Results({ vote }: { vote: VoteRow }) {
  const [rows, setRows] = useState<Result[] | null>(null);
  const [big, setBig] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase.rpc("photo_vote_results", {
      p_vote_id: vote.id,
    });
    const list = (data as Result[] | null) ?? [];
    const paths = list.flatMap((r) => [r.thumb_path ?? r.path, r.path]);
    const { data: signed } = paths.length
      ? await supabase.storage
          .from("event-photos")
          .createSignedUrls([...new Set(paths)], 3600)
      : { data: [] };
    const url = new Map(
      (signed ?? []).map((s) => [s.path ?? "", s.signedUrl ?? ""]),
    );
    setRows(
      list.map((r) => ({
        ...r,
        url: url.get(r.thumb_path ?? r.path),
        full: url.get(r.path),
      })),
    );
    setLoading(false);
  }, [vote.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once per vote
    load();
  }, [load]);

  async function setOut(r: Result, out: boolean) {
    setRows((rs) => rs && rs.map((x) => (x.id === r.id ? { ...x, out } : x)));
    await createClient().rpc("set_photo_vote_excluded", {
      p_vote_id: vote.id,
      p_photo_id: r.id,
      p_out: out,
    });
  }

  if (!rows)
    return <p className="mt-6 text-sm text-stone-500">Loading the photos…</p>;

  const inVote = rows
    .filter((r) => !r.out)
    .sort((a, b) => b.votes - a.votes || a.date.localeCompare(b.date));
  const left = rows.filter((r) => r.out);
  // Ties share a place: 1, 2, 2, 4…
  const rank = inVote.map((r, i) =>
    inVote.findIndex((x) => x.votes === r.votes) === i
      ? i + 1
      : inVote.findIndex((x) => x.votes === r.votes) + 1,
  );

  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-navy">Most upvoted</h2>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <p className="text-sm text-stone-500">
        {inVote.length} photos in the vote. Only organisers see the numbers.
      </p>
      {inVote.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500">
          No Photo Hub photos from {vote.year} yet.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {inVote.map((r, i) => (
            <div
              key={r.id}
              className="overflow-hidden rounded-xl bg-white ring-1 ring-stone-200"
            >
              <button
                type="button"
                onClick={() => setBig(r)}
                className="relative block aspect-square w-full cursor-zoom-in bg-stone-200"
              >
                {r.url && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Supabase link
                  <img
                    src={r.url}
                    alt={r.caption ?? r.event ?? "Photo"}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
                {r.votes > 0 && (
                  <span
                    className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-sm font-bold shadow ${
                      rank[i] === 1
                        ? "bg-yellow text-navy"
                        : rank[i] <= 3
                          ? "bg-pink text-navy"
                          : "bg-navy text-white"
                    }`}
                  >
                    #{rank[i]}
                  </span>
                )}
              </button>
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-semibold text-navy">
                  {r.votes} upvote{r.votes === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  onClick={() => setOut(r, true)}
                  className="text-xs text-stone-400 hover:text-stone-700 hover:underline"
                >
                  Leave out
                </button>
              </div>
              <p className="truncate px-3 pb-2 text-xs text-stone-500">
                {r.event ?? "Photo Hub"} · {when(r.date)}
              </p>
            </div>
          ))}
        </div>
      )}

      {left.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-stone-600">
            Left out of the vote ({left.length})
          </summary>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
            {left.map((r) => (
              <div key={r.id} className="text-center">
                {r.url && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Supabase link
                  <img
                    src={r.url}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full rounded-lg object-cover opacity-60"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setOut(r, false)}
                  className="mt-1 text-xs font-medium text-navy hover:underline"
                >
                  Put back
                </button>
              </div>
            ))}
          </div>
        </details>
      )}

      {big && (
        <Sheet
          title={`${big.votes} upvote${big.votes === 1 ? "" : "s"}`}
          onClose={() => setBig(null)}
          wide
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase link */}
          <img
            src={big.full ?? big.url}
            alt={big.caption ?? big.event ?? "Photo"}
            className="max-h-[70vh] w-full rounded-xl object-contain"
          />
          <p className="mt-2 text-sm text-stone-600">
            {big.event ?? "Photo Hub"} · {when(big.date)}
            {big.caption ? ` · ${big.caption}` : ""}
          </p>
        </Sheet>
      )}
    </div>
  );
}

export function PhotoVoteAdmin({
  teamId,
  community,
  votes,
  thisYear,
}: {
  teamId: string;
  community: string;
  votes: VoteRow[];
  thisYear: number;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's own address
    setOrigin(window.location.origin);
  }, []);
  const vote = votes.find((v) => v.id === pickedId) ?? votes[0] ?? null;
  const hasOpen = new Set(votes.filter((v) => v.open).map((v) => v.year));
  const url = vote ? `${origin}/vote/${vote.token}` : "";

  return (
    <>
      <StartVote teamId={teamId} thisYear={thisYear} hasOpen={hasOpen} />

      {votes.length > 1 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {votes.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setPickedId(v.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
                v.id === vote?.id
                  ? "bg-navy text-white ring-navy"
                  : "bg-white text-navy ring-stone-300"
              }`}
            >
              {v.title}
              {v.open ? "" : " (closed)"}
            </button>
          ))}
        </div>
      )}

      {vote && (
        <div key={vote.id}>
          <div className="mt-5 grid gap-5 rounded-2xl bg-white p-4 ring-1 ring-stone-200 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-pink-ink">
                {vote.open ? "Voting is open" : "Voting has closed"}
              </p>
              <p className="mt-1 text-xl font-semibold text-navy">
                {vote.title}
              </p>
              <p className="mt-1 text-sm text-stone-600">
                {vote.votes} upvote{vote.votes === 1 ? "" : "s"} from{" "}
                {vote.voters} {vote.voters === 1 ? "person" : "people"}
              </p>
              <p className="mt-2 text-sm text-stone-500">
                Anyone with the link can vote, once per photo on each phone or
                computer.
              </p>
              <VoteSettings vote={vote} />
            </div>
            {vote.open && origin && (
              <ShareLink
                url={url}
                title={vote.title}
                text={`Help pick We The Free ${community}'s best photos of ${vote.year}: upvote your favourites!`}
                qrLabel="Scan to vote"
                linkFirst
              />
            )}
          </div>
          <Results vote={vote} />
        </div>
      )}
    </>
  );
}
