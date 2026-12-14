import { requireOrganiser } from "@/lib/organiser";
import { PhotoHubPage } from "@/components/photo-hub-page";

export default async function PhotosPage() {
  const { organiser } = await requireOrganiser();
  const teamId =
    organiser.allCommunities || organiser.exampleMode
      ? null
      : organiser.team_id;
  return (
    <PhotoHubPage
      teamId={teamId}
      back="/resources"
      voteHref="/resources/photo-vote"
    />
  );
}
