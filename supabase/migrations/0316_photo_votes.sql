-- Best photos of the year vote (Kai, 14 Dec 2026: "Have a way for people
-- without accounts (anyone with the link) to upvote photos. We're doing a
-- best photos of the year").
--
-- An organiser starts a vote for a year; the link /vote/<token> shows every
-- Photo Hub photo from that year (not removed, not "not for promo", not left
-- out by hand). Anyone can upvote as many photos as they like, once each.
-- Light abuse protection: one vote per photo per browser (random voter id the
-- page keeps), at most 15 votes for one photo from one internet address
-- (a shared wifi at an event still works) and 600 vote changes an hour from
-- one address. Counts are only shown to organisers.

create table if not exists photo_votes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  token text not null unique,
  title text not null,
  year int not null,
  closes_at timestamptz,
  stopped_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table photo_votes enable row level security;

create table if not exists photo_vote_excluded (
  vote_id uuid not null references photo_votes(id) on delete cascade,
  photo_id uuid not null references event_photos(id) on delete cascade,
  primary key (vote_id, photo_id)
);
alter table photo_vote_excluded enable row level security;

create table if not exists photo_vote_ballots (
  vote_id uuid not null references photo_votes(id) on delete cascade,
  photo_id uuid not null references event_photos(id) on delete cascade,
  voter text not null,
  ip_hash text,
  created_at timestamptz not null default now(),
  primary key (vote_id, photo_id, voter)
);
create index if not exists photo_vote_ballots_ip on photo_vote_ballots (vote_id, ip_hash, photo_id);
alter table photo_vote_ballots enable row level security;

-- Every change, for the hourly limit (kept small: tidied after a day).
create table if not exists photo_vote_hits (
  vote_id uuid not null references photo_votes(id) on delete cascade,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists photo_vote_hits_ip on photo_vote_hits (vote_id, ip_hash, at);
alter table photo_vote_hits enable row level security;
-- RLS on, no policies: everything goes through the functions below.

-- The year a Photo Hub photo belongs to: its event's (community time), else
-- the hand-set year, else when it was uploaded.
create or replace function private.photo_year(p_photo event_photos)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select extract(year from e.starts_at at time zone coalesce(t.timezone, 'UTC'))::int
       from events e join teams t on t.id = e.team_id where e.id = p_photo.event_id),
    p_photo.taken_year,
    (select extract(year from p_photo.created_at at time zone coalesce(t.timezone, 'UTC'))::int
       from teams t where t.id = p_photo.team_id));
$$;

-- The photos in a vote.
create or replace function private.photo_vote_photos(p_vote photo_votes)
returns setof event_photos
language sql stable security definer set search_path = public
as $$
  select p.* from event_photos p
   where p.team_id = p_vote.team_id
     and p.archived_at is null
     and not coalesce(p.no_promo, false)
     and private.photo_year(p) = p_vote.year
     and not exists (select 1 from photo_vote_excluded x where x.vote_id = p_vote.id and x.photo_id = p.id);
$$;

create or replace function private.live_photo_vote(p_token text)
returns photo_votes
language sql stable security definer set search_path = public
as $$
  select * from photo_votes
   where token = p_token and stopped_at is null
     and (closes_at is null or closes_at > now());
$$;

-- Lets the public page sign links to a live vote's photos (thumbs + full).
create or replace function public.photo_vote_path_ok(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from photo_votes v
      join event_photos p on p.team_id = v.team_id and (p.path = p_name or p.thumb_path = p_name)
     where v.stopped_at is null and (v.closes_at is null or v.closes_at > now())
       and p.archived_at is null and not coalesce(p.no_promo, false)
       and private.photo_year(p) = v.year
       and not exists (select 1 from photo_vote_excluded x where x.vote_id = v.id and x.photo_id = p.id));
$$;
grant execute on function public.photo_vote_path_ok(text) to anon, authenticated;

drop policy if exists "photo vote read" on storage.objects;
create policy "photo vote read" on storage.objects for select to anon
  using (bucket_id = 'event-photos' and public.photo_vote_path_ok(name));

