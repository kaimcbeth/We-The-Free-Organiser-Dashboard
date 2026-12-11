import { pastPreEvent } from "@/lib/tasks";
import { Countdown } from "@/components/countdown";
import { EventsShare } from "@/components/events-share";
import { RemindersLink } from "@/components/reminders-link";
import { LivePlayers } from "@/components/live-players";
import Link from "next/link";
import { CalendarFeed } from "@/components/add-to-calendar";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoadError } from "@/components/load-error";
import { ImportStatus } from "./import-status";
import { TeamLinkButton } from "./team-link";
import { describeImport } from "@/lib/import-status";
import { requireOrganiser } from "@/lib/organiser";
import { RegionEvents } from "./region-events";
import { PastPicker } from "./past-picker";
import { NearbyToggle } from "./nearby-toggle";
import { NEARBY_COOKIE, NEARBY_KM } from "@/lib/nearby";
import { EventRecap } from "@/components/event-recap";
import { NewcomerReport } from "@/components/newcomer-report";
import { SetupChecklist, type SetupStatus } from "./setup-checklist";
import { SuggestedEvents } from "./suggested-events";
import type { Suggestion } from "@/lib/special-events";
import {
  currentTz,
  dayBoundsUtc,
  daysUntilLabel,
  formatEventDate,
  formatTimeRange,
  nowIso,
  todayInTz,
} from "@/lib/time";
import { isGlobal } from "@/lib/roles";
import { loadGstMeetings, seesGst, type GstMeeting } from "@/lib/gst-meetings";
import { GstStrip } from "@/components/gst-strip";
import { EventsSearch } from "./events-search";
import { GstRow } from "@/components/gst-row";

type EventRow = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  address: string | null;
  event_type: { name: string } | null;
  source_url: string | null;
  source?: string;
  notes?: string | null;
  attendance: { count: number }[];
};

// Another community's event near this one (the "Nearby communities"
// option): a listing only, linking to activism.wtf.
type NearbyRow = {
  id: string;
  team_name: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  address: string | null;
  source_url: string | null;
  km: number;
};

// An Organiser Hangout (activism.wtf/hangouts): listed so organisers know
// it's on, but no attendance or actions.
type HangoutRow = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  audience: string | null;
  url: string;
};

