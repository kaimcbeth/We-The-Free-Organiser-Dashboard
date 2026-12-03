-- My desk (Kai, 27 Nov 2026; plan in Project doc claude/my_desk_plan.md;
-- built 3 Dec 2026). Kai's own dashboard: unread kai@activism.wtf email and
-- the next 7 days of its Google Calendar (posted every 5 minutes by a Google
-- Apps Script he pastes into script.google.com), his unread Beeper chats, and
-- his actions. Claude flags the pressing emails and chats (Edge Function
-- desk-flag). Only God accounts can use it (Kai is the only one).

create table if not exists public.desk_links (
  user_id uuid primary key references auth.users on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  script_version text,
  account text, -- the Google account the script runs as
  last_error text
);
alter table public.desk_links enable row level security;
drop policy if exists "own desk link" on public.desk_links;
create policy "own desk link" on public.desk_links
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.desk_emails (
  user_id uuid not null references auth.users on delete cascade,
  msg_id text not null,
  thread_id text,
  from_name text,
  from_email text,
  subject text,
  snippet text,
  unread int not null default 1, -- unread messages in the thread
  received_at timestamptz not null,
  url text,
  flag text check (flag in ('pressing', 'not', 'dismissed')),
  flag_reason text,
  flagged_at timestamptz,
  first_seen_at timestamptz not null default now(),
  primary key (user_id, msg_id)
);
create index if not exists desk_emails_user_received
  on public.desk_emails (user_id, received_at desc);
alter table public.desk_emails enable row level security;
drop policy if exists "own desk emails" on public.desk_emails;
create policy "own desk emails" on public.desk_emails
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.desk_events (
  user_id uuid not null references auth.users on delete cascade,
  event_id text not null,
  title text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  location text,
  url text,
  primary key (user_id, event_id)
);
create index if not exists desk_events_user_start
  on public.desk_events (user_id, starts_at);
alter table public.desk_events enable row level security;
drop policy if exists "own desk events" on public.desk_events;
create policy "own desk events" on public.desk_events
  for select to authenticated using (user_id = auth.uid());

-- Claude's read of an unread Beeper chat, for the activity it looked at.
create table if not exists public.desk_chat_flags (
  user_id uuid not null references auth.users on delete cascade,
  chat_id text not null,
  activity timestamptz, -- beeper_chats.last_activity when assessed
  flag text not null check (flag in ('pressing', 'not', 'dismissed')),
  flag_reason text,
  flagged_at timestamptz not null default now(),
  primary key (user_id, chat_id)
);
alter table public.desk_chat_flags enable row level security;
drop policy if exists "own desk chat flags" on public.desk_chat_flags;
create policy "own desk chat flags" on public.desk_chat_flags
  for select to authenticated using (user_id = auth.uid());

create or replace function private.can_use_desk()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from organisers o where o.id = auth.uid() and o.access = 'god');
$$;

-- Make (or remake) the token the Apps Script uses. Returns it.
create or replace function public.desk_new_link()
returns text language plpgsql security definer set search_path = public as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.can_use_desk() then raise exception 'not allowed'; end if;
  insert into desk_links (user_id, token) values (auth.uid(), v)
  on conflict (user_id) do update
    set token = excluded.token, created_at = now(), last_seen_at = null, last_error = null;
  return v;
end $$;

-- Disconnect: forget the token and the synced email and calendar.
create or replace function public.desk_unlink()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from desk_emails where user_id = auth.uid();
  delete from desk_events where user_id = auth.uid();
  delete from desk_links where user_id = auth.uid();
end $$;

