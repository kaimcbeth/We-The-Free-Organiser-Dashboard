import type { SupabaseClient } from "@supabase/supabase-js";
import type { DeskChat, DeskEmail, DeskEvent } from "./desk";

// Everything My Desk shows apart from actions, for the Hub's desk
// (page.tsx) and the personal desk (app/personal-desk, 0309).
export async function loadDesk(supabase: SupabaseClient, now: number) {
  const [
    { data: link },
    { data: emails },
    { data: events },
    { data: chats },
    { data: flags },
    { data: beeper },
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
        `unread.gt.0,and(tag.in.(organiser,local,team,misc),last_mine_at.gt.${new Date(now - 864e5).toISOString()}),and(tag.in.(organiser,local,team,misc),last_theirs_at.gt.${new Date(now - 36 * 3600e3).toISOString()})`,
      )
      .order("last_activity", { ascending: false, nullsFirst: false })
      .limit(200),
    supabase
      .from("desk_chat_flags")
      .select("chat_id, activity, flag, flag_reason, flagged_at, gist"),
    supabase
      .from("beeper_links")
      .select("last_seen_at, beeper_ok, beeper_error")
      .maybeSingle(),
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

  return {
    link: link
      ? {
          token: link.token as string,
          lastSeenAt: link.last_seen_at as string | null,
          version: link.script_version as string | null,
          account: link.account as string | null,
          error: link.last_error as string | null,
          oldVersion: link.old_script_version as string | null,
          oldSeenAt: link.old_script_seen_at as string | null,
          scriptId: link.script_id as string | null,
        }
      : null,
    beeper: beeper
      ? {
          lastSeenAt: beeper.last_seen_at as string | null,
          ok: beeper.beeper_ok as boolean | null,
          error: (beeper.beeper_error as string | null) ?? null,
          // When the newest message came in (Kai, 9 Dec 2026: "Chats says
          // just now" while Beeper was still catching up).
          newestAt: (newest?.last_activity as string | null) ?? null,
        }
      : null,
    sentEmails: (sentEmails ?? []).map((o) => ({
      msg: o.msg_id as string,
      at: o.created_at as string,
    })),
    outbox: (outbox ?? []).map((o) => ({
      id: o.id,
      mode: o.mode,
      subject: o.subject,
      fromName: o.from_name,
      to: o.to_addr,
      body: o.body,
      cc: o.cc,
      error: o.error,
      createdAt: o.created_at,
    })),
    wrongAccount:
      guard?.wrong_account &&
      guard.wrong_account_at &&
      now - Date.parse(guard.wrong_account_at) < 30 * 60_000
        ? {
            account: guard.wrong_account as string,
            home: guard.home_account as string | null,
          }
        : null,
    emails: (emails ?? []) as DeskEmail[],
    events: (events ?? []) as DeskEvent[],
    chats: deskChats,
    marks,
  };
}
