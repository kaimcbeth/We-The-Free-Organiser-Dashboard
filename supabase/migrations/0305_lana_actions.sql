-- (0297, never applied: folded in here.) My Desk assistant answers questions about people (Kai, 8 Dec 2026:
-- "Someone has made a wtf organiser application but I think keeps
-- cancelling, I want the AI assistant to be able to answer"). The Hub only
-- keeps unread email, so the assistant asks the desk script to search all
-- of Gmail (and the calendar's last 6 months) through this queue. The
-- script (2026-12-08b+) takes waiting searches every minute and posts the
-- results back; the desk shows the first answer straight away and a
-- better one when the search comes back.
create table if not exists public.desk_lookups (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  query text not null check (length(query) between 1 and 300),
  status text not null default 'waiting' check (status in ('waiting','taken','done','error')),
  results jsonb,
  error text,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  done_at timestamptz
);
create index if not exists desk_lookups_user on public.desk_lookups (user_id, created_at desc);
alter table public.desk_lookups enable row level security;
drop policy if exists "own desk lookups" on public.desk_lookups;
create policy "own desk lookups" on public.desk_lookups
  for select using (user_id = auth.uid());
drop policy if exists "add own desk lookups" on public.desk_lookups;
create policy "add own desk lookups" on public.desk_lookups
  for insert with check (user_id = auth.uid());

-- The script takes up to 3 waiting searches (made in the last 10 minutes).
create or replace function public.desk_lookup_take(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v jsonb;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  with picked as (
    select id from desk_lookups
     where user_id = v_user and status = 'waiting'
       and created_at > now() - interval '10 minutes'
     order by created_at limit 3
     for update skip locked
  ), done as (
    update desk_lookups l set status = 'taken', taken_at = now()
      from picked where l.id = picked.id
    returning l.id, l.query
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'query', query)), '[]'::jsonb)
    into v from done;
  return v;
end $$;

-- p_results: [{id, emails: [...], events: [...]}] or {id, error}.
create or replace function public.desk_lookup_done(p_token text, p_results jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_user uuid; r jsonb; n int := 0;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]')) loop
    update desk_lookups
       set status = case when r ? 'error' then 'error' else 'done' end,
           error = left(r->>'error', 300),
           results = case when r ? 'error' then null else r - 'id' end,
           done_at = now()
     where id = (r->>'id')::bigint and user_id = v_user;
    n := n + 1;
  end loop;
  -- Old searches are only needed for a moment.
  delete from desk_lookups where user_id = v_user and created_at < now() - interval '2 days';
  return n;
end $$;
revoke all on function public.desk_lookup_take(text) from public;
revoke all on function public.desk_lookup_done(text, jsonb) from public;
grant execute on function public.desk_lookup_take(text) to anon, authenticated;
grant execute on function public.desk_lookup_done(text, jsonb) to anon, authenticated;

-- Lana does things (Kai, 9 Dec 2026: "Need lana to be able to do these
-- things": "Message Matt Pastro saying a call tomorrow afternoon would work
-- great and send him a calendar invite for 5pm tomorrow"). Both only after
-- the person presses Send on Lana's card.

-- 1. A chat message through Beeper to any of the person's chats (not only
-- the sorted ones beeper_send allows). An unsorted chat is opened for reading
-- for a day so the reply shows up.
create or replace function public.lana_send_chat(p_chat text, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not private.can_use_beeper() then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 4000 then raise exception 'empty message'; end if;
  if not exists (select 1 from beeper_chats where user_id = auth.uid() and chat_id = p_chat) then
    raise exception 'unknown chat';
  end if;
  if (select count(*) from beeper_outbox where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many messages this hour';
  end if;
  update beeper_chats set peek_at = now(), messages_synced_at = null
   where user_id = auth.uid() and chat_id = p_chat and tag is null;
  insert into beeper_outbox (user_id, chat_id, body) values (auth.uid(), p_chat, trim(p_body)) returning id into v;
  return v;
end $$;
revoke all on function public.lana_send_chat(text, text) from public, anon;
grant execute on function public.lana_send_chat(text, text) to authenticated;

-- 2. Calendar events (with invites) made in the person's own Google
-- Calendar by the desk script (2026-12-09a+), which takes them every minute.
create table if not exists public.desk_calendar_out (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  title text not null check (length(title) between 1 and 300),
  starts_at timestamptz,
  ends_at timestamptz,
  all_day date,
  tz text not null default 'Australia/Sydney',
  guests text[] not null default '{}',
  location text,
  details text,
  status text not null default 'waiting' check (status in ('waiting','taken','done','error')),
  error text,
  event_url text,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  done_at timestamptz,
  check (all_day is not null or (starts_at is not null and ends_at > starts_at))
);
create index if not exists desk_calendar_out_user on public.desk_calendar_out (user_id, created_at desc);
alter table public.desk_calendar_out enable row level security;
drop policy if exists "own desk calendar out" on public.desk_calendar_out;
create policy "own desk calendar out" on public.desk_calendar_out
  for select using (user_id = auth.uid());

-- p_start null = all day. Times are local to p_tz.
create or replace function public.desk_calendar_add(
  p_title text, p_date date, p_start time, p_minutes int, p_tz text,
  p_guests text[], p_location text, p_details text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; g text; v_start timestamptz;
begin
  if not private.can_use_desk() then raise exception 'not allowed'; end if;
  if p_tz is null or not exists (select 1 from pg_timezone_names where name = p_tz) then
    raise exception 'unknown time zone';
  end if;
  foreach g in array coalesce(p_guests, '{}') loop
    if g !~* '^[^@\s<>,;]+@[^@\s<>,;]+\.[a-z]{2,}$' then raise exception 'not an email: %', g; end if;
  end loop;
  if coalesce(array_length(p_guests, 1), 0) > 30 then raise exception 'too many guests'; end if;
  if (select count(*) from desk_calendar_out where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too many events this hour';
  end if;
  if p_start is not null then
    v_start := (p_date + p_start) at time zone p_tz;
  end if;
  insert into desk_calendar_out (title, starts_at, ends_at, all_day, tz, guests, location, details)
  values (left(trim(p_title), 300), v_start,
          case when v_start is null then null else v_start + make_interval(mins => greatest(5, least(coalesce(p_minutes, 30), 24 * 60))) end,
          case when v_start is null then p_date end, p_tz,
          coalesce((select array_agg(distinct lower(trim(x))) from unnest(p_guests) x), '{}'),
          nullif(left(trim(coalesce(p_location, '')), 500), ''), nullif(left(trim(coalesce(p_details, '')), 4000), ''))
  returning id into v;
  return v;
end $$;
revoke all on function public.desk_calendar_add(text, date, time, int, text, text[], text, text) from public, anon;
grant execute on function public.desk_calendar_add(text, date, time, int, text, text[], text, text) to authenticated;

create or replace function public.desk_calendar_take(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v jsonb;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  with picked as (
    select id from desk_calendar_out
     where user_id = v_user and status = 'waiting'
       and created_at > now() - interval '1 day'
     order by created_at limit 5
     for update skip locked
  ), done as (
    update desk_calendar_out c set status = 'taken', taken_at = now()
      from picked where c.id = picked.id
    returning c.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'title', title, 'start', starts_at, 'end', ends_at,
           'day', all_day, 'guests', to_jsonb(guests), 'location', location, 'details', details)), '[]'::jsonb)
    into v from done;
  return v;
end $$;

-- p_results: [{id, url}] or [{id, error}].
create or replace function public.desk_calendar_done(p_token text, p_results jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_user uuid; r jsonb; n int := 0;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]')) loop
    update desk_calendar_out
       set status = case when r ? 'error' then 'error' else 'done' end,
           error = left(r->>'error', 300),
           event_url = left(r->>'url', 500),
           done_at = now()
     where id = (r->>'id')::bigint and user_id = v_user;
    n := n + 1;
  end loop;
  delete from desk_calendar_out where user_id = v_user and created_at < now() - interval '30 days';
  return n;
end $$;
revoke all on function public.desk_calendar_take(text) from public;
revoke all on function public.desk_calendar_done(text, jsonb) from public;
grant execute on function public.desk_calendar_take(text) to anon, authenticated;
grant execute on function public.desk_calendar_done(text, jsonb) to anon, authenticated;
