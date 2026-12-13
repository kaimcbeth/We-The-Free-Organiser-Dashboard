import { requireOrganiser } from "@/lib/organiser";
import { createClient } from "@/lib/supabase/server";
import { ResourcesList } from "@/components/resources-list";
import { isGlobal } from "@/lib/roles";
import Link from "next/link";
import { VCardWallet } from "@/components/vcard-wallet";

export default async function ResourcesPage() {
  const { supabase, organiser } = await requireOrganiser();
  // RSL PDRs card: whoever has the "runs PDRs" switch (0256), not in previews.
  const { data: reviewers } = isGlobal(organiser.role)
    ? await supabase.rpc("pdr_reviewers")
    : { data: null };
  const teamId =
    organiser.allCommunities || organiser.exampleMode
      ? null
      : organiser.team_id;
  const { data: team } = teamId
    ? await (await createClient())
        .from("teams")
        .select("slug, name, whatsapp_url")
        .eq("id", teamId)
        .maybeSingle<{
          slug: string;
          name: string;
          whatsapp_url: string | null;
        }>()
    : { data: null };
  return (
    <>
      <ResourcesList
        teamId={teamId}
        teamSlug={team?.slug ?? null}
        isGod={isGlobal(organiser.role)}
        rsl={isGlobal(organiser.role) || organiser.role === "regional_lead"}
        pdrs={!!reviewers}
        manager={isGlobal(organiser.role)}
        god={organiser.access === "god"}
        whatsappUrl={team?.whatsapp_url ?? null}
        community={team?.name.split(",")[0].trim() ?? null}
      />
      <VCardWallet className="mt-6" />
      {isGlobal(organiser.role) && (
        <p className="mt-6 text-sm text-stone-500">
          <Link href="/resources/links" className="hover:underline">
            Links Lana knows
          </Link>{" "}
          · the resource links Lana and your suggested replies give out
        </p>
      )}
    </>
  );
}
