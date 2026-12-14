-- Upvotes in the Photo Hub itself (Kai, 14 Dec 2026: "Have just the general
-- photo hub be able to do the voting, not a special page", "You should just be
-- able to upvote photos", supervotes "count as 3 votes but you're limited to 5
-- per year of photos", "Take away the favourites options", and against
-- clearing the browser: caps per connection + a device fingerprint).
--
-- Replaces 0316's per-year votes (no votes had been cast): every community
-- photo can be upvoted at any time. People with an account vote from the
-- Photo Hub; anyone else through the community's permanent link
-- /vote/<teams.photo_vote_token> (shareable photos only: not removed, not
-- "not for promo").

drop function if exists public.create_photo_vote(uuid, int, text);
drop function if exists public.team_photo_votes(uuid);
drop function if exists public.photo_vote_results(uuid);
drop function if exists public.update_photo_vote(uuid, text, timestamptz, boolean);
drop function if exists public.set_photo_vote_excluded(uuid, uuid, boolean);
drop function if exists public.photo_vote_info(text, text);
drop function if exists public.photo_vote_path(text, uuid, boolean);
drop function if exists public.cast_photo_vote(text, uuid, text, boolean);
drop function if exists private.photo_vote_photos(photo_votes);
drop function if exists private.live_photo_vote(text);
drop table if exists photo_vote_hits;
drop table if exists photo_vote_ballots;
drop table if exists photo_vote_excluded;
drop table if exists photo_votes;

alter table teams add column if not exists photo_vote_token text unique;

-- One row per voter per photo. voter = 'u:<user id>' for accounts, else the
-- browser's own random id. fp = device fingerprint (no account), ip_hash =
-- md5(connection + team). super = counts as 3. year = the photo's year, for
-- the 5 supervotes a year.
create table if not exists photo_upvotes (
  photo_id uuid not null references event_photos(id) on delete cascade,
  voter text not null,
  team_id uuid not null references teams(id) on delete cascade,
  super boolean not null default false,
  year int,
  fp text,
  ip_hash text,
  created_at timestamptz not null default now(),
  primary key (photo_id, voter)
);
alter table photo_upvotes enable row level security;
create index if not exists photo_upvotes_team on photo_upvotes (team_id, voter, year);
create index if not exists photo_upvotes_fp on photo_upvotes (team_id, fp, year);
create index if not exists photo_upvotes_ip on photo_upvotes (team_id, ip_hash, year);

create table if not exists photo_upvote_hits (
  team_id uuid not null,
  ip_hash text not null,
  at timestamptz not null default now()
);
alter table photo_upvote_hits enable row level security;
create index if not exists photo_upvote_hits_ip on photo_upvote_hits (team_id, ip_hash, at);

revoke all on photo_upvotes, photo_upvote_hits from anon, authenticated;

-- A photo anyone with the link may see.
create or replace function private.photo_shareable(p event_photos)
returns boolean
language sql stable
as $$ select p.archived_at is null and not coalesce(p.no_promo, false) $$;

create or replace function private.photo_link_team(p_token text)
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from teams
   where p_token ~ '^[0-9a-f]{32}$' and photo_vote_token = p_token;
$$;

-- Storage: lets the anonymous image route sign shareable photos of
-- communities that have a link.
create or replace function public.photo_vote_path_ok(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from event_photos p join teams t on t.id = p.team_id
     where (p.path = p_name or p.thumb_path = p_name)
       and t.photo_vote_token is not null and private.photo_shareable(p));
$$;
drop policy if exists "photo vote read" on storage.objects;
create policy "photo vote read" on storage.objects for select to anon
  using (bucket_id = 'event-photos' and public.photo_vote_path_ok(name));

-- The community's link (Core Team and up). p_new = make a new one, so the
-- old link stops working.
create or replace function public.photo_vote_link(p_team_id uuid, p_new boolean default false)
returns text
language plpgsql security definer set search_path = public
as $$
declare v text;
begin
  if not private.is_team_core(p_team_id) then return null; end if;
  select photo_vote_token into v from teams where id = p_team_id;
  if v is null or p_new then
    v := encode(extensions.gen_random_bytes(16), 'hex');
    update teams set photo_vote_token = v where id = p_team_id;
  end if;
  return v;
end $$;

