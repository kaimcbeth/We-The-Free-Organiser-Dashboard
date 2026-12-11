-- RSL panel on My Desk (Kai, 11 Dec 2026: "a specific little panel for the
-- 4 people I line manage - Ewan, Shova, Merita and Nathe (the RSLs)",
-- "a running thing of what they're up to pulled from their weekly standups
-- but also my notes I take manually with them", photos from the team page).
--
-- Private to the desk's owner: every table is own rows only (user_id =
-- auth.uid()), so an RSL opening their own desk never sees any of it.
--
-- Standups: they're posted in the staff Discord's #weekly-standup channel,
-- which already reaches the Hub through the owner's Beeper helper. A
-- trigger copies each standup from beeper_messages into desk_rsl_entries
-- (beeper_messages only keeps recent messages; the copy is kept). The
-- channel is sorted as a team chat so the helper keeps reading it, and 35
-- days of history are asked for once.

create table if not exists public.desk_rsls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  role text,                      -- "Regional Support Lead: UK"
  region_ids uuid[] not null default '{}',
  photo_url text,
  discord_name text,              -- start of their name in #weekly-standup
  dm_chat_id text,                -- their direct chat (for "gone quiet")
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists desk_rsls_user on public.desk_rsls (user_id);

create table if not exists public.desk_rsl_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  rsl_id uuid not null references public.desk_rsls on delete cascade,
  kind text not null check (kind in ('standup', 'note', 'one_to_one')),
  body text not null check (length(body) <= 20000),
  spoken boolean not null default false,
  source_ref text,                -- beeper message id for standups
  at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create unique index if not exists desk_rsl_entries_ref
  on public.desk_rsl_entries (user_id, source_ref) where source_ref is not null;
create index if not exists desk_rsl_entries_rsl on public.desk_rsl_entries (rsl_id, at desc);

create table if not exists public.desk_rsl_loops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  rsl_id uuid not null references public.desk_rsls on delete cascade,
  text text not null check (length(text) <= 500),
  owner text not null default 'them' check (owner in ('them', 'me')),
  origin text not null default 'manual' check (origin in ('manual', 'lana')),
  entry_id uuid references public.desk_rsl_entries on delete set null,
  done_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists desk_rsl_loops_rsl on public.desk_rsl_loops (rsl_id);

-- Lana's read of each person: current focus, wins, 1:1 prep.
create table if not exists public.desk_rsl_briefs (
  rsl_id uuid primary key references public.desk_rsls on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  focus text,
  mood text,
  wins jsonb not null default '[]',
  prep jsonb not null default '{}',
  based_on timestamptz,           -- newest entry it had read
  updated_at timestamptz not null default now()
);

create table if not exists public.desk_rsl_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  standup_chat_id text
);