// Quick link to an event's open actions.
function ActionsLink({
  eventId,
  count,
  className,
}: {
  eventId: string;
  count: number;
  className: string;
}) {
  if (!count) return null;
  return (
    <Link
      href={`/tasks?event=${eventId}`}
      title="See this event's actions"
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold hover:underline ${className}`}
    >
      <svg
        viewBox="0 0 16 16"
        className="h-3 w-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <path
          d="M2 4l1.5 1.5L6 3M2 10l1.5 1.5L6 9M9 4.5h5M9 10.5h5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {count}
      <span className="hidden sm:inline"> action{count === 1 ? "" : "s"}</span>
    </Link>
  );
}

// A small, quiet link to the event's page on the We The Free website.
function WebsiteLink({ url, className }: { url: string; className: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="Open on the We The Free website"
      aria-label="Open on the We The Free website"
      data-tour="website-link"
      className={`rounded-md px-1.5 py-0.5 text-xs hover:underline ${className}`}
    >
      <span className="hidden sm:inline">activism.wtf </span>↗
    </a>
  );
}

export default async function EventsPage({ searchParams }: PageProps<"/">) {
  const { setup: justToured, past: pastParam } = await searchParams;
  const allPast = pastParam === "all";
  const { supabase, organiser } = await requireOrganiser();
  const jar = await cookies();
  // Saved on the community since 7 Dec 2026 (so the public events link
  // shows the same); the old per-device cookie is the fallback.
  const { data: nearbyTeam } = organiser.allCommunities
    ? { data: null }
    : await supabase
        .from("teams")
        .select("nearby_km")
        .eq("id", organiser.team_id)
        .maybeSingle<{ nearby_km: number | null }>();
  const nearbyRaw = Number(
    nearbyTeam?.nearby_km ?? jar.get(NEARBY_COOKIE)?.value ?? 0,
  );
  const nearbyKm = (NEARBY_KM as readonly number[]).includes(nearbyRaw)
    ? nearbyRaw
    : 0;
  // Last time they chose the calendar view.
  if (jar.get("events_view")?.value === "calendar") redirect("/calendar");
  if (organiser.allCommunities)
    return (
      <RegionEvents
        supabase={supabase}
        teams={organiser.teams}
        role={organiser.role}
      />
    );
  const { start: todayStart, end: todayEnd } = dayBoundsUtc(todayInTz());

  const select =
    "id, title, starts_at, ends_at, venue, address, source_url, event_type:event_types(name), attendance(count)";

  const [today, upcoming, past, lastRun, lastOk, teamLink, openActions] =
    await Promise.all([
      supabase
        .from("events")
        .select(select)
        .eq("team_id", organiser.team_id)
        .gte("starts_at", todayStart)
        .lt("starts_at", todayEnd)
        .order("starts_at")
        .returns<EventRow[]>(),
      supabase
        .from("events")
        .select(select)
        .eq("team_id", organiser.team_id)
        .gte("starts_at", todayEnd)
        .order("starts_at")
        .limit(10)
        .returns<EventRow[]>(),
      supabase
        .from("events")
        .select(`${select}, source, notes`)
        .eq("team_id", organiser.team_id)
        .lt("starts_at", todayStart)
        .order("starts_at", { ascending: false })
        .limit(allPast ? 1000 : 20)
        .returns<EventRow[]>(),
      supabase
        .from("import_runs")
        .select("ran_at, ok, added, updated, message")
        .eq("team_id", organiser.team_id)
        .order("ran_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("import_runs")
        .select("ran_at, ok, added, updated, message")
        .eq("team_id", organiser.team_id)
        .eq("ok", true)
        .order("ran_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("checkin_links")
        .select("token, expires_at")
        .eq("team_id", organiser.team_id)
        .is("revoked_at", null)
        .gt("expires_at", nowIso())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      // Open actions per event, for the "N actions" links.
      supabase
        .from("tasks")
        .select("event_id, show_from, due_at, event:events(starts_at)")
        .eq("team_id", organiser.team_id)
        .is("done_at", null)
        .is("dismissed_at", null)
        .not("event_id", "is", null),
    ]);
  const actionsFor = new Map<string, number>();
  for (const t of openActions.data ?? [])
    if (
      (!t.show_from || t.show_from <= nowIso()) &&
      !pastPreEvent(
        {
          eventAt:
            (t.event as unknown as { starts_at: string } | null)?.starts_at ??
            null,
          dueAt: t.due_at,
        },
        nowIso(),
      )
    )
      actionsFor.set(t.event_id!, (actionsFor.get(t.event_id!) ?? 0) + 1);

  if (today.error || upcoming.error || past.error)
    return <LoadError what="events" />;
  const todays = today.data ?? [];
  const next = upcoming.data?.[0] ?? null;

  const { data: cal } = await supabase
    .from("teams")
    .select("calendar_token")
    .eq("id", organiser.team_id)
    .maybeSingle();
  const calendarToken = (cal?.calendar_token as string | undefined) ?? null;
  const { data: setupData } = organiser.exampleMode
    ? { data: null }
    : await supabase.rpc("team_setup_status", { p_team_id: organiser.team_id });
  const setup = setupData as SetupStatus | null;
  const [{ data: suggestData }, { data: suggestOn }, { data: hangoutData }] =
    await Promise.all([
      supabase.rpc("suggested_events", { p_team_id: organiser.team_id }),
      supabase
        .from("teams")
        .select("suggest_events")
        .eq("id", organiser.team_id)
        .maybeSingle(),
      organiser.exampleMode
        ? Promise.resolve({ data: [] })
        : supabase.rpc("team_hangouts", {
            p_team_id: organiser.team_id,
            p_from: todayStart,
            p_to: new Date(Date.parse(todayStart) + 183 * 864e5).toISOString(),
          }),
    ]);
  // Hangouts within the stretch the Upcoming list covers (it shows 10 events).
  const shownUpcoming = upcoming.data ?? [];
  const lastShown =
    shownUpcoming.length >= 10
      ? shownUpcoming[shownUpcoming.length - 1].starts_at
      : null;
  const hangouts = ((hangoutData ?? []) as HangoutRow[]).filter(
    (h) => !lastShown || h.starts_at <= lastShown,
  );
  const suggestions = (suggestData ?? []) as Suggestion[];

  // GST meetings (RSLs, CMs, God) over the same stretch as Upcoming.
  // The next one also shows in the GST strip at the top, even when it's
  // further out than the Upcoming list goes.
  const gstAll = await loadGstMeetings(
    supabase,
    organiser.role,
    new Date(Date.parse(nowIso()) - 2 * 36e5).toISOString(),
    new Date(Date.parse(todayStart) + 183 * 864e5).toISOString(),
  );
  const gst = gstAll.filter((g) => !lastShown || g.starts_at <= lastShown);
  const editGst = isGlobal(organiser.role);

  // Nearby communities' events over the same stretch as Upcoming.
  const { data: nearbyData } =
    nearbyKm && !organiser.exampleMode
      ? await supabase.rpc("nearby_events", {
          p_team_id: organiser.team_id,
          p_km: nearbyKm,
          p_from: todayEnd,
          p_to:
            lastShown ??
            new Date(Date.parse(todayEnd) + 92 * 864e5).toISOString(),
        })
      : { data: [] };
  const nearby = (nearbyData ?? []) as NearbyRow[];

  // Event recaps: events that ended in the last week, until each organiser
  // closes theirs (Kai, 4 Nov 2026). At most 3, newest first.
  const recapNow = Date.parse(nowIso());
  const [{ data: recentData }, { data: closedData }] = organiser.exampleMode
    ? [{ data: [] }, { data: [] }]
    : await Promise.all([
        supabase
          .from("events")
          .select("id, title, starts_at, ends_at, time_unknown")
          .eq("team_id", organiser.team_id)
          .gte("starts_at", new Date(recapNow - 8 * 864e5).toISOString())
          .lt("starts_at", nowIso())
          .order("starts_at", { ascending: false }),
        supabase.from("event_recap_dismissals").select("event_id"),
      ]);
  // Last week's newcomers (Monday–Sunday, team timezone), shown all this
  // week until closed.
  const localToday = todayInTz(organiser.team.timezone);
  const dow = (new Date(`${localToday}T12:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
  const lastWeek = new Date(
    Date.parse(`${localToday}T12:00:00Z`) - (dow + 7) * 864e5,
  )
    .toISOString()
    .slice(0, 10);
  const { data: weekClosed } = organiser.exampleMode
    ? { data: [{}] }
    : await supabase
        .from("newcomer_report_dismissals")
        .select("week_start")
        .eq("team_id", organiser.team_id)
        .eq("week_start", lastWeek);
  const showWeek = (weekClosed ?? []).length === 0;
  const closed = new Set(
    ((closedData ?? []) as { event_id: string }[]).map((d) => d.event_id),
  );
  const recaps = (
    (recentData ?? []) as {
      id: string;
      title: string;
      starts_at: string;
      ends_at: string | null;
      time_unknown: boolean;
    }[]
  )
    .filter((e) => {
      const end = e.ends_at
        ? Date.parse(e.ends_at)
        : Date.parse(e.starts_at) + 3 * 36e5;
      return (
        !e.time_unknown &&
        !closed.has(e.id) &&
        end <= recapNow &&
        end >= recapNow - 7 * 864e5
      );
    })
    .slice(0, 3);
  const canManageSpecial =
    isGlobal(organiser.role) || organiser.role === "regional_lead";

  return (
    <div className="space-y-8">
      {!organiser.exampleMode && !organiser.allCommunities && (
        <div className="empty:hidden">
          <LivePlayers
            teamId={organiser.team_id}
            withToday={organiser.team.timezone}
            hideWhenEmpty
          />
        </div>
      )}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
          {calendarToken && <CalendarFeed token={calendarToken} />}
          {
            <RemindersLink
              organiser
              className="text-xs font-medium text-stone-500 hover:text-stone-800 hover:underline"
            />
          }
          {!organiser.exampleMode && !organiser.allCommunities && (
            <EventsShare
              slug={organiser.team.slug}
              community={organiser.team.name.replace(
                /, (Australia|New Zealand)$/,
                "",
              )}
              label="Share"
              className="text-xs font-medium text-stone-500 hover:text-stone-800 hover:underline"
            />
          )}
        </div>
        <div className="flex gap-2">
          <TeamLinkButton
            initial={teamLink.data ?? null}
            tz={organiser.team.timezone}
          />
          <Link
            href="/events/new"
            className="rounded-xl bg-pink px-4 py-2.5 text-sm font-semibold text-navy hover:bg-pink-strong"
          >
            Add event
          </Link>
        </div>
      </div>
      {!organiser.exampleMode && !organiser.allCommunities && (
        // Near the top (Kai, 13 Nov 2026): was beside the Upcoming heading.
        <div className="-mt-3">
          <NearbyToggle km={nearbyKm} teamId={organiser.team_id} />
        </div>
      )}
      <EventsSearch
        teamIds={[organiser.team_id]}
        tz={organiser.team.timezone}
      />
      {seesGst(organiser.role) && (
        <GstStrip next={gstAll[0] ?? null} canEdit={editGst} />
      )}

      {setup &&
        !setup.dismissed &&
        (organiser.role === "organiser" ||
          organiser.role === "regional_lead" ||
          isGlobal(organiser.role)) && (
          <div>
            <SetupChecklist
              teamId={organiser.team_id}
              community={organiser.team.name.replace(
                /, (Australia|New Zealand)$/,
                "",
              )}
              status={setup}
              autoOpen={justToured === "1"}
            />
          </div>
        )}

      {showWeek && (
        <div className="empty:hidden">
          <NewcomerReport
            teamId={organiser.team_id}
            weekStart={lastWeek}
            tz={organiser.team.timezone}
          />
        </div>
      )}

      {recaps.length > 0 && (
        <div className="space-y-3">
          {recaps.map((e) => (
            <EventRecap
              key={e.id}
              eventId={e.id}
              title={e.title}
              when={formatEventDate(e.starts_at)}
              dismissible
            />
          ))}
        </div>
      )}

      <ImportStatus
        teamId={organiser.team_id}
        {...describeImport(lastRun.data ?? null, lastOk.data ?? null)}
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
          Today
        </h2>
        {todays.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
            No events today.
          </p>
        ) : (
          <div data-tour="today-event" className="space-y-3">
            {todays.map((e) => (
              <div key={e.id} className="relative">
                <span className="absolute right-3 top-3 z-10 flex items-center gap-1">
                  <ActionsLink
                    eventId={e.id}
                    count={actionsFor.get(e.id) ?? 0}
                    className="bg-white/10 text-white hover:bg-white/20"
                  />
                  {e.source_url && (
                    <WebsiteLink
                      url={e.source_url}
                      className="text-white/45 hover:text-white"
                    />
                  )}
                </span>
                <Link
                  href={`/events/${e.id}`}
                  data-follow
                  className="block rounded-2xl bg-navy p-5 text-white shadow-sm hover:bg-navy-2"
                >
                  <p className="text-sm text-cyan">
                    {formatTimeRange(e.starts_at, e.ends_at)}
                    {e.venue || e.address ? ` · ${e.venue ?? e.address}` : ""}
                  </p>
                  <p className="mt-1 text-lg font-semibold leading-snug">
                    {e.title}
                  </p>
                  <Countdown
                    start={e.starts_at}
                    end={e.ends_at}
                    tz={organiser.team.timezone}
                    dark
                    className="mt-2"
                  />
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-sm text-white/80">
                      {e.attendance[0]?.count ?? 0} here
                    </span>
                    <span className="rounded-lg bg-pink px-3 py-1.5 text-sm font-semibold text-navy">
                      Take attendance →
                    </span>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {next && <NextUp event={next} actions={actionsFor.get(next.id) ?? 0} />}

      <SuggestedEvents
        teamId={organiser.team_id}
        suggestions={suggestions}
        on={suggestOn?.suggest_events ?? true}
        canManage={canManageSpecial}
      />

      <EventList
        title="Upcoming"
        events={upcoming.data ?? []}
        hangouts={hangouts}
        gst={gst}
        editGst={editGst}
        planHangouts={
          isGlobal(organiser.role) || organiser.role === "regional_lead"
        }
        nearby={nearby}
        empty="Nothing scheduled yet."
        nextId={next?.id}
        actions={actionsFor}
      />
      {allPast ? (
        <PastPicker
          rows={(past.data ?? []).map((e) => ({
            id: e.id,
            title: e.title,
            date: formatPastDate(e.starts_at),
            sub: [e.event_type?.name, e.venue ?? e.address]
              .filter(Boolean)
              .join(" · "),
            host: e.notes?.match(/Hosted by (.+?)\./)?.[1]
              ? `by ${e.notes.match(/Hosted by (.+?)\./)![1]}`
              : null,
            canDelete: e.source === "manual",
            checkedIn: e.attendance[0]?.count ?? 0,
          }))}
        />
      ) : (
        <EventList
          title="Past"
          events={past.data ?? []}
          empty="No past events yet."
          actions={actionsFor}
          newestFirst
        />
      )}
      {(past.data?.length ?? 0) >= 20 && (
        <p className="-mt-6 text-right text-xs">
          <Link
            href={allPast ? "/" : "/?past=all"}
            className="font-medium text-stone-400 hover:text-stone-700 hover:underline"
          >
            {allPast ? "Show fewer" : "Show all past events"}
          </Link>
        </p>
      )}
    </div>
  );
}

// The next event after today, shown big so it's easy to find.
function NextUp({ event: e, actions }: { event: EventRow; actions: number }) {
  return (
    <section data-tour="next-event">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
        Next up
      </h2>
      <div className="relative">
        <span className="absolute bottom-4 right-4 z-10 flex items-center gap-1">
          <ActionsLink
            eventId={e.id}
            count={actions}
            className="bg-pink/15 text-pink-ink hover:bg-pink/25"
          />
          {e.source_url && (
            <WebsiteLink
              url={e.source_url}
              className="text-stone-400 hover:text-navy"
            />
          )}
        </span>
        <Link
          href={`/events/${e.id}`}
          data-follow
          className="block rounded-2xl bg-white p-5 shadow-sm ring-2 ring-pink transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-pink-ink">
              {formatEventDate(e.starts_at)} ·{" "}
              {formatTimeRange(e.starts_at, e.ends_at)}
            </p>
            <span className="shrink-0 rounded-full bg-yellow px-2.5 py-0.5 text-xs font-semibold text-navy">
              {daysUntilLabel(e.starts_at)}
            </span>
          </div>
          <p className="mt-1 text-lg font-semibold leading-snug">{e.title}</p>
          <p className="mt-0.5 text-sm text-stone-500">
            {[e.event_type?.name, e.venue ?? e.address]
              .filter(Boolean)
              .join(" · ") || "No details yet"}
          </p>
          {/* Room for the actions / activism.wtf links in the corner. */}
          <div className="h-6" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function EventList({
  title,
  events,
  empty,
  nextId,
  actions,
  hangouts = [],
  gst = [],
  editGst = false,
  nearby = [],
  extra,
  newestFirst = false,
  planHangouts = false,
}: {
  planHangouts?: boolean; // RSL / God: "Plan it" on hangouts
  gst?: GstMeeting[]; // GST meetings (RSLs, CMs, God)
  editGst?: boolean;
  nearby?: NearbyRow[];
  extra?: React.ReactNode; // beside the heading
  newestFirst?: boolean; // the full past list: newest at the top
  actions?: Map<string, number>;
  title: string;
  events: EventRow[];
  hangouts?: HangoutRow[];
  empty: string;
  nextId?: string;
}) {
  // Events and hangouts together, in date order.
  const rows = [
    ...events.map((e) => ({
      at: e.starts_at,
      event: e,
      hangout: null,
      near: null,
      gst: null,
    })),
    ...hangouts.map((h) => ({
      at: h.starts_at,
      event: null,
      hangout: h,
      near: null,
      gst: null,
    })),
    ...nearby.map((n) => ({
      at: n.starts_at,
      event: null,
      hangout: null,
      near: n,
      gst: null,
    })),
    ...gst.map((g) => ({
      at: g.starts_at,
      event: null,
      hangout: null,
      near: null,
      gst: g,
    })),
  ].sort((a, b) =>
    newestFirst ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at),
  );
  const thisYear = nowIso().slice(0, 4);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          {title}
        </h2>
        {extra}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
          {rows.map(({ event: e, hangout: h, near: n, gst: g }) =>
            g ? (
              <GstRow key={`g-${g.id}`} meeting={g} canEdit={editGst} />
            ) : n ? (
              <li
                key={`n-${n.id}`}
                className="flex items-center bg-cyan/5 hover:bg-stone-50"
              >
                <a
                  href={n.source_url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-3 sm:gap-4 sm:py-3.5 sm:pl-4 sm:pr-4"
                >
                  <div className="w-11 shrink-0 text-xs font-medium leading-tight text-stone-500 sm:w-16 sm:text-sm">
                    {formatEventDate(n.starts_at)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-start gap-2 font-medium leading-snug">
                      <span className="line-clamp-2 sm:truncate">
                        {n.title}
                      </span>
                      <span className="mt-0.5 shrink-0 rounded-full bg-cyan/20 px-1.5 py-px text-[10px] font-semibold text-navy sm:px-2 sm:py-0.5 sm:text-xs">
                        {n.team_name}
                      </span>
                    </p>
                    <p className="truncate text-xs text-stone-500 sm:text-sm">
                      {formatTimeRange(n.starts_at, n.ends_at)}
                      {n.venue || n.address ? ` · ${n.venue ?? n.address}` : ""}
                      {` · ${n.km} km away`}
                    </p>
                  </div>
                  {n.source_url && (
                    <span className="shrink-0 text-stone-300" aria-hidden>
                      ↗
                    </span>
                  )}
                </a>
              </li>
            ) : h ? (
              <li
                key={`h-${h.id}`}
                className="flex items-center hover:bg-stone-50"
              >
                <a
                  href={h.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-3 sm:gap-4 sm:py-3.5 sm:pl-4 sm:pr-4"
                >
                  <div className="w-11 shrink-0 text-xs font-medium leading-tight text-stone-500 sm:w-16 sm:text-sm">
                    {formatEventDate(h.starts_at)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium leading-snug sm:truncate">
                      {h.title}
                    </p>
                    <p className="truncate text-xs text-stone-500 sm:text-sm">
                      Organiser hangout ·{" "}
                      {formatTimeRange(h.starts_at, h.ends_at)}
                      {h.audience ? ` · For ${h.audience}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-stone-300" aria-hidden>
                    ↗
                  </span>
                </a>
                {planHangouts && (
                  <Link
                    href={`/resources/hangouts?hangout=${h.id}`}
                    className="shrink-0 pr-3 text-xs font-medium text-pink-ink hover:underline sm:pr-4"
                  >
                    Plan it
                  </Link>
                )}
              </li>
            ) : (
              <li
                key={e.id}
                className={`flex items-center hover:bg-stone-50 ${e.id === nextId ? "bg-pink/5" : ""}`}
              >
                <Link
                  href={`/events/${e.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-1 sm:gap-4 sm:py-3.5 sm:pl-4 sm:pr-2"
                >
                  <div className="w-11 shrink-0 text-xs font-medium leading-tight text-stone-500 sm:w-16 sm:text-sm">
                    {formatEventDate(e.starts_at)}
                    {e.starts_at.slice(0, 4) !== thisYear && (
                      <span className="block text-[10px] text-stone-400 sm:text-xs">
                        {e.starts_at.slice(0, 4)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-start gap-2 font-medium leading-snug">
                      <span className="line-clamp-2 sm:truncate">
                        {e.title}
                      </span>
                      {e.id === nextId && (
                        <span className="mt-0.5 shrink-0 rounded-full bg-pink px-1.5 py-px text-[10px] font-semibold text-navy sm:px-2 sm:py-0.5 sm:text-xs">
                          Next
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-stone-500 sm:text-sm">
                      {e.event_type?.name ?? "No type"}
                      {e.venue || e.address ? ` · ${e.venue ?? e.address}` : ""}
                    </p>
                  </div>
                  {(e.attendance[0]?.count ?? 0) > 0 && (
                    <div
                      className="shrink-0 text-xs tabular-nums text-stone-500 sm:text-sm"
                      title="Checked in"
                    >
                      {e.attendance[0]?.count}
                    </div>
                  )}
                </Link>
                <ActionsLink
                  eventId={e.id}
                  count={actions?.get(e.id) ?? 0}
                  className="shrink-0 text-pink-ink/70 hover:text-pink-ink"
                />
                {e.source_url ? (
                  <WebsiteLink
                    url={e.source_url}
                    className="mr-1 shrink-0 text-stone-300 hover:text-navy sm:mr-2"
                  />
                ) : (
                  <span className="w-2" />
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}

// "Sat 16 Mar 2024" for the full Past list.
function formatPastDate(iso: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: currentTz(),
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(new Date(iso))
    .replace(/,/g, "");
}
