import { requireCore } from "@/lib/organiser";
import { PhotoHubPage } from "@/components/photo-hub-page";

export default async function CorePhotosPage() {
  const { organiser } = await requireCore();
  const teamId =
    organiser.allCommunities || organiser.exampleMode
      ? null
      : organiser.team_id;
  return <PhotoHubPage teamId={teamId} back="/attendance/resources" />;
}
