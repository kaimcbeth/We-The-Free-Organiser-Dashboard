-- Photos from my phone (Kai, 8 Dec 2026: "make photos on my phone that I take
-- at the times an event is on automatically go in the hub", then "without
-- autosync … build it"). A small Android app (android/ in the repo) is linked
-- to one Hub account with a token. It asks for the time windows of that
-- person's events, and uploads camera photos taken inside one straight to the
-- event: event-photos/<team>/<event>/phone-<token>-<uuid>.jpg.
--
-- "Their events" = events of their own community (organisers.team_id /
-- organiser_team_id, people.team_id) plus any event they said Going to or
-- were checked in at. Window = 1 hour before the start to 1 hour after the end
-- (end = ends_at, else start + 3 hours). Events with no time are left out.

create table if not exists phone_sync_devices (
  token text primary key,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  stopped_at timestamptz,
  last_seen_at timestamptz,
  device_name text,
  app_version text,
  uploads int not null default 0
);
create index if not exists phone_sync_devices_user on phone_sync_devices (user_id);
alter table phone_sync_devices enable row level security;
-- No policies: everything goes through the functions below.

create table if not exists phone_sync_photos (
  user_id uuid not null,
  media_key text not null,
  photo_id uuid references event_photos(id) on delete set null,
  event_id uuid,
  taken_at timestamptz,
  added_at timestamptz not null default now(),
  primary key (user_id, media_key)
);
alter table phone_sync_photos enable row level security;

create or replace function private.live_phone(p_token text)
returns phone_sync_devices
language sql stable security definer set search_path = public
as $$
  select * from phone_sync_devices where token = p_token and stopped_at is null;
$$;

-- The person's events with their photo windows.
create or replace function private.phone_sync_events(p_user uuid, p_from timestamptz, p_to timestamptz)
returns table (event_id uuid, team_id uuid, title text, community text, starts_at timestamptz,
               win_from timestamptz, win_to timestamptz)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select o.team_id from organisers o where o.id = p_user and o.team_id is not null
    union select o.organiser_team_id from organisers o where o.id = p_user and o.organiser_team_id is not null
    union select p.team_id from people p where p.user_id = p_user and p.team_id is not null
  ), me as (
    select p.id from people p where p.user_id = p_user
  ), evs as (
    select e.* from events e
     where e.starts_at between p_from - interval '1 day' and p_to
       and not coalesce(e.time_unknown, false)
       and (e.team_id in (select team_id from mine)
            or exists (select 1 from attendance a where a.event_id = e.id and a.person_id in (select id from me))
            or exists (select 1 from event_rsvps r where r.event_id = e.id and r.status = 'going'
                         and r.person_id in (select id from me)))
  )
  select e.id, e.team_id, e.title, split_part(t.name, ',', 1),
         e.starts_at,
         e.starts_at - interval '1 hour',
         coalesce(e.ends_at, e.starts_at + interval '3 hours') + interval '1 hour'
    from evs e join teams t on t.id = e.team_id
   where coalesce(e.ends_at, e.starts_at + interval '3 hours') + interval '1 hour' >= p_from
     and e.starts_at - interval '1 hour' <= p_to;
$$;

-- In the Hub: link a phone (one at a time; a new link replaces the old one).
create or replace function public.create_phone_sync()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_token text;
begin
  if auth.uid() is null then return null; end if;
  update phone_sync_devices set stopped_at = now() where user_id = auth.uid() and stopped_at is null;
  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  insert into phone_sync_devices (token, user_id) values (v_token, auth.uid());
  return v_token;
end $$;

create or replace function public.stop_phone_sync()
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  update phone_sync_devices set stopped_at = now() where user_id = auth.uid() and stopped_at is null;
  return found;
end $$;

-- In the Hub: is a phone linked, when it last checked in, what it added lately.
create or replace function public.phone_sync_status()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'device', (select jsonb_build_object('token', d.token, 'created_at', d.created_at,
                                         'last_seen_at', d.last_seen_at, 'device_name', d.device_name,
                                         'app_version', d.app_version, 'uploads', d.uploads)
                 from phone_sync_devices d
                where d.user_id = auth.uid() and d.stopped_at is null
                order by d.created_at desc limit 1),
    'recent', coalesce((select jsonb_agg(r order by r.last desc) from (
                 select e.id, e.title, e.starts_at, count(*) photos, max(s.added_at) last
                   from phone_sync_photos s join events e on e.id = s.event_id
                  where s.user_id = auth.uid() and s.photo_id is not null
                    and s.added_at > now() - interval '30 days'
                  group by e.id, e.title, e.starts_at
                  order by max(s.added_at) desc limit 5) r), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('title', w.title, 'community', w.community,
                                                              'starts_at', w.starts_at) order by w.starts_at)
                            from (select * from private.phone_sync_events(auth.uid(), now(), now() + interval '7 days')
                                   order by starts_at limit 5) w), '[]'::jsonb))
  where auth.uid() is not null;
