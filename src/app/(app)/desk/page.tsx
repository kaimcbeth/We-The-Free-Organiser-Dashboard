import Link from "next/link";
import { requireOrganiser } from "@/lib/organiser";
import { canUseDesk } from "@/lib/desk";
import { loadRslTeams } from "@/lib/rsl-teams";
import { loadMyTasks, loadRegionTasks, loadTeamTasks } from "@/lib/tasks";
import type { TaskRow } from "@/components/task-card";
import { Desk, type DeskAction } from "./desk";
import { loadDesk } from "./load";

// My Desk (Kai, 27 Nov 2026; plan in Project doc claude/my_desk_plan.md;
// 0273): Kai's own page, his landing page in the Hub. Since 7 Dec 2026
// (0280) every RSL and Community Manager has their own, as a Hub tab. Pressing strip, then
// Today's calendar · Actions due · Inbox · Chats.
export default async function DeskPage() {
  const { supabase, user, organiser } = await requireOrganiser();
  if (!canUseDesk(organiser))
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">My Desk</h1>
        <p className="text-sm text-stone-600">
          My Desk is for Regional Support Leads and Community Managers.{" "}
          <Link href="/" className="underline">
            Back to Events
          </Link>
        </p>
      </div>
    );

  // eslint-disable-next-line react-hooks/purity -- server render time
  const now = Date.now();
  const weekAhead = new Date(now + 7 * 864e5).toISOString();
  const home =
    organiser.teams.find((t) => t.id === organiser.homeTeamId) ??
    organiser.team;
  const tz = home.timezone || "Australia/Sydney";

  const [desk, { data: me }] = await Promise.all([
    loadDesk(supabase, now),
    supabase.from("people").select("id").eq("user_id", user.id).maybeSingle(),
  ]);
  // Actions: overdue first, then due in the next 7 days, across Sydney, RSL
  // and anything assigned to Kai.
  const rslTeams = organiser.leadRegionIds.length
    ? await loadRslTeams(supabase, organiser.leadRegionIds)
    : [];
  const [local, rsl, region, mine] = await Promise.all([
    loadTeamTasks(supabase, organiser.homeTeamId),
    rslTeams.length
      ? loadTeamTasks(
          supabase,
          rslTeams.map((t) => t.id),
          { regional: true },
        )
      : Promise.resolve(null),
    loadRegionTasks(supabase, organiser.leadRegionIds),
    me ? loadMyTasks(supabase, me.id) : Promise.resolve([] as TaskRow[]),
  ]);
  const teamName = Object.fromEntries(
    [...rslTeams, ...organiser.teams].map((t) => [
      t.id,
      t.name.replace(/, .*$/, ""),
    ]),
  );
  const seen = new Set<string>();
  const actions: DeskAction[] = [
    ...(local?.open ?? []).filter((t) => !t.regional),
    ...(rsl?.open ?? []).filter((t) => t.regional),
    ...region.open,
    ...mine,
  ]
    .filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return t.dueAt <= weekAhead;
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((t) => ({
      id: t.id,
      title: t.title,
      dueAt: t.dueAt,
      where: t.regionId
        ? "RSL"
        : t.regional
          ? `RSL · ${teamName[t.teamId] ?? ""}`
          : (teamName[t.teamId] ?? ""),
      minutes: t.estimateLabel,
      // Regional milestones each say which milestone (Kai, 8 Dec 2026: they
      // all looked the same).
      detail:
        t.kind === "rsl_social_milestone"
          ? (t.description ?? "").split(/(?<=\.)\s/)[0]
          : undefined,
    }));

  return (
    <Desk
      {...desk}
      now={now}
      addRegionId={organiser.leadRegionIds[0] ?? null}
      // RSL panel (0313): the people a Community Manager line-manages.
      rslPanel={["god", "community_manager"].includes(organiser.access)}
      chatTeams={(rslTeams.length ? rslTeams : organiser.teams).map((t) => ({
        id: t.id,
        name: t.name,
      }))}
      tz={tz}
      actions={actions}
    />
  );
}
