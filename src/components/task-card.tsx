"use client";

import { SpareTaskButton } from "@/components/spare-gear";
import { WeatherUpdateMaker, type Forecast } from "@/components/weather-update";
import { SignupListMaker } from "@/components/signup-list";
import { ListCarouselMaker, LIST_KINDS } from "@/components/what-to-bring";
import { RegionWhatsOnButton } from "@/components/region-whats-on";
import { RegionSpotlightButton } from "@/components/region-spotlight";
import { useFold } from "@/lib/use-fold";
import { TaskChecklist } from "@/components/task-checklist";
import { SeasonHostsGraphic } from "@/components/season-hosts-graphic";
import { useState, useTransition } from "react";
import {
  assignTask,
  completeCheckIn,
  dismissTask,
  setStandingDelegate,
  setTaskDone,
} from "@/app/actions";
import { formatEventDate } from "@/lib/time";
import { FeedbackSheet } from "@/components/feedback-sheet";
import {
  AfterPartySheet,
  IncidentFormSheet,
  MentalHealthSheet,
  OrganiserChatSheet,
  OrganiserQuestionsSheet,
} from "@/components/incident-form-sheet";
import { ThrowbackSheet } from "@/components/throwback-sheet";
import { WinsSheet } from "@/components/wins-sheet";
import { Sheet } from "@/components/sheet";
import { Avatar } from "@/components/avatar";
import { PhotoUploader } from "@/components/photo-uploader";
import {
  GraphicMaker,
  type GraphicEvent,
  type GraphicSize,
} from "@/components/graphic-maker";
import { MoveTask } from "@/components/move-task";
import { RegularsSheet } from "@/components/regulars-sheet";
import { FbEventLink } from "@/components/fb-event-link";
import { ScriptButton } from "@/components/script-button";
import { CopyMaker, type CopyPlatform } from "@/components/copy-maker";
import { RecapButton } from "@/components/recap-maker";
import { RegionRecapButton } from "@/components/region-recap";
import { MeetMembersButton } from "@/components/meet-members-maker";
import { ScheduleChanger } from "@/components/schedule-changer";
import {
  MeetMembersQuestions,
  MeetOrganisersQuestions,
} from "@/components/meet-members-questions";
import { FbGroupsButton } from "@/components/fb-groups-button";
import { inputClass } from "@/components/form";
import { PodShareButton } from "@/components/engagement-pod";
import {
  SeasonCalendarButton,
  MonthCalendarButton,
  SeasonHostsSheet,
} from "@/components/season-calendar";
import {
  FacebookEventButton,
  type FbEventDetails,
} from "@/components/facebook-event";

// Actions that come with "Write post": the place to write for, and whether
// it's about how the event went (true) or inviting people (false).
const COPY_FOR: Record<string, [CopyPlatform | CopyPlatform[], boolean]> = {
  promote_instagram: ["instagram", false],
  promote_facebook_groups: ["facebook", false],
  promote_fb_groups_weekly: ["facebook", false],
  promote_whatsapp: ["whatsapp", false],
  promote_special: ["whatsapp", false],
  special_save_date: [["instagram", "whatsapp"], false],
  special_announce: [["instagram", "facebook", "whatsapp"], false],
  special_throwback: [["instagram", "facebook"], false],
  special_helpers: ["whatsapp", false],
  special_afterparty: [["whatsapp", "story"], false],
  special_spread: ["facebook", false],
  special_expect: [["instagram", "whatsapp"], false],
  special_signup: ["whatsapp", false],
  special_bring: [["story", "whatsapp"], false],
  special_animal_friendly: [["instagram", "facebook"], false],
  special_countdown: [["story", "whatsapp"], false],
  special_final: ["whatsapp", false],
  special_live: ["story", false],
  special_thanks: [["instagram", "facebook", "whatsapp"], true],
  facebook_event: ["facebook", false],
  fb_event_setup: ["facebook", false],
  promote_event: [["whatsapp", "facebook", "instagram"], false],
  photos_shared: [["whatsapp", "facebook", "instagram"], true],
  instagram_stories: ["story", true],
  post_photos: ["whatsapp", true],
  post_photos_facebook: ["facebook", true],
  post_photos_instagram: ["instagram", true],
  promo_monthly_recap: ["instagram", true],
};