$$;

-- From the app: who it's linked to and the photo windows (last 30 days to
-- the next 3 days). Null when the link has been stopped.
create or replace function public.phone_sync_windows(p_token text, p_device text default null,
                                                     p_version text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v phone_sync_devices;
  v_name text;
begin
  v := private.live_phone(p_token);
  if v.token is null then return null; end if;
  update phone_sync_devices
     set last_seen_at = now(),
         device_name = coalesce(nullif(left(trim(p_device), 60), ''), device_name),
         app_version = coalesce(nullif(left(trim(p_version), 20), ''), app_version)
   where token = p_token;
  select coalesce(nullif(trim(p.first_name), ''), o.name) into v_name
    from organisers o full join people p on p.user_id = o.id
   where coalesce(o.id, p.user_id) = v.user_id limit 1;
  return jsonb_build_object(
    'name', v_name,
    'uploads', v.uploads,
    'windows', coalesce((select jsonb_agg(jsonb_build_object(
                  'event_id', w.event_id, 'team_id', w.team_id, 'title', w.title,
                  'community', w.community, 'starts_at', w.starts_at,
                  'from', w.win_from, 'to', w.win_to) order by w.starts_at)
                from private.phone_sync_events(v.user_id, now() - interval '30 days', now() + interval '3 days') w),
               '[]'::jsonb));
end $$;

-- From the app: which of these photos are already in (so a reinstall
-- doesn't upload them again).
create or replace function public.phone_sync_seen(p_token text, p_keys text[])
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(s.media_key), '{}')
    from phone_sync_photos s
   where s.user_id = (private.live_phone(p_token)).user_id
     and s.media_key = any (p_keys);
$$;

-- Storage: a file name made for a live phone link, in one of its person's events.
create or replace function public.phone_sync_path_ok(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_file text := split_part(p_name, '/', 3);
  v phone_sync_devices;
begin
  if split_part(p_name, '/', 4) <> '' or v_file !~ '^phone-[0-9a-f]{32}-[0-9a-f-]{36}\.jpg$' then
    return false;
  end if;
  v := private.live_phone(substr(v_file, 7, 32));
  if v.token is null then return false; end if;
  return exists (
    select 1 from private.phone_sync_events(v.user_id, now() - interval '30 days', now() + interval '3 days') w
     where w.team_id::text = split_part(p_name, '/', 1) and w.event_id::text = split_part(p_name, '/', 2));
end $$;

drop policy if exists "phone sync upload" on storage.objects;
create policy "phone sync upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'event-photos' and public.phone_sync_path_ok(name));

-- From the app, after the file is uploaded: add it to the event's photos.
-- Returns ok | dup | ended | bad | outside | missing.
create or replace function public.add_phone_photo(p_token text, p_path text, p_taken_at timestamptz,
                                                  p_width int, p_height int, p_media_key text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v phone_sync_devices;
  v_team uuid;
  v_event uuid;
  v_id uuid;
begin
  v := private.live_phone(p_token);
  if v.token is null then return 'ended'; end if;
  if coalesce(p_media_key, '') = '' or not public.phone_sync_path_ok(p_path)
     or substr(split_part(p_path, '/', 3), 7, 32) <> p_token then
    return 'bad';
  end if;
  if exists (select 1 from phone_sync_photos where user_id = v.user_id and media_key = p_media_key) then
    return 'dup';
  end if;
  v_team := split_part(p_path, '/', 1)::uuid;
  v_event := split_part(p_path, '/', 2)::uuid;
  if not exists (
    select 1 from private.phone_sync_events(v.user_id, p_taken_at, p_taken_at) w
     where w.event_id = v_event and p_taken_at between w.win_from and w.win_to) then
    return 'outside';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'event-photos' and name = p_path) then
    return 'missing';
  end if;
  insert into event_photos (team_id, event_id, path, width, height, uploaded_by)
  values (v_team, v_event, p_path, p_width, p_height, v.user_id)
  on conflict (path) do nothing
  returning id into v_id;
  insert into phone_sync_photos (user_id, media_key, photo_id, event_id, taken_at)
  values (v.user_id, left(p_media_key, 120), v_id, v_event, p_taken_at)
  on conflict do nothing;
  update phone_sync_devices set uploads = uploads + 1 where token = p_token;
  return 'ok';
end $$;

revoke all on function public.create_phone_sync(), public.stop_phone_sync(), public.phone_sync_status() from public, anon;
grant execute on function public.create_phone_sync(), public.stop_phone_sync(), public.phone_sync_status() to authenticated;
grant execute on function public.phone_sync_windows(text, text, text), public.phone_sync_seen(text, text[]),
  public.phone_sync_path_ok(text), public.add_phone_photo(text, text, timestamptz, int, int, text) to anon, authenticated;
revoke all on function private.phone_sync_events(uuid, timestamptz, timestamptz), private.live_phone(text) from public, anon, authenticated;
