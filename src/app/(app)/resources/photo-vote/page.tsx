import Link from "next/link";
import { requireOrganiser } from "@/lib/organiser";
import { PhotoVoteAdmin, type VoteRow } from "./photo-vote-admin";

// Best photos of the year (Kai, 14 Dec 2026): start a public vote on the
// year's Photo Hub photos, share the link, and see the most upvoted first.
export default async function PhotoVotePage() {
  const { supabase, organiser } = await requireOrganiser();
  const single = !organiser.allCommunities && !organiser.exampleMode;
  const { data } = single
    ? await supabase.rpc("team_photo_votes", { p_team_id: organiser.team_id })
    : { data: [] };
  const community = organiser.team.name.split(",")[0].trim();
  // eslint-disable-next-line react-hooks/purity -- server component, once per request
  const year = new Date(Date.now()).getFullYear();

  return (
    <>
      <Link
        href="/resources/photos"
        className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
      >
        ← Photo Hub
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Best photos vote
      </h1>
      <p className="mt-1 text-stone-600">
        Share a link where anyone can upvote their favourite Photo Hub photos
        from the year, no account needed. You see the most upvoted first.
      </p>
      {single ? (
        <PhotoVoteAdmin
          teamId={organiser.team_id}
          community={community}
          votes={(data as VoteRow[] | null) ?? []}
          thisYear={year}
        />
      ) : (
        <p className="mt-6 rounded-2xl bg-white p-4 text-sm text-stone-600 ring-1 ring-stone-200">
          Pick one community at the top to run a vote for it.
        </p>
      )}
    </>
  );
}
