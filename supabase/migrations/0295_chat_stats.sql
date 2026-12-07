-- WhatsApp community stats (Kai, 8 Dec 2026: "how many messages per
-- day/week/what sub chats"). Kai ticks which Beeper group chats make up the
-- community; the Mac helper then reports each message's time and a hash of
-- its sender (never the text) for those chats, back to 90 days. Counting is
-- plain SQL: no AI.

alter table beeper_chats
  add column if not exists stats boolean not null default false,
  add column if not exists stats_new_to timestamptz,      -- newest message counted
  add column if not exists stats_checked_at timestamptz,  -- last time the helper looked
  add column if not exists stats_back_cursor text,        -- Beeper cursor for going further back
  add column if not exists stats_back_done boolean not null default false,
  add column if not exists stats_back_until timestamptz,  -- going back stops here (null = 90 days)
  add column if not exists stats_oldest_at timestamptz;   -- oldest message counted

create table if not exists chat_stat_messages (
  user_id uuid not null references auth.users (id) on delete cascade,
  chat_id text not null,
  message_id text not null,
  sent_at timestamptz not null,
  sender text,          -- md5 of the Beeper sender id: counts people, names nobody
  is_mine boolean not null default false,
  primary key (user_id, chat_id, message_id)
);
create index if not exists chat_stat_messages_time on chat_stat_messages (user_id, sent_at);
alter table chat_stat_messages enable row level security;
drop policy if exists "own chat stats" on chat_stat_messages;
create policy "own chat stats" on chat_stat_messages
  for select to authenticated using (user_id = auth.uid());

-- Pick or unpick a chat for the stats. Unpicking forgets its counts.
create or replace function public.beeper_set_stats(p_chats text[], p_on boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not private.can_use_beeper() then raise exception 'not allowed'; end if;
  update beeper_chats
     set stats = p_on,
         stats_new_to = case when p_on then stats_new_to end,
         stats_back_cursor = case when p_on then stats_back_cursor end,
         stats_back_done = p_on and stats_back_done,
         stats_back_until = case when p_on then stats_back_until end,
         stats_oldest_at = case when p_on then stats_oldest_at end
   where user_id = auth.uid() and chat_id = any (p_chats);
  if not p_on then
    delete from chat_stat_messages where user_id = auth.uid() and chat_id = any (p_chats);
  end if;
end;
$$;

-- Helper: which picked chats to count now. A chat is due when it has newer
-- activity than what's counted, its history isn't finished, or it hasn't been
-- looked at for 10 minutes (chats past the first 100 don't update last_activity).
create or replace function public.beeper_stats_want(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user uuid;
begin
  select user_id into v_user from beeper_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'chat', chat_id,
             'since', coalesce(stats_new_to, now() - interval '90 days'),
             'back', not stats_back_done,
             'cursor', stats_back_cursor,
             'until', coalesce(stats_back_until, now() - interval '90 days')))
      from (
        select * from beeper_chats
         where user_id = v_user and stats
           and (stats_new_to is null
                or not stats_back_done
                or last_activity > stats_new_to
                or stats_checked_at is null
                or stats_checked_at < now() - interval '10 minutes')
         order by stats_checked_at nulls first
         limit 8
      ) c), '[]'::jsonb);
end;
$$;

-- Helper: save what it counted. p_rows [{c, id, t, s, me}], p_done
-- [{chat, newest, cursor, backDone, reback}]. reback = the helper was away
-- long enough that the newest pages didn't reach what was counted before:
-- carry on back from its cursor to the old newest message.
create or replace function public.beeper_stats_save(p_token text, p_rows jsonb, p_done jsonb)
returns int
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user uuid;
  v_n int;
  d jsonb;
begin
  select user_id into v_user from beeper_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;

  insert into chat_stat_messages (user_id, chat_id, message_id, sent_at, sender, is_mine)
  select v_user, r->>'c', r->>'id', (r->>'t')::timestamptz,
         case when coalesce(r->>'s', '') <> '' then md5(r->>'s') end,
         coalesce((r->>'me')::boolean, false)
    from jsonb_array_elements(coalesce(p_rows, '[]')) r
    join beeper_chats b on b.user_id = v_user and b.chat_id = r->>'c' and b.stats
   where r->>'id' is not null and r->>'t' is not null
  on conflict do nothing;
  get diagnostics v_n = row_count;

  for d in select * from jsonb_array_elements(coalesce(p_done, '[]')) loop
    update beeper_chats
       set stats_checked_at = now(),
           stats_new_to = greatest(stats_new_to, (d->>'newest')::timestamptz),
           stats_back_cursor = coalesce(d->>'cursor', stats_back_cursor),
           stats_back_until = case
             when coalesce((d->>'reback')::boolean, false) and stats_back_done then stats_new_to
             when coalesce((d->>'reback')::boolean, false) then stats_back_until
             when coalesce((d->>'backDone')::boolean, false) then null
             else stats_back_until end,
           stats_back_done = case
             when coalesce((d->>'reback')::boolean, false) then false
             else stats_back_done or coalesce((d->>'backDone')::boolean, false) end
     where user_id = v_user and chat_id = d->>'chat' and stats;
  end loop;

  update beeper_chats b
     set stats_oldest_at = s.oldest
    from (select chat_id, min(sent_at) oldest from chat_stat_messages
           where user_id = v_user and chat_id in
             (select d2->>'chat' from jsonb_array_elements(coalesce(p_done, '[]')) d2)
           group by chat_id) s
   where b.user_id = v_user and b.chat_id = s.chat_id;

  -- Keep 400 days.
  delete from chat_stat_messages
   where user_id = v_user and sent_at < now() - interval '400 days';
  return v_n;
end;
$$;

-- Stats page: messages and people per chat per day (in p_tz) from p_from.
create or replace function public.beeper_chat_stats(p_from date, p_tz text)
returns table (chat_id text, day date, messages int, mine int, people int)
language sql
stable
security definer
set search_path to 'public'
as $$
  select m.chat_id, (m.sent_at at time zone p_tz)::date, count(*)::int,
         count(*) filter (where m.is_mine)::int, count(distinct m.sender)::int
    from chat_stat_messages m
    join beeper_chats b on b.user_id = m.user_id and b.chat_id = m.chat_id and b.stats
   where m.user_id = auth.uid() and private.can_use_beeper()
     and m.sent_at >= (p_from::timestamp at time zone p_tz)
   group by 1, 2;
$$;

-- People across chats for a whole period (daily counts can't be summed).
create or replace function public.beeper_chat_people(p_from date, p_tz text)
returns table (chat_id text, people int)
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(m.chat_id, '*'), count(distinct m.sender)::int
    from chat_stat_messages m
    join beeper_chats b on b.user_id = m.user_id and b.chat_id = m.chat_id and b.stats
   where m.user_id = auth.uid() and private.can_use_beeper()
     and m.sent_at >= (p_from::timestamp at time zone p_tz)
   group by grouping sets ((m.chat_id), ());
$$;

revoke all on function public.beeper_set_stats(text[], boolean) from public, anon;
grant execute on function public.beeper_set_stats(text[], boolean) to authenticated;
grant execute on function public.beeper_stats_want(text) to anon, authenticated;
grant execute on function public.beeper_stats_save(text, jsonb, jsonb) to anon, authenticated;
revoke all on function public.beeper_chat_stats(date, text) from public, anon;
grant execute on function public.beeper_chat_stats(date, text) to authenticated;
revoke all on function public.beeper_chat_people(date, text) from public, anon;
grant execute on function public.beeper_chat_people(date, text) to authenticated;