// Actions that use the event's Facebook event link.
// What each special event promo post is for (prefills the writing note).
const SPECIAL_NOTE: Record<string, string> = {
  special_save_date:
    "Save the date, about 8 weeks out: just the name, the date and one line on why it's special. Short.",
  special_announce:
    "The big announcement: what's happening, who it's for, how to come.",
  special_throwback:
    "A throwback to last time (or a similar event) to build excitement, then the date of this one.",
  special_afterparty:
    "Asking if someone would like to offer their place for an after party once the event wraps up (relaxed, bring-a-plate, we'll help set up and clean up). Ask people to reply or message an organiser.",
  special_helpers:
    "Asking for helpers on the day: setting up, welcoming people, photos, packing down. Ask people to reply if they can help.",
  special_spread: "Ask everyone to share it and invite a friend or two.",
  special_expect:
    "What to expect: what to bring, where to meet, how long it runs, and that first-timers are welcome.",
  special_signup: "One week to go: who's coming? Ask people to lock in.",
  special_animal_friendly:
    "An animal-friendly New Year's Eve: gentle, hopeful tips for seeing the year out kindly (plant-based food, vegan drinks, keeping pets close, no balloons or glitter, a resolution for the animals), then invite people to our event as the easy way to do it. Never mention fireworks.",
  special_bring:
    "What to bring: a short, friendly list (a plate to share, water, hat and sunscreen, something to sit on). Say it's fine to come empty-handed.",
  special_countdown: "A countdown: 3 days to go. Short and fun.",
  special_final:
    "Final details for tomorrow: meeting point, time, what to wear and bring, weather.",
  special_live: "We're here right now: come down and join us.",
  special_thanks:
    "Thank everyone who came, share how it went, and invite them to the next event.",
};

const FB_KINDS = new Set([
  "special_spread",
  "fb_event_setup",
  "promote_event",
  "photos_shared",
  "facebook_event",
  "facebook_invites",
  "post_photos_facebook",
  "promo_answer_questions",
]);

export type TaskRow = {
  id: string;
  teamId: string;
  regional: boolean; // a Regional Support Lead task
  regionId?: string | null; // region-wide (not one community's) action
  hangoutUrl?: string | null; // promoting an Organiser Hangout: its activism.wtf page
  hangoutId?: string | null; // …and the hangout, to plan it in the hangout builder

  kind: string;
  sortOrder: number;
  eventId: string | null;
  eventTypeId: string | null;
  eventTypeName: string | null;
  title: string;
  description: string | null;
  estimateMinutes: number;
  estimateLabel: string; // e.g. "5" or "5–10"
  dueAt: string;
  showFrom: string | null; // moved: hidden until then
  doneAt: string | null;
  checklist?: { key: string; label: string }[] | null; // merged actions (0191)
  checked?: string[];
  skipped?: string[];
  eventTitle: string | null;
  repeats?: string | null; // "Every month": how often it comes round (not per event)
  eventFacebookUrl?: string | null; // pasted once, used by every Facebook action
  personId?: string | null; // actions about one person (a newcomer)
  personName?: string | null;
  people?: string[]; // names the action is about (e.g. newcomers to remind)
  eventAt: string | null;
  fbEvent?: FbEventDetails | null; // "Facebook event created" tasks
  graphic?: { size: GraphicSize; event: GraphicEvent } | null; // promo actions
  // "Sign-up list posted" (Movie Challenges): the event for the maker.
  signup?: (GraphicEvent & { teamId: string; eventId: string }) | null;
  // Spare gear between communities (0270): post it / it arrived.
  spareClaim?: string | null;
  // Special event list carousels (What to bring, Animal-friendly NYE).
  bring?: (GraphicEvent & { teamId: string; eventId: string }) | null;
  // "Weather backup plan made": still on / cancelled / moved post.
  weather?: {
    event: GraphicEvent & { teamId: string };
    forecast: Forecast;
  } | null;
  // "Post liked and commented on" (engagement pod, 0180): the post to cheer on.
  podPost?: {
    url: string;
    note: string | null;
    by: string | null;
    chat: string | null; // the pod's WhatsApp chat
  } | null;
  assignedTo: string | null;
  assigneeName: string | null;
  delegatedBy?: { name: string; photoUrl: string | null } | null; // who handed it to me
};

