-- My desk: stop the AI flagging from burning credit (Kai, 7 Dec 2026: "$10
-- … got used up super quickly"). desk-flag re-read the whole unread pile far
-- too often: busy group chats were judged again on every new message, emails
-- that left and came back into desk_emails lost their verdicts, and a failing
-- API was retried every few minutes.

-- 1. Throttle per person: one run at most every 3 minutes, and a 30-minute
--    pause after the API fails (desk-flag stamps these).
alter table desk_links add column if not exists flag_run_at timestamptz;
alter table desk_links add column if not exists flag_fail_at timestamptz;

-- 2. Remember verdicts by message, so an email that is deleted and synced in
--    again keeps its flag and gist instead of being judged again.
create table if not exists desk_email_memory (
  user_id uuid not null,
  msg_id text not null,
  flag text,
  flag_reason text,
  flagged_at timestamptz,
  gist text,
  primary key (user_id, msg_id)
);
alter table desk_email_memory enable row level security;
revoke all on desk_email_memory from anon, authenticated;

create or replace function private.desk_email_remember() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.flag is not null or old.gist is not null then
    insert into desk_email_memory (user_id, msg_id, flag, flag_reason, flagged_at, gist)
    values (old.user_id, old.msg_id, old.flag, old.flag_reason, coalesce(old.flagged_at, now()), old.gist)
    on conflict (user_id, msg_id) do update set flag = excluded.flag,
      flag_reason = excluded.flag_reason, flagged_at = excluded.flagged_at, gist = excluded.gist;
  end if;
  return old;
end $$;
create or replace trigger desk_email_remember after delete on desk_emails
  for each row execute function private.desk_email_remember();

create or replace function private.desk_email_recall() returns trigger
language plpgsql security definer set search_path = public as $$
declare m desk_email_memory;
begin
  if new.flag is null then
    select * into m from desk_email_memory where user_id = new.user_id and msg_id = new.msg_id;
    if found then
      new.flag := m.flag; new.flag_reason := m.flag_reason;
      new.flagged_at := m.flagged_at; new.gist := coalesce(new.gist, m.gist);
    end if;
  end if;
  return new;
end $$;
create or replace trigger desk_email_recall before insert on desk_emails
  for each row execute function private.desk_email_recall();

-- 3. The queue: respects the throttle, and a chat already judged is judged
--    again for new messages at most every 20 minutes.
create or replace function public.desk_flag_queue()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from (
    select l.user_id,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', e.msg_id, 'from', coalesce(e.from_name, e.from_email),
          'fromEmail', e.from_email, 'subject', e.subject,
          'snippet', e.snippet, 'at', e.received_at) order by e.received_at desc), '[]')
        from (select * from desk_emails e where e.user_id = l.user_id
                and (e.flag is null or e.gist is null)
              order by e.received_at desc limit 40) e) as emails,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', c.chat_id, 'title', c.title, 'network', c.network, 'unread', c.unread,
          'tag', c.tag, 'activity', c.last_activity,
          'messages', (select coalesce(jsonb_agg(jsonb_build_object(
                'from', m.sender_name, 'text', left(m.body, 400), 'at', m.sent_at)
                order by m.sent_at), '[]')
              from (select * from beeper_messages m
                    where m.user_id = c.user_id and m.chat_id = c.chat_id and not m.is_mine
                      and (c.last_mine_at is null or m.sent_at > c.last_mine_at)
                    order by m.sent_at desc limit 6) m),
          'preview', case when c.preview_mine then null else left(c.preview, 400) end)), '[]')
        from (select c.* from beeper_chats c
              left join desk_chat_flags f on f.user_id = c.user_id and f.chat_id = c.chat_id
              where c.user_id = l.user_id and c.unread > 0
                and coalesce(c.tag, '') <> 'other'
                and (f.chat_id is null
                     or (f.activity is distinct from c.last_activity
                         and f.flagged_at < now() - interval '20 minutes')
                     or (f.gist is null and f.flag <> 'read'))
              order by c.last_activity desc nulls last limit 40) c) as chats
    from desk_links l
    join organisers o on o.id = l.user_id and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null)
    where (l.flag_run_at is null or l.flag_run_at < now() - interval '3 minutes')
      and (l.flag_fail_at is null or l.flag_fail_at < now() - interval '30 minutes')
  ) q
  where jsonb_array_length(q.emails) > 0 or jsonb_array_length(q.chats) > 0;
$function$;