-- "Not pressing" on a flagged email or chat.
create or replace function public.desk_dismiss(p_kind text, p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'email' then
    update desk_emails set flag = 'dismissed'
    where user_id = auth.uid() and msg_id = p_id;
  elsif p_kind = 'chat' then
    update desk_chat_flags set flag = 'dismissed'
    where user_id = auth.uid() and chat_id = p_id;
  end if;
end $$;

-- What the Apps Script posts every 5 minutes (anon, checked by token):
-- p_emails = the unread inbox (newest unread message per thread), which
-- replaces what was there; p_events = the next 7 days of the calendar.
create or replace function public.desk_sync(
  p_token text, p_emails jsonb default '[]', p_events jsonb default '[]',
  p_version text default null, p_account text default null, p_error text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  v_new int;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;

  update desk_links set last_seen_at = now(), script_version = left(p_version, 40),
    account = left(p_account, 200), last_error = left(p_error, 500)
  where user_id = v_user;
  if p_error is not null then return jsonb_build_object('ok', true); end if;

  if jsonb_typeof(p_emails) = 'array' then
    with rows as (
      select e->>'id' as msg_id, left(e->>'thread', 200) as thread_id,
        left(e->>'fromName', 200) as from_name, left(e->>'fromEmail', 200) as from_email,
        left(e->>'subject', 300) as subject, left(e->>'snippet', 600) as snippet,
        greatest(1, coalesce((e->>'unread')::int, 1)) as unread,
        (e->>'at')::timestamptz as received_at, left(e->>'url', 400) as url
      from jsonb_array_elements(p_emails) with ordinality as x(e, n)
      where n <= 100 and e->>'id' is not null and e->>'at' is not null
    )
    insert into desk_emails (user_id, msg_id, thread_id, from_name, from_email,
      subject, snippet, unread, received_at, url)
    select v_user, msg_id, thread_id, from_name, from_email, subject, snippet,
      unread, received_at, url from rows
    on conflict (user_id, msg_id) do update set
      thread_id = excluded.thread_id, from_name = excluded.from_name,
      from_email = excluded.from_email, subject = excluded.subject,
      snippet = excluded.snippet, unread = excluded.unread,
      received_at = excluded.received_at, url = excluded.url;

    delete from desk_emails d
    where d.user_id = v_user
      and not exists (
        select 1 from jsonb_array_elements(p_emails) e where e->>'id' = d.msg_id
      );
  end if;

  if jsonb_typeof(p_events) = 'array' then
    delete from desk_events where user_id = v_user;
    insert into desk_events (user_id, event_id, title, starts_at, ends_at, all_day, location, url)
    select v_user, left(e->>'id', 300), left(coalesce(e->>'title', ''), 300),
      (e->>'start')::timestamptz, (e->>'end')::timestamptz,
      coalesce((e->>'allDay')::boolean, false), left(e->>'location', 300), left(e->>'url', 400)
    from jsonb_array_elements(p_events) with ordinality as x(e, n)
    where n <= 300 and e->>'id' is not null and e->>'start' is not null
    on conflict do nothing;
  end if;

  select count(*) into v_new from desk_emails where user_id = v_user and flag is null;
  if v_new > 0 then
    perform net.http_post(
      url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/desk-flag',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('user', v_user),
      timeout_milliseconds := 60000);
  end if;

  return jsonb_build_object('ok', true,
    'emails', (select count(*) from desk_emails where user_id = v_user),
    'events', (select count(*) from desk_events where user_id = v_user));
end $$;

-- For the desk-flag Edge Function (service role): people whose emails or
-- unread chats haven't been read by Claude yet.
create or replace function public.desk_flag_queue()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from (
    select l.user_id,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', e.msg_id, 'from', coalesce(e.from_name, e.from_email),
          'fromEmail', e.from_email, 'subject', e.subject,
          'snippet', e.snippet, 'at', e.received_at) order by e.received_at desc), '[]')
        from (select * from desk_emails e where e.user_id = l.user_id and e.flag is null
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
                and (f.chat_id is null or f.activity is distinct from c.last_activity)
              order by c.last_activity desc nulls last limit 40) c) as chats
    from desk_links l
    join organisers o on o.id = l.user_id and o.access = 'god'
  ) q
  where jsonb_array_length(q.emails) > 0 or jsonb_array_length(q.chats) > 0;
$$;

create or replace function public.desk_save_flags(p_user uuid, p_emails jsonb, p_chats jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  update desk_emails d set flag = case when (e->>'pressing')::boolean then 'pressing' else 'not' end,
    flag_reason = left(e->>'reason', 200), flagged_at = now()
  from jsonb_array_elements(coalesce(p_emails, '[]')) e
  where d.user_id = p_user and d.msg_id = e->>'id' and d.flag is null;

  insert into desk_chat_flags (user_id, chat_id, activity, flag, flag_reason, flagged_at)
  select p_user, c.chat_id, c.last_activity,
    case when (e->>'pressing')::boolean then 'pressing' else 'not' end,
    left(e->>'reason', 200), now()
  from jsonb_array_elements(coalesce(p_chats, '[]')) e
  join beeper_chats c on c.user_id = p_user and c.chat_id = e->>'id'
  on conflict (user_id, chat_id) do update set activity = excluded.activity,
    flag = case when desk_chat_flags.flag = 'dismissed'
                 and desk_chat_flags.activity is not distinct from excluded.activity
            then 'dismissed' else excluded.flag end,
    flag_reason = excluded.flag_reason, flagged_at = now();
end $$;

revoke all on function public.desk_new_link() from public, anon;
revoke all on function public.desk_unlink() from public, anon;
revoke all on function public.desk_dismiss(text, text) from public, anon;
grant execute on function public.desk_new_link() to authenticated;
grant execute on function public.desk_unlink() to authenticated;
grant execute on function public.desk_dismiss(text, text) to authenticated;
revoke all on function public.desk_sync(text, jsonb, jsonb, text, text, text) from public;
grant execute on function public.desk_sync(text, jsonb, jsonb, text, text, text) to anon, authenticated;
revoke all on function public.desk_flag_queue() from public, anon, authenticated;
revoke all on function public.desk_save_flags(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.desk_flag_queue() to service_role;
grant execute on function public.desk_save_flags(uuid, jsonb, jsonb) to service_role;
revoke all on function private.can_use_desk() from public, anon;
grant execute on function private.can_use_desk() to authenticated;

-- Backstop: new Beeper chats come in without a sync from the script.
select cron.unschedule('desk-flag') where exists (select 1 from cron.job where jobname = 'desk-flag');
select cron.schedule('desk-flag', '*/5 * * * *', $c$ select net.http_post(url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/desk-flag', headers := '{"Content-Type": "application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 60000) $c$);
