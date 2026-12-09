-- Personal desk (Kai, 9 Dec 2026: "Make me a version of the my desk messages
-- and email for my personal accounts - no WTF branding", "And I'll select
-- which chats are personal").
--
-- The same desk, deployed a second time (Vercel project kai-desk,
-- NEXT_PUBLIC_DESK_MODE=personal). It signs in as a separate Supabase user
-- (Kai's personal Google account), so its email, calendar, replies, stars
-- and snoozes are that user's own rows and never mix with the Hub desk.
-- Chats come from the same Beeper on the same Mac: the helper also syncs
-- every chat to the personal user's own beeper link (beeper_extra_links),
-- and Kai sorts them there as Personal (stored as tag 'local') or Not
-- personal ('other'). A chat sorted on one desk drops out of the other's
-- "To sort" (beeper_cross_sort). Suggested replies can read the owner's
-- My voice examples.
--
-- The row in personal_desks is added by hand (the SQL file Kai pastes has
-- it), so no address is kept in the repository.

create table if not exists public.personal_desks (
  user_id uuid primary key references auth.users on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  url text not null,
  created_at timestamptz not null default now()
);
alter table public.personal_desks enable row level security;
-- No policies: read through the functions below.

create or replace function private.is_personal_desk()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from personal_desks where user_id = auth.uid());
$$;
create or replace function private.personal_owner()
returns uuid language sql stable security definer set search_path = public as $$
  select owner_id from personal_desks where user_id = auth.uid();
$$;
grant execute on function private.is_personal_desk() to authenticated;
grant execute on function private.personal_owner() to authenticated;

-- Who can use the desk and its chats: as before, plus personal desks.
create or replace function private.can_use_desk()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from organisers o
    where o.id = auth.uid()
      and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null)
  ) or exists (select 1 from personal_desks where user_id = auth.uid());
$$;
create or replace function private.can_use_beeper()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from organisers o
    where o.id = auth.uid()
      and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null)
  ) or exists (select 1 from personal_desks where user_id = auth.uid());
$$;

-- For the Edge Functions (desk-reply, desk-flag): may this person use the
-- desk, and is it a personal one (whose name to write as).
create or replace function public.desk_who()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'allowed', private.can_use_desk(),
    'personal', pd.user_id is not null,
    'name', o.name)
  from (select 1) x
  left join personal_desks pd on pd.user_id = auth.uid()
  left join organisers o on o.id = coalesce(pd.owner_id, auth.uid());
$$;
revoke all on function public.desk_who() from public, anon;
grant execute on function public.desk_who() to authenticated;