-- Counts for the Photo Hub: per photo votes (supervotes count 3), upvotes,
-- supervotes, and what this person picked; plus their supervotes used per
-- photo year.
create or replace function public.team_photo_upvotes(p_team_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when not (private.is_team_core(p_team_id) or private.is_team_member(p_team_id)) then null
  else jsonb_build_object(
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', photo_id, 'votes', votes, 'ups', ups, 'supers', supers, 'mine', mine))
        from (select photo_id,
                     sum(case when super then 3 else 1 end)::int votes,
                     count(*) filter (where not super)::int ups,
                     count(*) filter (where super)::int supers,
                     max(case when voter = 'u:' || auth.uid() then (case when super then 'super' else 'up' end) end) mine
                from photo_upvotes where team_id = p_team_id group by photo_id) s), '[]'::jsonb),
    'supers_used', coalesce((
      select jsonb_object_agg(coalesce(year, 0)::text, n)
        from (select year, count(*)::int n from photo_upvotes
               where team_id = p_team_id and voter = 'u:' || auth.uid() and super
               group by year) y), '{}'::jsonb))
  end;
$$;

-- Signed-in vote: p_state 'up' | 'super' | 'none'.
create or replace function public.set_photo_upvote(p_photo_id uuid, p_state text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p event_photos;
  v_voter text := 'u:' || auth.uid();
  v_year int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  select * into p from event_photos where id = p_photo_id;
  if p.id is null or p.archived_at is not null
     or not (private.is_team_core(p.team_id) or private.is_team_member(p.team_id)) then
    return jsonb_build_object('ok', false, 'error', 'photo');
  end if;
  v_year := private.photo_year(p);
  if p_state = 'none' then
    delete from photo_upvotes where photo_id = p.id and voter = v_voter;
  elsif p_state in ('up', 'super') then
    if p_state = 'super' and (select count(*) from photo_upvotes
         where team_id = p.team_id and voter = v_voter and super and year is not distinct from v_year
           and photo_id <> p.id) >= 5 then
      return jsonb_build_object('ok', false, 'error', 'supers');
    end if;
    insert into photo_upvotes (photo_id, voter, team_id, super, year)
    values (p.id, v_voter, p.team_id, p_state = 'super', v_year)
    on conflict (photo_id, voter) do update set super = excluded.super, year = excluded.year;
  else
    return jsonb_build_object('ok', false, 'error', 'state');
  end if;
  return jsonb_build_object('ok', true, 'mine', nullif(p_state, 'none'));
end $$;

-- Anyone with the link: the community and its shareable photos (no counts),
-- what this browser/device picked, supervotes used per year.
create or replace function public.photo_vote_info(p_token text, p_voter text, p_fp text default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_team uuid := private.photo_link_team(p_token);
begin
  if v_team is null then return null; end if;
  return jsonb_build_object(
    'community', (select name from teams where id = v_team),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'width', p.width, 'height', p.height, 'caption', p.caption,
        'event', e.title, 'date', coalesce(e.starts_at, p.created_at),
        'year', private.photo_year(p),
        'v', left(md5(coalesce(p.thumb_path, p.path)), 8),
        'mine', (select case when u.super then 'super' else 'up' end from photo_upvotes u
                  where u.photo_id = p.id and u.voter = p_voter)
      ) order by coalesce(e.starts_at, p.created_at), p.created_at), '[]'::jsonb)
      from event_photos p left join events e on e.id = p.event_id
     where p.team_id = v_team and private.photo_shareable(p)),
    'supers_used', coalesce((
      select jsonb_object_agg(coalesce(year, 0)::text, n)
        from (select year, count(*)::int n from photo_upvotes
               where team_id = v_team and voter = p_voter and super
               group by year) y), '{}'::jsonb));
end $$;

-- The image route: storage path of one shareable photo.
create or replace function public.photo_vote_path(p_token text, p_photo_id uuid, p_full boolean)
returns text
language sql stable security definer set search_path = public
as $$
  select case when p_full then p.path else coalesce(p.thumb_path, p.path) end
    from event_photos p
   where p.id = p_photo_id and p.team_id = private.photo_link_team(p_token)
     and private.photo_shareable(p);
$$;