// "Due today", "Due tomorrow", "2 days overdue"...
function dueLabel(dueAt: string, now: number) {
  // Traffic lights, never "overdue": red = do today, orange = in the next
  // few days, yellow = sometime this week.
  const hours = (Date.parse(dueAt) - now) / 36e5;
  if (hours <= 24)
    return {
      text: "Do today",
      dot: "bg-[#ef4444]",
      tone: "bg-[#ef4444]/10 text-[#b91c1c]",
    };
  if (hours <= 72)
    return {
      text: "Next few days",
      dot: "bg-[#f97316]",
      tone: "bg-[#f97316]/10 text-[#c2410c]",
    };
  return {
    text: "This week",
    dot: "bg-yellow",
    tone: "bg-yellow/25 text-navy",
  };
}

export function TaskCard({
  task,
  tz,
  now,
  people,
  whatsappUrl,
  hideEvent = false,
  standing = {},
  extra,
  removable = false,
  moveEvents,
  collapsible = true,
}: {
  collapsible?: boolean; // ▼ in the header folds the card down to its title row
  task: TaskRow;
  tz: string;
  now: number;
  people?: { id: string; name: string }[]; // organisers: who it can be assigned to
  whatsappUrl: string | null;
  hideEvent?: boolean; // when shown under the event's own heading
  standing?: Record<string, string>; // kind -> standing delegate (person id)
  extra?: React.ReactNode; // shown under the description (e.g. check-in ideas)
  removable?: boolean; // show the × even without delegating (Regional Support Lead tasks)
  moveEvents?: { title: string; at: string }[]; // events "Move" can line up with
}) {
  const [done, setDone] = useState(!!task.doneAt);
  const [assignee, setAssignee] = useState(task.assignedTo ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [removed, setRemoved] = useState(false);
  // "Every time" delegation is per kind of task and per event type.
  const standingKey = `${task.kind}|${task.eventTypeId ?? ""}`;
  const [delegating, setDelegating] = useState(false);
  const [search, setSearch] = useState("");
  const [always, setAlways] = useState(standing[standingKey] ?? "");
  const [everyTime, setEveryTime] = useState(!!standing[standingKey]);
  const [foldedRaw, toggleFold] = useFold(`task:${task.id}`);
  const folded = collapsible && foldedRaw;

  function delegate(personId: string, clearStanding = false) {
    setDelegating(false);
    setSearch("");
    const before = assignee;
    const beforeAlways = always;
    setAssignee(personId);
    // "Every time" sets the standing delegate for this kind of task;
    // "Take it back" clears it. "Just this once" leaves it alone.
    const standingChange =
      everyTime && personId ? personId : clearStanding ? "" : null;
    if (standingChange !== null) setAlways(standingChange);
    start(async () => {
      if (standingChange !== null) {
        const s = await setStandingDelegate(
          task.kind,
          task.eventTypeId,
          standingChange || null,
        );
        if (s.error) {
          setAlways(beforeAlways);
          setError(s.error);
          return;
        }
      }
      const r = await assignTask(task.id, personId || null);
      if (r.error) {
        setAssignee(before);
        setError(r.error);
      } else setError("");
    });
  }
  const due = dueLabel(task.dueAt, now);
  if (removed) return null;

  return (
    <li
      data-tour={`task-${task.kind}`}
      data-search={[
        task.title,
        task.description,
        task.eventTitle,
        task.eventTypeName,
        task.assigneeName,
      ]
        .filter(Boolean)
        .join(" ")}
      className={`relative rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 transition ${done ? "opacity-60" : ""}`}
    >
      {(people || removable) && (
        <button
          type="button"
          aria-label="Remove action"
          title="Remove action"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setRemoved(true);
              const r = await dismissTask(task.id);
              if (r.error) {
                setRemoved(false);
                setError(r.error);
              }
            })
          }
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-stone-300 hover:bg-stone-100 hover:text-stone-600"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden
          >
            <path d="M6 6l8 8M14 6l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <div className="flex items-start gap-3 pr-6">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? "Mark as not done" : "Mark as done"}
          disabled={pending}
          onClick={() => {
            // Check-ins: ticking means they replied (the usual case).
            // (Region-wide actions like promoting a hangout just tick off.)
            const checkIn = task.regional && !task.regionId;
            if (checkIn && !done) {
              start(async () => {
                setDone(true);
                const r = await completeCheckIn(task.id, "replied");
                if (r.error) {
                  setDone(false);
                  setError(r.error);
                }
              });
              return;
            }
            start(async () => {
              const next = !done;
              setDone(next);
              const r = await setTaskDone(task.id, next);
              if (r.error) {
                setDone(!next);
                setError(r.error);
              } else setError("");
            });
          }}
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
            done
              ? "border-cyan bg-cyan text-navy"
              : "border-stone-300 hover:border-cyan"
          }`}
        >
          {done && (
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              aria-hidden
            >
              <path
                d="M4 10.5l4 4 8-9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
        <div
          className={`min-w-0 flex-1 ${folded ? "[&>*:not(:first-child)]:hidden" : ""}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {collapsible && <FoldButton folded={folded} onClick={toggleFold} />}
            <p
              className={`font-semibold ${done ? "line-through" : ""} ${collapsible ? "cursor-pointer" : ""}`}
              onDoubleClick={collapsible ? toggleFold : undefined}
            >
              {task.title}
            </p>
            <span className="rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-navy">
              ~{task.estimateLabel} min
            </span>
            {!done && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${due.tone}`}
              >
                <span
                  aria-hidden
                  className={`h-2 w-2 rounded-full ${due.dot}`}
                />
                {due.text}
              </span>
            )}
            {task.repeats && (
              <span
                className="text-xs text-stone-400"
                title="How often this action comes round"
              >
                ↻ {task.repeats}
              </span>
            )}
          </div>
          {task.eventTitle && !hideEvent && (
            <p className="text-sm text-stone-500">
              {task.eventTitle}
              {task.eventAt ? `, ${formatEventDate(task.eventAt, tz)}` : ""}
            </p>
          )}
          {task.personName && (
            <p className="text-sm text-stone-500">
              For{" "}
              <a
                href={`/people/${task.personId}`}
                className="font-medium text-navy hover:underline"
              >
                {task.personName}
              </a>
            </p>
          )}
          {task.people && task.people.length > 0 && !done && (
            <p className="mt-1 text-sm text-stone-700">
              <span className="font-medium">
                {task.people.length} newcomer
                {task.people.length === 1 ? "" : "s"}:
              </span>{" "}
              {task.people.join(", ")}
            </p>
          )}
          {task.podPost && !done && (
            <p className="mt-1 text-sm text-stone-700">
              {task.podPost.note && (
                <span className="font-medium">
                  &ldquo;{task.podPost.note}&rdquo;
                </span>
              )}
              {task.podPost.by && (
                <span className="text-stone-500">
                  {task.podPost.note ? " · " : ""}Shared by {task.podPost.by}
                </span>
              )}
            </p>
          )}
          {task.description && !done && (
            <p className="mt-1 text-sm text-stone-600">{task.description}</p>
          )}
          {task.checklist && task.checklist.length > 0 && !done && (
            <TaskChecklist
              taskId={task.id}
              items={task.checklist}
              initial={task.checked ?? []}
              initialSkipped={task.skipped ?? []}
              onDone={(d) => d && setDone(true)}
            />
          )}
          {(task.kind === "com_feedback" || task.kind === "meet_members_ask") &&
            !done && (
              <p className="mt-1">
                <ScheduleChanger kind={task.kind} />
              </p>
            )}
          {task.hangoutUrl && !done && (
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {task.hangoutId && (
                <a
                  href={`/resources/hangouts?hangout=${task.hangoutId}`}
                  className="font-medium text-pink-ink hover:underline"
                >
                  Plan the hangout
                </a>
              )}
              <a
                href={task.hangoutUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-pink-ink hover:underline"
              >
                Hangout page and RSVPs ↗
              </a>
            </p>
          )}
          {extra && !done && <div className="mt-3">{extra}</div>}

          {!done && (
            <div
              data-tour="task-tools"
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              {task.kind === "take_attendance" && task.eventId && (
                <a
                  href={`/events/${task.eventId}`}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                >
                  Take attendance →
                </a>
              )}
              {(task.kind === "promote_facebook_groups" ||
                task.kind === "promote_event" ||
                task.kind === "promote_fb_groups_weekly") && (
                <FbGroupsButton teamId={task.teamId} canEdit={!!people} />
              )}
              {task.podPost && (
                <a
                  href={task.podPost.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                >
                  Open the post ↗
                </a>
              )}
              {task.podPost?.chat && (
                <a
                  href={task.podPost.chat}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-stone-500 hover:text-navy hover:underline"
                >
                  Pod chat
                </a>
              )}
              {task.kind === "promo_month_calendar" && task.teamId && (
                <MonthCalendarButton
                  teamId={task.teamId}
                  tz={tz}
                  dueAt={task.dueAt}
                  label="Make the calendar"
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "promo_season_calendar" && task.teamId && (
                <SeasonCalendarButton
                  teamId={task.teamId}
                  dueAt={task.dueAt}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_season_hosts" && task.teamId && (
                <SeasonHostsSheet
                  teamId={task.teamId}
                  dueAt={task.dueAt}
                  tz={tz}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_season_hosts" && task.teamId && (
                <SeasonHostsGraphic
                  teamId={task.teamId}
                  dueAt={task.dueAt}
                  tz={tz}
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.kind === "com_engagement_pod" && task.teamId && (
                <PodShareButton
                  teamId={task.teamId}
                  canEditChat={!!people}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "approval_submitted" && task.eventId && (
                <a
                  href={`/approvals/${task.eventId}`}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                >
                  Fill in &amp; send
                </a>
              )}
              {(task.kind === "ev_briefing" ||
                task.kind === "ev_debrief" ||
                task.kind === "ev_setup" ||
                task.kind === "ev_tech_check" ||
                task.kind === "ev_packdown") && (
                <ScriptButton
                  kind={task.kind}
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.personId &&
                (task.kind === "com_buddies" ||
                  task.kind === "com_onboarding") && (
                  <a
                    href={
                      task.kind === "com_buddies"
                        ? `/people/${task.personId}?pair=1#pair`
                        : `/people/${task.personId}`
                    }
                    className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                  >
                    {task.kind === "com_buddies"
                      ? "Pick a regular →"
                      : "Open profile →"}
                  </a>
                )}
              {task.eventId && FB_KINDS.has(task.kind) && (
                <FbEventLink
                  eventId={task.eventId}
                  initial={task.eventFacebookUrl ?? null}
                  canAdd={
                    task.kind === "facebook_event" ||
                    task.kind === "facebook_invites" ||
                    task.kind === "fb_event_setup"
                  }
                />
              )}
              {task.kind === "ev_setup_team" && task.eventId && (
                <RegularsSheet
                  eventId={task.eventId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_thank_you" && task.eventId && (
                <RegularsSheet
                  eventId={task.eventId}
                  thanks
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_feedback_review" && (
                <FeedbackSheet
                  teamId={task.teamId}
                  review
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_feedback" && (
                <FeedbackSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "meet_members_ask" && <MeetMembersQuestions />}
              {task.kind === "meet_members_post" && task.teamId && (
                <MeetMembersButton
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "special_throwback" && (
                <ThrowbackSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "promo_throwback" && (
                <ThrowbackSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "rsl_meet_organisers" && (
                <>
                  <MeetOrganisersQuestions />
                  <MeetMembersButton
                    teamId={null}
                    organisers
                    className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                  />
                </>
              )}
              {(
                [
                  ["rsl_incident_form", "incident"],
                  ["rsl_mental_health", "mental_health"],
                  ["rsl_feedback_ask", "feedback"],
                  ["rsl_shout_out", "shout_out"],
                ] as const
              ).map(
                ([kind, topic]) =>
                  task.kind === kind && (
                    <OrganiserChatSheet
                      key={kind}
                      topic={topic}
                      className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                    />
                  ),
              )}
              {task.kind === "rsl_social_whats_on" && task.regionId && (
                <RegionWhatsOnButton
                  regionId={task.regionId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "rsl_social_spotlight" && task.regionId && (
                <RegionSpotlightButton
                  regionId={task.regionId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "rsl_region_recap" && task.regionId && (
                <RegionRecapButton
                  regionId={task.regionId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "rsl_weekly_post" && (
                <OrganiserQuestionsSheet className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong" />
              )}
              {task.kind === "rsl_feedback_review" && (
                <a
                  href="/feedback-inbox?from=organisers"
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                >
                  Read the feedback
                </a>
              )}
              {task.kind === "com_share_win" && (
                <WinsSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "rsl_share_win" && task.regionId && (
                <WinsSheet
                  regionId={task.regionId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_mental_health" && (
                <MentalHealthSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "special_afterparty" && task.eventTitle && (
                <AfterPartySheet
                  label="Ready-made messages"
                  teamId={task.teamId}
                  event={task.eventTitle}
                  when={
                    task.eventAt
                      ? new Intl.DateTimeFormat("en-AU", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: tz,
                        }).format(new Date(task.eventAt))
                      : "the day"
                  }
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.kind === "com_incident_form" && (
                <IncidentFormSheet
                  teamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_reengage" && (
                <RegularsSheet
                  eventId={`quiet-${task.id}`}
                  quietTeamId={task.teamId}
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "com_remind_new" && task.eventId && (
                <RegularsSheet
                  eventId={task.eventId}
                  newcomers
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "personal_invites" && task.eventId && (
                <RegularsSheet
                  eventId={task.eventId}
                  invites
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.kind === "take_photos" && task.eventId && (
                <PhotoUploader
                  teamId={task.teamId}
                  eventId={task.eventId}
                  label="Upload photos"
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.graphic && (
                <GraphicMaker
                  event={task.graphic.event}
                  tz={tz}
                  initialSize={task.graphic.size}
                  planDay={new Intl.DateTimeFormat("en-CA", {
                    timeZone: tz,
                  }).format(new Date(task.dueAt))}
                  // Posting a set of photos: a carousel suits it best.
                  carousel={
                    task.kind === "post_photos_instagram" ||
                    task.kind === "post_photos_facebook" ||
                    task.kind === "photos_shared"
                  }
                  label={
                    task.kind === "post_photos_instagram" ||
                    task.kind === "post_photos_facebook" ||
                    task.kind === "photos_shared"
                      ? "Make carousel"
                      : "Get graphic"
                  }
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.eventId && COPY_FOR[task.kind] && (
                <CopyMaker
                  eventId={task.eventId}
                  teamId={task.teamId}
                  past={COPY_FOR[task.kind][1]}
                  initial={[COPY_FOR[task.kind][0]].flat()}
                  initialNote={SPECIAL_NOTE[task.kind]}
                  planDay={new Intl.DateTimeFormat("en-CA", {
                    timeZone: tz,
                  }).format(new Date(task.dueAt))}
                  className="rounded-xl bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy hover:bg-navy/10"
                />
              )}
              {task.kind === "promo_monthly_recap" &&
                (() => {
                  // The month it recaps: shows from 5 days before the month
                  // ends until the 5th of the next, so a week before it's due.
                  const [y, m] = new Intl.DateTimeFormat("en-CA", {
                    timeZone: tz,
                    year: "numeric",
                    month: "2-digit",
                  })
                    .format(new Date(Date.parse(task.dueAt) - 7 * 864e5))
                    .split("-")
                    .map(Number);
                  return (
                    <RecapButton
                      teamId={task.teamId}
                      year={y}
                      month={m}
                      className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                    />
                  );
                })()}
              {task.spareClaim &&
                (task.kind === "spare_gear_post" ||
                  task.kind === "spare_gear_arrived") && (
                  <SpareTaskButton
                    claimId={task.spareClaim}
                    kind={task.kind}
                    className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                  />
                )}
              {task.signup && (
                <SignupListMaker
                  event={task.signup}
                  tz={tz}
                  label="Make the sign-up list"
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.bring && LIST_KINDS[task.kind] && (
                <ListCarouselMaker
                  kind={LIST_KINDS[task.kind]}
                  event={task.bring}
                  tz={tz}
                  planDay={new Intl.DateTimeFormat("en-CA", {
                    timeZone: tz,
                  }).format(new Date(task.dueAt))}
                  label={
                    task.kind === "special_bring"
                      ? "Make the list"
                      : "Make the post"
                  }
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.weather && (
                <WeatherUpdateMaker
                  event={task.weather.event}
                  forecast={task.weather.forecast}
                  tz={tz}
                  planDay={new Intl.DateTimeFormat("en-CA", {
                    timeZone: tz,
                  }).format(new Date(task.dueAt))}
                  label="Weather update post"
                  className="rounded-xl bg-pink px-3 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong"
                />
              )}
              {task.fbEvent && (
                <FacebookEventButton event={task.fbEvent} tz={tz} />
              )}
              {whatsappUrl &&
                (task.kind === "post_photos" ||
                  task.kind === "promote_whatsapp" ||
                  task.kind === "photos_shared" ||
                  task.kind === "promote_event") && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-[#25D366] px-3 py-1.5 text-sm font-semibold text-navy hover:brightness-95"
                  >
                    Open WhatsApp ↗
                  </a>
                )}
              {people &&
                (assignee ? (
                  <span className="flex items-center gap-1.5 rounded-xl bg-navy/5 py-1.5 pl-3 pr-1.5 text-sm">
                    {always === assignee
                      ? "Always delegated to"
                      : "Delegated to"}{" "}
                    <span className="font-semibold text-navy">
                      {people.find((p) => p.id === assignee)?.name ?? "someone"}
                    </span>
                    <button
                      onClick={() => setDelegating(true)}
                      className="rounded-lg px-1.5 py-0.5 text-xs font-medium text-pink-ink hover:bg-white"
                    >
                      Change
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setDelegating(true)}
                    data-tour="delegate-button"
                    className="rounded px-1 py-0.5 text-xs text-stone-400 hover:text-stone-700 hover:underline"
                  >
                    Delegate
                  </button>
                ))}
              <MoveTask
                taskId={task.id}
                tz={tz}
                eventAt={
                  task.eventAt && Date.parse(task.eventAt) > now
                    ? task.eventAt
                    : null
                }
                events={moveEvents}
                onMoved={() => setRemoved(true)}
              />
              {task.regional && !task.regionId && (
                <button
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      setDone(true);
                      const r = await completeCheckIn(task.id, "no_reply");
                      if (r.error) {
                        setDone(false);
                        setError(r.error);
                      }
                    })
                  }
                  title="Tick off, and no more monthly check-ins for them until they reply"
                  className="rounded px-1 py-0.5 text-xs text-stone-400 hover:text-stone-700 hover:underline"
                >
                  No reply yet
                </button>
              )}
              {!people && task.assigneeName && (
                <span className="ml-auto flex items-center gap-1.5 text-xs text-stone-400">
                  Delegated to you
                  {task.delegatedBy && (
                    <>
                      {" "}
                      by {task.delegatedBy.name.split(" ")[0]}
                      <Avatar
                        name={task.delegatedBy.name}
                        url={task.delegatedBy.photoUrl}
                        size={22}
                      />
                    </>
                  )}
                </span>
              )}
            </div>
          )}
          {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
        </div>
      </div>
      {delegating && people && !folded && (
        <Sheet
          title="Delegate this action"
          onClose={() => setDelegating(false)}
        >
          <p className="mb-3 text-sm text-stone-600">
            <span className="font-medium text-stone-900">{task.title}</span>
            {task.eventTitle ? ` for ${task.eventTitle}` : ""}. They&apos;ll get
            a notification and see it on their page.
          </p>
          <div
            className="mb-3 grid grid-cols-2 gap-2"
            role="radiogroup"
            aria-label="How often"
          >
            {[
              { v: false, label: "Just this once", hint: "Only this action" },
              {
                v: true,
                label: "Every time",
                hint: `All future “${task.title}” actions${task.eventTypeName ? ` for ${task.eventTypeName} events` : ""}`,
              },
            ].map((o) => (
              <button
                key={String(o.v)}
                role="radio"
                aria-checked={everyTime === o.v}
                onClick={() => setEveryTime(o.v)}
                className={`rounded-xl p-3 text-left ring-1 ${
                  everyTime === o.v
                    ? "bg-navy text-white ring-navy"
                    : "bg-white text-navy ring-stone-300"
                }`}
              >
                <span className="block text-sm font-semibold">{o.label}</span>
                <span
                  className={`block text-xs ${everyTime === o.v ? "text-white/70" : "text-stone-500"}`}
                >
                  {o.hint}
                </span>
              </button>
            ))}
          </div>
          <input
            type="search"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members"
            aria-label="Search members"
            className={inputClass}
          />
          <ul className="mt-3 max-h-72 divide-y divide-black/5 overflow-y-auto rounded-2xl bg-white ring-1 ring-black/5">
            {people
              .filter((p) =>
                p.name.toLowerCase().includes(search.trim().toLowerCase()),
              )
              .map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => delegate(p.id)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-stone-50"
                  >
                    <span className="font-medium">{p.name}</span>
                    {p.id === assignee && (
                      <span className="text-xs text-stone-500">Current</span>
                    )}
                  </button>
                </li>
              ))}
          </ul>
          {people.length === 0 && (
            <p className="mt-3 text-sm text-stone-500">
              No members yet. People can be delegated actions once they&apos;ve
              made an account.
            </p>
          )}
          {assignee && (
            <button
              onClick={() => {
                setEveryTime(false);
                delegate("", !!always);
              }}
              className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              {always
                ? "Take it back and stop delegating every time"
                : "Take it back (any organiser)"}
            </button>
          )}
        </Sheet>
      )}
    </li>
  );
}

// Small ▼/▶ that folds a card (TaskCard, GroupedCheckIns).
export function FoldButton({
  folded,
  onClick,
}: {
  folded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={!folded}
      aria-label={folded ? "Show more" : "Fold"}
      title={folded ? "Show more" : "Fold"}
      className="-ml-1 flex h-6 w-5 shrink-0 items-center justify-center rounded text-stone-400 hover:bg-stone-100 hover:text-navy"
    >
      <svg
        viewBox="0 0 20 20"
        className={`h-3 w-3 transition-transform ${folded ? "-rotate-90" : ""}`}
        fill="currentColor"
        aria-hidden
      >
        <path d="M4 7l6 7 6-7z" />
      </svg>
    </button>
  );
}
