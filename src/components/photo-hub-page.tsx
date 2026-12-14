import Link from "next/link";
import { CommunityPhotos } from "@/components/community-photos";
import { PhotoVoteShare } from "@/components/photo-upvote";

// The Photo Hub on its own page, opened from its Resources card (Kai, 14 Dec
// 2026: "Make the photo hub its own standalone card in the resource hub
// instead of down below").
export function PhotoHubPage({
  teamId,
  back,
}: {
  teamId: string | null;
  back: string;
}) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <Link
          href={back}
          className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
        >
          ← Resources &amp; Training
        </Link>
        {teamId && <PhotoVoteShare teamId={teamId} />}
      </div>
      {teamId ? (
        <CommunityPhotos teamId={teamId} standalone />
      ) : (
        <>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Photo Hub
          </h1>
          <p className="mt-1 text-stone-600">
            Pick one community at the top to see its photos.
          </p>
        </>
      )}
    </>
  );
}