-- The service-role version for desk-flag (runs for every user).
create or replace function public.desk_who_for(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('personal', pd.user_id is not null, 'name', o.name)
  from (select 1) x
  left join personal_desks pd on pd.user_id = p_user
  left join organisers o on o.id = coalesce(pd.owner_id, p_user);
$$;
revoke all on function public.desk_who_for(uuid) from public, anon, authenticated;
grant execute on function public.desk_who_for(uuid) to service_role;

-- Login links that land on the Hub send a personal account on to its own
-- desk (AuthFromLink asks with the link's access token).
create or replace function public.my_personal_desk_url()
returns text language sql stable security definer set search_path = public as $$
  select url from personal_desks where user_id = auth.uid();
$$;
revoke all on function public.my_personal_desk_url() from public, anon;
grant execute on function public.my_personal_desk_url() to authenticated;

-- The Mac helper asks this with its own link code: the personal desks of
-- the same person, so it syncs Beeper to them too (made on first ask).
create or replace function public.beeper_extra_links(p_token text)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v text[] := '{}';
  r record;
  t text;
begin
  select user_id into v_owner from beeper_links where token = p_token;
  if v_owner is null then return v; end if;
  for r in
    select pd.user_id from personal_desks pd
    join auth.users u on u.id = pd.user_id
    where pd.owner_id = v_owner
  loop
    insert into beeper_links (user_id, token)
    values (r.user_id, encode(extensions.gen_random_bytes(24), 'hex'))
    on conflict (user_id) do nothing;
    select token into t from beeper_links where user_id = r.user_id;
    v := v || t;
  end loop;
  return v;
end $$;
revoke all on function public.beeper_extra_links(text) from public;
grant execute on function public.beeper_extra_links(text) to anon, authenticated;

-- Sorted on one desk = sorted on the other: a chat Kai calls Personal is
-- Not relevant on the Hub desk (if it wasn't sorted there yet), and a chat
-- he sorted into a WTF category is Not personal on the personal desk.
create or replace function private.beeper_cross_sort()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  select owner_id into v_owner from personal_desks where user_id = new.user_id;
  if tg_op = 'INSERT' then
    if v_owner is not null and new.tag is null and exists (
      select 1 from beeper_chats o
      where o.user_id = v_owner and o.chat_id = new.chat_id
        and o.tag in ('organiser', 'team', 'local')) then
      new.tag := 'other';
    end if;
    return new;
  end if;
  if new.tag is not distinct from old.tag then return new; end if;
  if v_owner is not null then
    if new.tag = 'local' then
      update beeper_chats set tag = 'other', preview = null, preview_mine = null
       where user_id = v_owner and chat_id = new.chat_id and tag is null;
    end if;
  elsif new.tag in ('organiser', 'team', 'local') then
    update beeper_chats c set tag = 'other', preview = null, preview_mine = null
      from personal_desks pd
     where pd.owner_id = new.user_id and c.user_id = pd.user_id
       and c.chat_id = new.chat_id and c.tag is null;
  end if;
  return new;
end $$;
drop trigger if exists beeper_cross_sort_ins on public.beeper_chats;
create trigger beeper_cross_sort_ins before insert on public.beeper_chats
  for each row execute function private.beeper_cross_sort();
drop trigger if exists beeper_cross_sort_upd on public.beeper_chats;
create trigger beeper_cross_sort_upd after update of tag on public.beeper_chats
  for each row execute function private.beeper_cross_sort();

-- Suggested replies on the personal desk learn from the same My voice
-- examples (read only; new ones are its own).
drop policy if exists "owner voice for personal desk" on public.desk_voice;
create policy "owner voice for personal desk" on public.desk_voice
  for select using (user_id = private.personal_owner());
do $$ begin
  if to_regclass('public.desk_voice_feedback') is not null then
    execute 'drop policy if exists "owner feedback for personal desk" on public.desk_voice_feedback';
    execute 'create policy "owner feedback for personal desk" on public.desk_voice_feedback for select using (user_id = private.personal_owner())';
  end if;
end $$;

-- Flagging: personal desks too, and only their Personal chats (not the
-- unsorted ones, which are mostly WTF chats).
create or replace function public.desk_flag_queue()
returns jsonb language sql stable security definer set search_path = public as $$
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
                and case when exists (select 1 from personal_desks pd where pd.user_id = l.user_id)
                         then c.tag = 'local'
                         else coalesce(c.tag, '') <> 'other' end
                and (f.chat_id is null
                     or (f.activity is distinct from c.last_activity
                         and f.flagged_at < now() - interval '20 minutes')
                     or (f.gist is null and f.flag <> 'read'))
              order by c.last_activity desc nulls last limit 40) c) as chats
    from desk_links l
    where (exists (select 1 from organisers o where o.id = l.user_id
                     and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null))
           or exists (select 1 from personal_desks pd where pd.user_id = l.user_id))
      and (l.flag_run_at is null or l.flag_run_at < now() - interval '3 minutes')
      and (l.flag_fail_at is null or l.flag_fail_at < now() - interval '30 minutes')
  ) q
  where jsonb_array_length(q.emails) > 0 or jsonb_array_length(q.chats) > 0;
$$;

-- A personal desk only takes email from its own account: the desk script
-- run from the work Gmail by mistake gets refused (0285's wrong-account
-- guard) instead of filling the personal desk with work email.
create or replace function private.personal_desk_home()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.home_account is null and exists (select 1 from personal_desks where user_id = new.user_id) then
    select lower(email) into new.home_account from auth.users where id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists personal_desk_home on public.desk_links;
create trigger personal_desk_home before insert or update on public.desk_links
  for each row execute function private.personal_desk_home();