-- Organisers: start a vote (or get the live one for that year).
create or replace function public.create_photo_vote(p_team_id uuid, p_year int, p_title text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_token text;
begin
  if not private.is_team_organiser(p_team_id) then return null; end if;
  select token into v_token from photo_votes
   where team_id = p_team_id and year = p_year and stopped_at is null
     and (closes_at is null or closes_at > now())
   order by created_at desc limit 1;
  if v_token is not null then return v_token; end if;
  v_token := encode(extensions.gen_random_bytes(12), 'hex');
  insert into photo_votes (team_id, token, title, year, created_by)
  values (p_team_id, v_token,
          coalesce(nullif(trim(left(p_title, 80)), ''), 'Best photos of ' || p_year),
          p_year, auth.uid());
  return v_token;
end $$;

-- Organisers: their community's votes with totals.
create or replace function public.team_photo_votes(p_team_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when not private.is_team_organiser(p_team_id) then '[]'::jsonb else
    coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id, 'token', v.token, 'title', v.title, 'year', v.year,
      'closes_at', v.closes_at, 'stopped_at', v.stopped_at, 'created_at', v.created_at,
      'open', v.stopped_at is null and (v.closes_at is null or v.closes_at > now()),
      'votes', (select count(*) from photo_vote_ballots b where b.vote_id = v.id),
      'voters', (select count(distinct voter) from photo_vote_ballots b where b.vote_id = v.id)
    ) order by v.created_at desc), '[]'::jsonb) end
  from photo_votes v where v.team_id = p_team_id;
$$;

-- Organisers: every photo in the vote (and the ones left out), most votes first.
create or replace function public.photo_vote_results(p_vote_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v photo_votes;
begin
  select * into v from photo_votes where id = p_vote_id;
  if v.id is null or not private.is_team_organiser(v.team_id) then return null; end if;
  return (
    select coalesce(jsonb_agg(r order by (r->>'out')::boolean, (r->>'votes')::int desc, r->>'date'), '[]'::jsonb)
    from (
      select jsonb_build_object(
        'id', p.id, 'path', p.path, 'thumb_path', p.thumb_path,
        'width', p.width, 'height', p.height, 'caption', p.caption,
        'event', e.title, 'date', coalesce(e.starts_at, p.created_at),
        'out', x.photo_id is not null,
        'votes', (select count(*) from photo_vote_ballots b where b.vote_id = v.id and b.photo_id = p.id)
      ) r
      from event_photos p
      left join events e on e.id = p.event_id
      left join photo_vote_excluded x on x.vote_id = v.id and x.photo_id = p.id
      where p.team_id = v.team_id and p.archived_at is null and not coalesce(p.no_promo, false)
        and private.photo_year(p) = v.year
    ) s
  );
end $$;

-- Organisers: rename, set a closing time, stop or reopen.
create or replace function public.update_photo_vote(p_vote_id uuid, p_title text, p_closes_at timestamptz, p_stopped boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v photo_votes;
begin
  select * into v from photo_votes where id = p_vote_id;
  if v.id is null or not private.is_team_organiser(v.team_id) then return false; end if;
  update photo_votes set
    title = coalesce(nullif(trim(left(p_title, 80)), ''), title),
    closes_at = p_closes_at,
    stopped_at = case when p_stopped then coalesce(stopped_at, now()) else null end
   where id = p_vote_id;
  return true;
end $$;

-- Organisers: leave a photo out of the vote (or put it back).
create or replace function public.set_photo_vote_excluded(p_vote_id uuid, p_photo_id uuid, p_out boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v photo_votes;
begin
  select * into v from photo_votes where id = p_vote_id;
  if v.id is null or not private.is_team_organiser(v.team_id) then return false; end if;
  if p_out then
    insert into photo_vote_excluded (vote_id, photo_id) values (p_vote_id, p_photo_id) on conflict do nothing;
  else
    delete from photo_vote_excluded where vote_id = p_vote_id and photo_id = p_photo_id;
  end if;
  return true;
end $$;

-- Anyone with the link: the vote and its photos (no counts), plus which ones
-- this browser has voted for.
create or replace function public.photo_vote_info(p_token text, p_voter text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v photo_votes;
  v_any photo_votes;
begin
  select * into v_any from photo_votes where token = p_token;
  if v_any.id is null then return null; end if;
  v := private.live_photo_vote(p_token);
  return jsonb_build_object(
    'title', v_any.title, 'year', v_any.year,
    'community', (select name from teams where id = v_any.team_id),
    'open', v.id is not null,
    'closes_at', v_any.closes_at,
    'photos', case when v.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'width', p.width, 'height', p.height, 'caption', p.caption,
        'event', e.title, 'date', coalesce(e.starts_at, p.created_at),
        'v', left(md5(coalesce(p.thumb_path, p.path)), 8),
        'mine', exists (select 1 from photo_vote_ballots b where b.vote_id = v.id and b.photo_id = p.id and b.voter = p_voter)
      ) order by coalesce(e.starts_at, p.created_at), p.created_at), '[]'::jsonb)
      from private.photo_vote_photos(v) p left join events e on e.id = p.event_id) end);
