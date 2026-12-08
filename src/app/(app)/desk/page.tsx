import Link from "next/link";
import { requireOrganiser } from "@/lib/organiser";
import { canUseDesk } from "@/lib/desk";
import { loadRslTeams } from "@/lib/rsl-teams";
import { loadMyTasks, loadRegionTasks, loadTeamTasks } from "@/lib/tasks";
import type { TaskRow } from "@/components/task-card";
import {
  Desk,
  type DeskAction,
  type DeskChat,
  type DeskEmail,
  type DeskEvent,
} from "./desk";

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

  const [
    { data: link },
    { data: emails },
    { data: events },
    { data: chats },
    { data: flags },
    { data: beeper },
    { data: me },
    { data: outbox },
    { data: guard },
    { data: sentEmails },
    { data: markRows },
    { data: newest },
  ] = await Promise.all([
    supabase
      .from("desk_links")
      .select(
        "token, last_seen_at, script_version, account, last_error, old_script_version, old_script_seen_at, script_id",
      )
      .maybeSingle(),
    supabase
      .from("desk_emails")
      .select(
        "msg_id, thread_id, from_name, from_email, subject, snippet, unread, received_at, url, flag, flag_reason, gist",
      )
      .is("replied_at", null)
      .order("received_at", { ascending: false })
      .limit(100),
    supabase
      .from("desk_events")
      .select("event_id, title, starts_at, ends_at, all_day, location, url")
      .gte("ends_at", new Date(now - 864e5).toISOString())
      .order("starts_at")
      .limit(300),
    supabase
      .from("beeper_chats")
      .select(
        "chat_id, title, network, unread, tag, team_id, last_activity, preview, preview_mine, last_mine_at, last_theirs_at",
      )
      // Unread, plus kept chats you've replied to in the last day (Kai,
      // 7 Dec 2026: a chat vanished from the desk once he answered it).
      .or(
        `unread.gt.0,and(tag.in.(organiser,local,team),last_mine_at.gt.${new Date(now - 864e5).toISOString()}),and(tag.in.(organiser,local,team),last_theirs_at.gt.${new Date(now - 36 * 3600e3).toISOString()})`,
      )
      .order("last_activity", { ascending: false, nullsFirst: false })
      .limit(200),
    supabase
      .from("desk_chat_flags")
      .select("chat_id, activity, flag, flag_reason, flagged_at, gist"),
    supabase
      .from("beeper_links")
      .select("last_seen_at, beeper_ok")
      .maybeSingle(),
    supabase.from("people").select("id").eq("user_id", user.id).maybeSingle(),
    // Replies not sent yet (waiting, or failed and not put away).
    supabase
      .from("desk_outbox")
      .select(
        "id, mode, subject, from_name, to_addr, body, cc, error, created_at",
      )
      .in("mode", ["send", "forward"])
      .is("dismissed_at", null)
      .or("error.not.is.null,done_at.is.null")
      .gte("created_at", new Date(now - 14 * 864e5).toISOString())
      .order("id"),
    supabase
      .from("desk_links")
      .select("home_account, wrong_account, wrong_account_at")
      .maybeSingle(),
    // Emails replied to from the desk lately, for today's progress bar.
    supabase
      .from("desk_outbox")
      .select("msg_id, created_at")
      .in("mode", ["send", "forward", "read", "archive"])
      .is("error", null)
      .gte("created_at", new Date(now - 36 * 3600e3).toISOString()),
    // Starred and snoozed emails and chats (0290).
    supabase
      .from("desk_marks")
      .select("kind, ref, starred, snooze_until")
      .or("starred.eq.true,snooze_until.not.is.null"),
    supabase
      .from("beeper_chats")
      .select("last_activity")
      .not("last_activity", "is", null)
      .order("last_activity", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // Snoozed chats that aren't unread any more still come back on their day.
  const marks: Record<string, { starred: boolean; snooze: string | null }> = {};
  for (const m of markRows ?? [])
    marks[`${m.kind}:${m.ref}`] = {
      starred: m.starred,
      snooze: m.snooze_until,
    };
  const loaded = new Set((chats ?? []).map((c) => c.chat_id));
  const extraIds = (markRows ?? [])
    .filter((m) => m.kind === "chat" && m.snooze_until && !loaded.has(m.ref))
    .map((m) => m.ref);
  const { data: extraChats } = extraIds.length
    ? await supabase
        .from("beeper_chats")
        .select(
          "chat_id, title, network, unread, tag, team_id, last_activity, preview, preview_mine, last_mine_at, last_theirs_at",
        )
        .in("chat_id", extraIds.slice(0, 100))
    : { data: [] };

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

  const flagBy = new Map((flags ?? []).map((f) => [f.chat_id, f]));
  const deskChats: DeskChat[] = [...(chats ?? []), ...(extraChats ?? [])].map(
    (c) => {
      const f = flagBy.get(c.chat_id);
      // A flag only counts for the activity Claude looked at.
      const current = f && f.activity === c.last_activity;
      return {
        id: c.chat_id,
        title: c.title || "Chat",
        network: c.network,
        unread: c.unread,
        tag: c.tag,
        team: c.team_id ?? null,
        at: c.last_activity,
        mineAt: c.last_mine_at,
        theirsAt: c.last_theirs_at,
        preview: c.preview_mine ? null : c.preview,
        flag: current ? f.flag : null,
        reason: current ? f.flag_reason : null,
        gist: current ? f.gist : null,
        readAt: current && f.flag === "read" ? f.flagged_at : null,
      };
    },
  );

  return (
    <Desk
      now={now}
      addRegionId={organiser.leadRegionIds[0] ?? null}
      chatTeams={(rslTeams.length ? rslTeams : organiser.teams).map((t) => ({
        id: t.id,
        name: t.name,
      }))}
      tz={tz}
      link={
        link
          ? {
              token: link.token,
              lastSeenAt: link.last_seen_at,
              version: link.script_version,
              account: link.account,
              error: link.last_error,
              oldVersion: link.old_script_version,
              oldSeenAt: link.old_script_seen_at,
              scriptId: link.script_id,
            }
          : null
      }
      beeper={
        beeper
          ? {
              lastSeenAt: beeper.last_seen_at,
              ok: beeper.beeper_ok,
              // When the newest message came in (Kai, 9 Dec 2026: "Chats
              // says just now" while Beeper was still catching up).
              newestAt: newest?.last_activity ?? null,
            }
          : null
      }
      sentEmails={(sentEmails ?? []).map((o) => ({
        msg: o.msg_id,
        at: o.created_at,
      }))}
      outbox={(outbox ?? []).map((o) => ({
        id: o.id,
        mode: o.mode,
        subject: o.subject,
        fromName: o.from_name,
        to: o.to_addr,
        body: o.body,
        cc: o.cc,
        error: o.error,
        createdAt: o.created_at,
      }))}
      wrongAccount={
        guard?.wrong_account &&
        guard.wrong_account_at &&
        now - Date.parse(guard.wrong_account_at) < 30 * 60_000
          ? { account: guard.wrong_account, home: guard.home_account }
          : null
      }
      emails={(emails ?? []) as DeskEmail[]}
      events={(events ?? []) as DeskEvent[]}
      chats={deskChats}
      actions={actions}
      marks={marks}
    />
  );
}