-- Anyone with the link votes. Limits so clearing the browser or a second
-- browser doesn't give many more votes:
--   a photo: 2 votes per device fingerprint (identical phones look the same,
--            so one spare), 15 per connection;
--   supervotes a year: 5 per browser, 10 per device, 25 per connection;
--   600 changes an hour per connection.
create or replace function public.cast_photo_vote(p_token text, p_photo_id uuid, p_voter text, p_state text, p_fp text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_team uuid := private.photo_link_team(p_token);
  p event_photos;
  v_ip text;
  v_hash text;
  v_fp text := case when p_fp ~ '^[0-9a-f]{16,64}$' then p_fp end;
  v_year int;
  v_had boolean;
begin
  if v_team is null then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_voter is null or p_voter !~ '^[0-9a-f]{16,64}$' then
    return jsonb_build_object('ok', false, 'error', 'voter');
  end if;
  select * into p from event_photos where id = p_photo_id and team_id = v_team;
  if p.id is null or not private.photo_shareable(p) then
    return jsonb_build_object('ok', false, 'error', 'photo');
  end if;
  v_year := private.photo_year(p);
  v_ip := split_part(coalesce(
    nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for',
    nullif(current_setting('request.headers', true), '')::json->>'x-real-ip', ''), ',', 1);
  v_hash := case when trim(v_ip) = '' then null else md5(trim(v_ip) || ':' || v_team) end;

  if v_hash is not null then
    delete from photo_upvote_hits where at < now() - interval '1 day';
    if (select count(*) from photo_upvote_hits h
         where h.team_id = v_team and h.ip_hash = v_hash and h.at > now() - interval '1 hour') >= 600 then
      return jsonb_build_object('ok', false, 'error', 'slow');
    end if;
    insert into photo_upvote_hits (team_id, ip_hash) values (v_team, v_hash);
  end if;

  if p_state = 'none' then
    delete from photo_upvotes where photo_id = p.id and voter = p_voter;
    return jsonb_build_object('ok', true, 'mine', null);
  elsif p_state not in ('up', 'super') then
    return jsonb_build_object('ok', false, 'error', 'state');
  end if;

  v_had := exists (select 1 from photo_upvotes where photo_id = p.id and voter = p_voter);
  if not v_had then
    if v_fp is not null and (select count(*) from photo_upvotes
         where photo_id = p.id and fp = v_fp) >= 2 then
      return jsonb_build_object('ok', false, 'error', 'device');
    end if;
    if v_hash is not null and (select count(*) from photo_upvotes
         where photo_id = p.id and ip_hash = v_hash) >= 15 then
      return jsonb_build_object('ok', false, 'error', 'limit');
    end if;
  end if;
  if p_state = 'super' and not exists (select 1 from photo_upvotes
       where photo_id = p.id and voter = p_voter and super) then
    if (select count(*) from photo_upvotes where team_id = v_team and voter = p_voter
          and super and year is not distinct from v_year) >= 5 then
      return jsonb_build_object('ok', false, 'error', 'supers');
    end if;
    if v_fp is not null and (select count(*) from photo_upvotes where team_id = v_team and fp = v_fp
          and super and year is not distinct from v_year) >= 10 then
      return jsonb_build_object('ok', false, 'error', 'supers');
    end if;
    if v_hash is not null and (select count(*) from photo_upvotes where team_id = v_team and ip_hash = v_hash
          and super and year is not distinct from v_year) >= 25 then
      return jsonb_build_object('ok', false, 'error', 'supers');
    end if;
  end if;
  insert into photo_upvotes (photo_id, voter, team_id, super, year, fp, ip_hash)
  values (p.id, p_voter, v_team, p_state = 'super', v_year, v_fp, v_hash)
  on conflict (photo_id, voter) do update set super = excluded.super, year = excluded.year,
    fp = coalesce(excluded.fp, photo_upvotes.fp), ip_hash = coalesce(excluded.ip_hash, photo_upvotes.ip_hash);
  return jsonb_build_object('ok', true, 'mine', p_state);
end $$;

revoke all on function public.photo_vote_link(uuid, boolean) from public, anon;
revoke all on function public.team_photo_upvotes(uuid) from public, anon;
revoke all on function public.set_photo_upvote(uuid, text) from public, anon;
grant execute on function public.photo_vote_link(uuid, boolean) to authenticated;
grant execute on function public.team_photo_upvotes(uuid) to authenticated;
grant execute on function public.set_photo_upvote(uuid, text) to authenticated;
grant execute on function public.photo_vote_info(text, text, text) to anon, authenticated;
grant execute on function public.photo_vote_path(text, uuid, boolean) to anon, authenticated;
grant execute on function public.cast_photo_vote(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.photo_vote_path_ok(text) to anon, authenticated;