do $$
declare t text;
begin
  foreach t in array array['desk_rsls', 'desk_rsl_entries', 'desk_rsl_loops', 'desk_rsl_briefs', 'desk_rsl_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                      using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Discord message HTML → plain text.
create or replace function private.rsl_plain(p text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(
           replace(replace(replace(replace(replace(replace(
             regexp_replace(
               regexp_replace(
                 regexp_replace(
                 regexp_replace(coalesce(p, ''), '<img[^>]*alt="([^"]*)"[^>]*>', '', 'gi'),
                 '<br\s*/?>\s*', E'\n', 'gi'),
                 '</p>\s*', E'\n\n', 'gi'),
               '<[^>]+>', '', 'g'),
             '&amp;', '&'), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&nbsp;', ' '),
           E'\n{3,}', E'\n\n', 'g'));
$$;

-- Copy a standup into the panel (insert, or the body filled in later / edited).
create or replace function private.rsl_capture_standup()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_body text;
begin
  if new.body is null or new.is_mine then return new; end if;
  if not exists (select 1 from desk_rsl_settings s
                  where s.user_id = new.user_id and s.standup_chat_id = new.chat_id) then
    return new;
  end if;
  v_body := private.rsl_plain(new.body);
  if length(v_body) < 60 then return new; end if;   -- "X joined the chat" etc.
  select * into r from desk_rsls d
   where d.user_id = new.user_id and d.archived_at is null and d.discord_name <> ''
     and new.sender_name ~* ('^\s*(' || d.discord_name || ')\M')
   order by length(d.discord_name) desc limit 1;
  if r.id is null then return new; end if;
  insert into desk_rsl_entries (user_id, rsl_id, kind, body, source_ref, at)
  values (new.user_id, r.id, 'standup', left(v_body, 20000), new.message_id, coalesce(new.sent_at, now()))
  on conflict (user_id, source_ref) where source_ref is not null
  do update set body = excluded.body, edited_at = case when desk_rsl_entries.body <> excluded.body then now() end;
  return new;
end $$;

drop trigger if exists rsl_capture_standup on public.beeper_messages;
create trigger rsl_capture_standup
  after insert or update of body on public.beeper_messages
  for each row execute function private.rsl_capture_standup();

-- First open of the panel: the four RSLs (from activism.wtf/meet-the-team),
-- the standup channel, and any standups already synced.
create or replace function public.desk_rsl_setup()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_chat text; v_added int := 0;
begin
  if not private.can_use_desk() then raise exception 'not allowed'; end if;

  select chat_id into v_chat from beeper_chats
   where user_id = v_user and network = 'Discord' and title ilike '#weekly-standup%'
   order by last_activity desc nulls last limit 1;
  insert into desk_rsl_settings (user_id, standup_chat_id) values (v_user, v_chat)
  on conflict (user_id) do update set standup_chat_id = coalesce(desk_rsl_settings.standup_chat_id, excluded.standup_chat_id);
  select standup_chat_id into v_chat from desk_rsl_settings where user_id = v_user;

  if not exists (select 1 from desk_rsls where user_id = v_user) and private.is_global_staff() then
    insert into desk_rsls (user_id, name, role, region_ids, photo_url, discord_name, sort_order)
    select v_user, x.name, x.role,
           array(select id from regions where name = any (x.regions)),
           x.photo, x.discord, x.ord
      from (values
        ('Ewan', 'Regional Support Lead: UK', array['UK'],
         'https://getinvolved-prod.ams3.cdn.digitaloceanspaces.com/staff/01M4DY04N8D93EW3CVSWGEFV3J.jpg', 'Ewan', 1),
        ('Shova Bhujel', 'Regional Support Lead: Asia & Africa', array['Asia'],
         'https://getinvolved-prod.ams3.cdn.digitaloceanspaces.com/pages/01KXJH0KXMYS67790NGZXSVGG4.png', 'Shova', 2),
        ('Merita', 'Regional Support Lead: Europe', array['Europe'],
         'https://getinvolved-prod.ams3.cdn.digitaloceanspaces.com/staff/01M4905H53PM2QX8ZV0Y94686M.jpg', 'Merita|Mery', 3),
        ('Nathe Perrone', 'Regional Support Lead: The Americas', array['North America', 'Latin America'],
         'https://getinvolved-prod.ams3.cdn.digitaloceanspaces.com/staff/01M4FMHKHYD205S1H8YAVRWXYW.jpg', 'Nathe', 4)
      ) as x(name, role, regions, photo, discord, ord);
    get diagnostics v_added = row_count;
  end if;

  -- Their direct chats, by name.
  update desk_rsls d set dm_chat_id = c.chat_id
    from beeper_chats c
   where d.user_id = v_user and d.dm_chat_id is null and c.user_id = v_user
     and c.chat_type = 'single'
     and c.title ~* ('^\s*(' || split_part(d.discord_name, '|', 1) || ')')
     and c.network in ('Discord', 'WhatsApp', 'Facebook/Messenger');

  if v_chat is not null then
    -- Keep reading the channel, and fetch the last 35 days once.
    update beeper_chats
       set tag = coalesce(tag, 'team'),
           history_want = case when exists (select 1 from desk_rsl_entries e where e.user_id = v_user and e.kind = 'standup')
                               then history_want else now() - interval '35 days' end,
           open_at = now()
     where user_id = v_user and chat_id = v_chat;
    -- Standups already here.
    update beeper_messages set body = body
     where user_id = v_user and chat_id = v_chat and body is not null and not is_mine;
  end if;

  return jsonb_build_object('added', v_added, 'standup_chat', v_chat is not null);
end $$;
revoke all on function public.desk_rsl_setup() from public, anon;
grant execute on function public.desk_rsl_setup() to authenticated;

-- Big events coming up in their regions (special events, Movie Challenges,
-- demonstrations), next p_days days.
create or replace function public.desk_rsl_events(p_regions uuid[], p_days int default 21)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when private.can_use_desk() and private.is_global_staff() then
    coalesce(jsonb_agg(jsonb_build_object(
      'region', x.region, 'team', x.team, 'title', x.title, 'starts_at', x.starts_at,
      'kind', x.ekind, 'special', x.special) order by x.starts_at), '[]'::jsonb) end
  from (
    select distinct on (e.id) r.id as region, t.name as team, e.title, e.starts_at,
           public.event_kind(et.name, e.title) as ekind, e.special_event_id is not null as special
      from regions r
      join teams t on private.team_in_region(t.id, r.id)
      join events e on e.team_id = t.id
      left join event_types et on et.id = e.event_type_id
     where r.id = any (p_regions)
       and not coalesce(t.is_example, false) and not coalesce(t.is_practice, false)
       and e.starts_at >= now() and e.starts_at < now() + make_interval(days => least(greatest(p_days, 1), 60))
       and (e.special_event_id is not null
            or public.event_kind(et.name, e.title) in ('movie_challenge', 'demonstration'))
  ) x;
$$;
revoke all on function public.desk_rsl_events(uuid[], int) from public, anon;
grant execute on function public.desk_rsl_events(uuid[], int) to authenticated;
