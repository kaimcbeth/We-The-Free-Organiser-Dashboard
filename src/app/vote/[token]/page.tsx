import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { PhotoVote, type VoteInfo } from "./photo-vote";

// Photo voting for anyone with the link (Kai, 14 Dec 2026: "Have a way for
// people without accounts (anyone with the link) to upvote photos", then
// "Have just the general photo hub be able to do the voting"). The link is the
// community's own (Photo Hub → Voting link); votes show in the Photo Hub.
async function load(token: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("photo_vote_info", {
    p_token: token,
    p_voter: "",
  });
  return data as VoteInfo | null;
}

export async function generateMetadata({
  params,
}: PageProps<"/vote/[token]">): Promise<Metadata> {
  const { token } = await params;
  const info = await load(token);
  const community = info?.community.split(",")[0].trim();
  return {
    title: info
      ? `Vote for our best photos · We The Free ${community}`
      : "Photo vote · We The Free",
    description: info
      ? `Upvote your favourite We The Free ${community} photos.`
      : undefined,
  };
}

export default async function VotePage({ params }: PageProps<"/vote/[token]">) {
  const { token } = await params;
  const info = await load(token);
  if (!info)
    return (
      <AttendeeShell>
        <h1 className="text-3xl font-semibold tracking-tight">
          This voting link isn&apos;t here
        </h1>
        <p className="mt-2 text-stone-600">
          Check the link, or ask an organiser for a new one.
        </p>
      </AttendeeShell>
    );
  const community = info.community.split(",")[0].trim();
  return (
    <AttendeeShell wide community={`We The Free ${community}`}>
      <PhotoVote token={token} initial={info} />
    </AttendeeShell>
  );
}
