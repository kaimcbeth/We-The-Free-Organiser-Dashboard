import { pastPreEvent } from "@/lib/tasks";
import { HubSearch } from "@/components/hub-search";
import Link from "next/link";
import { EasterEggLogo } from "@/components/easter-egg-logo";
import { cookies } from "next/headers";
import {
  LATEST_CHANGE,
  STAGE,
  STAGE_TAG,
  VERSION,
  BUILD,
} from "@/lib/changelog";
import { requireOrganiser, ROLE_LABEL } from "@/lib/organiser";
import { StaffBar } from "@/components/staff-bar";
import { AutoHideTop } from "@/components/auto-hide-top";
import { PdrNudge } from "./pdr/pdr-nudge";
import { loadRegionChoices } from "@/lib/rsl-teams";
import { signPhotos } from "@/lib/photos";
import { Avatar } from "@/components/avatar";
import { NavLinks } from "./nav-links";
import { showDeskTab } from "@/lib/desk";
import { PinsProvider } from "@/components/nav-pins-context";
import { EventsViewSwitch } from "./events-view-switch";
import { InsightsViewSwitch } from "./insights-view-switch";
import { AllCommunitiesNotice } from "./all-communities-notice";
import { OrganiserTour } from "./organiser-tour";
import { loadTaskSetup } from "@/lib/task-setup";
import { NotificationBell } from "@/components/notification-bell";
import { IntroProvider, SectionIntroCard } from "@/components/section-intro";
import { isGlobal } from "@/lib/roles";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { supabase, user, organiser } = await requireOrganiser();
  // Things this person pinned to the top bar (0244).
  const { data: navPins } = await supabase
    .from("nav_pins")
    .select("pins, hidden, tab_order")
    .eq("user_id", user.id)
    .maybeSingle<{ pins: string[]; hidden: string[]; tab_order: string[] }>();

  // The organiser's own member profile (for their photo), if they have one.
  const { data: me } = await supabase
    .from("people")
    .select("id, first_name, last_name, photo_updated_at")
    .eq("user_id", user.id)
    .maybeSingle();
  const photos = me ? await signPhotos(supabase, [me]) : {};
  // God previewing as an RSL picks a region, not a community.
  const previewRegions = organiser.previewRegionId
    ? await loadRegionChoices(supabase)
    : undefined;
  const tourSetup = organiser.showTour
    ? await loadTaskSetup(supabase, organiser.homeTeamId)
    : null;
  // Tasks badge: Regional Support Leads (and "All communities") count only
  // their own tasks; everyone else the community's tasks.
  const regionalStaff =
    isGlobal(organiser.role) || organiser.role === "regional_lead";
  let countQuery = supabase
    .from("tasks")
    // Rows, not a head count, so actions for events that have already
    // started can be left out (pastPreEvent compares two columns).
    .select(
      "id, due_at, event:events(starts_at), kind:task_kinds!inner(audience)",
    )
    .in(
      "team_id",
      organiser.allCommunities
        ? organiser.teams.map((t) => t.id)
        : [organiser.team_id],
    )
    .neq("kind", "pod_boost") // pod members' own actions
    .is("done_at", null)
    .is("dismissed_at", null)
    .or(`show_from.is.null,show_from.lte.${new Date().toISOString()}`);
  if (organiser.allCommunities || organiser.role === "regional_lead")
    countQuery = countQuery.eq("kind.audience", "regional");
  else if (!regionalStaff)
    countQuery = countQuery.eq("kind.audience", "community");
  const { data: countRows } =
    await countQuery.returns<
      { due_at: string; event: { starts_at: string } | null }[]
    >();
  const nowIso = new Date().toISOString();
  const openTasks = (countRows ?? []).filter(
    (r) =>
      !pastPreEvent(
        { eventAt: r.event?.starts_at ?? null, dueAt: r.due_at },
        nowIso,
      ),
  ).length;
  const name = me
    ? [me.first_name, me.last_name].filter(Boolean).join(" ")
    : organiser.name;

  // Section introductions: not during the overall one. God's "View as"
  // remembers the ones already seen (Kai, 19 Nov 2026: they kept coming
  // back), except "New organiser", which starts fresh and saves nothing.
  const introsOn = !organiser.showTour && !organiser.exampleMode;
  const introsFresh = !!organiser.viewValue?.startsWith("new_organiser");
  const { data: introRows } =
    introsOn && !introsFresh
      ? await supabase.from("intro_dismissals").select("key")
      : { data: [] as { key: string }[] };

  const whatsNew =
    (await cookies()).get("whats_new_seen")?.value !== LATEST_CHANGE;
  return (
    <PinsProvider
      initial={navPins?.pins ?? []}
      initialHidden={navPins?.hidden ?? []}
      initialOrder={navPins?.tab_order ?? []}
      rsl={isGlobal(organiser.role) || organiser.role === "regional_lead"}
    >
      <IntroProvider
        seen={(introRows ?? []).map((r) => r.key)}
        enabled={introsOn}
        preview={introsFresh}
      >
        <div className="flex flex-1 flex-col">
          <AutoHideTop>
            <header className="sticky top-0 z-10 bg-navy text-white">
              <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 pt-3">
                <Link
                  href="/"
                  className="flex min-w-0 items-center gap-2.5 leading-tight"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
                  <img
                    src="/brand/wtf-mark.png"
                    alt="We The Free"
                    className="h-9 w-auto shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <EasterEggLogo className="block whitespace-nowrap text-xs font-bold uppercase tracking-wider text-pink" />
                      <span
                        title={`${STAGE} ${VERSION}, build ${BUILD}`}
                        className={`shrink-0 rounded px-1 text-[9px] font-semibold uppercase leading-[14px] tracking-wide ${STAGE_TAG}`}
                      >
                        {STAGE}
                        <span className="hidden sm:inline"> {VERSION}</span>
                      </span>
                    </span>
                    <span className="block truncate text-sm font-medium text-white">
                      {organiser.allCommunities
                        ? "All communities"
                        : (organiser.team?.name ?? "Your community")}
                    </span>
                  </span>
                </Link>
                <div className="flex min-w-0 items-center gap-1">
                  {/* What's new: a small link by the bell (not a tab), with a dot
                when something's changed since they last looked. */}
                  <Link
                    href="/whats-new"
                    aria-label={
                      whatsNew ? "What's new (something new)" : "What's new"
                    }
                    data-tour="whats-new"
                    className="group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 top-full z-50 mt-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-white px-2 py-1 text-xs font-medium text-navy opacity-0 shadow-md ring-1 ring-black/10 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      What&apos;s new{whatsNew ? " (new updates)" : ""}
                    </span>
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" />
                      <path d="M19 15l.8 1.7 1.7.8-1.7.8L19 20l-.8-1.7-1.7-.8 1.7-.8z" />
                    </svg>
                    {whatsNew && (
                      <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-pink ring-2 ring-navy" />
                    )}
                  </Link>
                  <HubSearch
                    teamIds={
                      organiser.allCommunities
                        ? organiser.teams.map((t) => t.id)
                        : [organiser.team_id]
                    }
                    timezone={organiser.team?.timezone ?? "Australia/Sydney"}
                  />
                  <NotificationBell
                    supabase={supabase}
                    userId={user.id}
                    examples={organiser.exampleMode}
                  />
                  <Link
                    href="/me/profile"
                    className="flex min-w-0 items-center gap-2.5 rounded-full p-1 hover:bg-white/10 sm:pl-3"
                    aria-label="Your profile"
                  >
                    {/* Name and role from tablet size up; phones just show the photo. */}
                    <span className="hidden min-w-0 text-right leading-tight sm:block">
                      <span className="block truncate text-sm font-medium text-white">
                        {name}
                      </span>
                      <span className="block truncate text-xs text-cyan">
                        {ROLE_LABEL[organiser.role]}
                      </span>
                    </span>
                    <Avatar
                      name={name}
                      url={me ? photos[me.id] : null}
                      size={36}
                      className="ring-2 ring-white/20"
                    />
                  </Link>
                </div>
              </div>
              <NavLinks
                openTasks={openTasks ?? 0}
                desk={showDeskTab(organiser)}
                isGod={isGlobal(organiser.role)}
              />
            </header>
            <StaffBar
              regions={previewRegions}
              regionId={organiser.previewRegionId}
              teams={organiser.teams.map((t) => ({ id: t.id, name: t.name }))}
              teamId={organiser.team_id}
              isGod={organiser.access === "god"}
              isManager={organiser.access === "community_manager"}
              viewingAs={organiser.viewingAs}
              viewValue={organiser.viewValue}
              allowAll={
                isGlobal(organiser.role) || organiser.role === "regional_lead"
              }
              allCommunities={organiser.allCommunities}
            />
            {organiser.allCommunities && (
              <AllCommunitiesNotice teamName={organiser.team.name} />
            )}
          </AutoHideTop>

          {tourSetup && (
            <OrganiserTour
              key={organiser.tourPreview ? "preview" : "tour"}
              firstName={(me?.first_name ?? organiser.name).split(" ")[0]}
              communityName={(
                organiser.teams.find((t) => t.id === organiser.homeTeamId) ??
                organiser.team
              ).name.replace(/, (Australia|New Zealand)$/, "")}
              setup={tourSetup}
            />
          )}
          {organiser.exampleMode && (
            <p className="bg-cyan/25 px-4 py-2 text-center text-sm text-navy">
              You&apos;re looking at an <b>example community</b> for the
              introduction. Your own appears when the introduction ends.
            </p>
          )}
          <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-5">
            <SectionIntroCard />
            {organiser.access === "regional_lead" && !organiser.viewingAs && (
              <PdrNudge />
            )}
            <EventsViewSwitch />
            <InsightsViewSwitch />
            {children}
          </main>
        </div>
      </IntroProvider>
    </PinsProvider>
  );
}