end $$;

-- The image route: storage path of one photo in a live vote.
create or replace function public.photo_vote_path(p_token text, p_photo_id uuid, p_full boolean)
returns text
language sql stable security definer set search_path = public
as $$
  select case when p_full then p.path else coalesce(p.thumb_path, p.path) end
    from private.photo_vote_photos(private.live_photo_vote(p_token)) p
   where p.id = p_photo_id;
$$;

-- Anyone with the link: upvote (p_on true) or take the vote back.
create or replace function public.cast_photo_vote(p_token text, p_photo_id uuid, p_voter text, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v photo_votes;
  v_ip text;
  v_hash text;
begin
  v := private.live_photo_vote(p_token);
  if v.id is null then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_voter is null or length(p_voter) not between 16 and 64 then
    return jsonb_build_object('ok', false, 'error', 'voter');
  end if;
  if not exists (select 1 from private.photo_vote_photos(v) p where p.id = p_photo_id) then
    return jsonb_build_object('ok', false, 'error', 'photo');
  end if;
  v_ip := split_part(coalesce(
    nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for',
    nullif(current_setting('request.headers', true), '')::json->>'x-real-ip', ''), ',', 1);
  v_hash := case when trim(v_ip) = '' then null else md5(trim(v_ip) || ':' || v.token) end;

  if v_hash is not null then
    delete from photo_vote_hits where at < now() - interval '1 day';
    if (select count(*) from photo_vote_hits h
         where h.vote_id = v.id and h.ip_hash = v_hash and h.at > now() - interval '1 hour') >= 600 then
      return jsonb_build_object('ok', false, 'error', 'slow');
    end if;
    insert into photo_vote_hits (vote_id, ip_hash) values (v.id, v_hash);
  end if;

  if p_on then
    if v_hash is not null and (select count(*) from photo_vote_ballots b
         where b.vote_id = v.id and b.photo_id = p_photo_id and b.ip_hash = v_hash) >= 15 then
      return jsonb_build_object('ok', false, 'error', 'limit');
    end if;
    insert into photo_vote_ballots (vote_id, photo_id, voter, ip_hash)
    values (v.id, p_photo_id, p_voter, v_hash) on conflict do nothing;
  else
    delete from photo_vote_ballots where vote_id = v.id and photo_id = p_photo_id and voter = p_voter;
  end if;
  return jsonb_build_object('ok', true, 'mine', p_on);
end $$;

revoke all on function public.photo_vote_info(text, text) from public;
revoke all on function public.cast_photo_vote(text, uuid, text, boolean) from public;
revoke all on function public.photo_vote_path(text, uuid, boolean) from public;
grant execute on function public.photo_vote_info(text, text) to anon, authenticated;
grant execute on function public.cast_photo_vote(text, uuid, text, boolean) to anon, authenticated;
grant execute on function public.photo_vote_path(text, uuid, boolean) to anon, authenticated;
revoke all on function public.create_photo_vote(uuid, int, text) from public, anon;
revoke all on function public.team_photo_votes(uuid) from public, anon;
revoke all on function public.photo_vote_results(uuid) from public, anon;
revoke all on function public.update_photo_vote(uuid, text, timestamptz, boolean) from public, anon;
revoke all on function public.set_photo_vote_excluded(uuid, uuid, boolean) from public, anon;
grant execute on function public.create_photo_vote(uuid, int, text) to authenticated;
grant execute on function public.team_photo_votes(uuid) to authenticated;
grant execute on function public.photo_vote_results(uuid) to authenticated;
grant execute on function public.update_photo_vote(uuid, text, timestamptz, boolean) to authenticated;
grant execute on function public.set_photo_vote_excluded(uuid, uuid, boolean) to authenticated;
