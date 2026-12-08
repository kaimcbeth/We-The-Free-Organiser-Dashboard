-- GST (Global Support Team) meetings on the Events tab for RSLs,
-- Community Managers and God (Kai, 8 Dec 2026: "Add GST meetings to my
-- events section for RSLs and community manager"). Listings only, like
-- organiser hangouts: no attendance or actions. God / CM add them.

create table if not exists public.gst_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'GST Meeting' check (length(title) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz,
  link text check (link is null or link ~ '^https://'),
  notes text check (notes is null or length(notes) <= 2000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists gst_meetings_starts_at on public.gst_meetings (starts_at);
alter table public.gst_meetings enable row level security;
-- No policies: everything goes through the functions below.

-- Meetings overlapping [p_from, p_to), for RSLs, CMs and God only.
create or replace function public.gst_meetings_between(p_from timestamptz, p_to timestamptz)
returns table (id uuid, title text, starts_at timestamptz, ends_at timestamptz, link text, notes text)
language sql stable security definer set search_path = public as $$
  select m.id, m.title, m.starts_at, m.ends_at, m.link, m.notes
  from gst_meetings m
  where private.is_regional_staff()
    and coalesce(m.ends_at, m.starts_at + interval '2 hours') >= p_from
    and m.starts_at < p_to
  order by m.starts_at;
$$;

-- Add (p_id null) or change a meeting. God / CM only. p_repeat_weeks > 0
-- with p_count > 1 adds a run of meetings that many weeks apart.
create or replace function public.save_gst_meeting(
  p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_link text, p_notes text, p_repeat_weeks int default 0, p_count int default 1)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  i int;
begin
  if not private.is_global_staff() then
    raise exception 'Only God or a Community Manager can add GST meetings';
  end if;
  if v_link is not null and v_link !~ '^https?://' then v_link := 'https://' || v_link; end if;
  if v_link like 'http://%' then v_link := 'https://' || substr(v_link, 8); end if;
  if p_id is not null then
    update gst_meetings set
      title = coalesce(nullif(btrim(p_title), ''), 'GST Meeting'),
      starts_at = p_starts_at, ends_at = p_ends_at, link = v_link,
      notes = nullif(btrim(coalesce(p_notes, '')), '')
    where id = p_id returning id into v_id;
    return v_id;
  end if;
  for i in 0 .. greatest(least(coalesce(p_count, 1), 52), 1) - 1 loop
    exit when i > 0 and coalesce(p_repeat_weeks, 0) <= 0;
    insert into gst_meetings (title, starts_at, ends_at, link, notes)
    values (
      coalesce(nullif(btrim(p_title), ''), 'GST Meeting'),
      p_starts_at + make_interval(weeks => i * coalesce(p_repeat_weeks, 0)),
      p_ends_at + make_interval(weeks => i * coalesce(p_repeat_weeks, 0)),
      v_link, nullif(btrim(coalesce(p_notes, '')), ''))
    returning id into v_id;
  end loop;
  return v_id;
end;
$$;

create or replace function public.delete_gst_meeting(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then
    raise exception 'Only God or a Community Manager can remove GST meetings';
  end if;
  delete from gst_meetings where id = p_id;
end;
$$;

revoke all on function public.gst_meetings_between(timestamptz, timestamptz) from public, anon;
revoke all on function public.save_gst_meeting(uuid, text, timestamptz, timestamptz, text, text, int, int) from public, anon;
revoke all on function public.delete_gst_meeting(uuid) from public, anon;
grant execute on function public.gst_meetings_between(timestamptz, timestamptz) to authenticated;
grant execute on function public.save_gst_meeting(uuid, text, timestamptz, timestamptz, text, text, int, int) to authenticated;
grant execute on function public.delete_gst_meeting(uuid) to authenticated;
