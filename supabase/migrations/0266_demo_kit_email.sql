-- Lock in kit on the public demo (Kai, 3 Dec 2026: "Can we make it work on
-- the demo?"). /demo/build-your-kit has no login or community, so the
-- sender gives their name and email (community optional) and the kit goes
-- to WTF by the same `kit-locked-email` function as real communities.
-- Spam guard: at most 3 a day per email and 30 a day in all.

create table if not exists public.demo_kits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  community text,
  items jsonb not null default '[]'::jsonb,
  portable boolean not null default false,
  total numeric,
  created_at timestamptz not null default now(),
  emailed_at timestamptz
);
alter table public.demo_kits enable row level security; -- no policies: RPCs only

create or replace function public.submit_demo_kit(
  p_name text, p_email text, p_community text,
  p_items jsonb, p_portable boolean, p_total numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(nullif(trim(p_name), ''), 80);
  v_email text := lower(left(nullif(trim(p_email), ''), 200));
begin
  if v_name is null then raise exception 'Please add your name.'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please add a working email address.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 100 then
    raise exception 'That kit doesn''t look right';
  end if;
  if (select count(*) from demo_kits where email = v_email and created_at > now() - interval '1 day') >= 3
     or (select count(*) from demo_kits where created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many kits sent today. Please try again tomorrow.';
  end if;
  insert into demo_kits (name, email, community, items, portable, total)
  values (v_name, v_email, left(nullif(trim(p_community), ''), 80), p_items,
          coalesce(p_portable, false), p_total);
end $$;

revoke all on function public.submit_demo_kit(text, text, text, jsonb, boolean, numeric) from public;
grant execute on function public.submit_demo_kit(text, text, text, jsonb, boolean, numeric) to anon, authenticated;

create or replace function public.demo_kit_emails_due()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'demo_id', d.id,
    'community', coalesce(d.community, 'Not given'),
    'region', null,
    'timezone', 'Australia/Sydney',
    'items', d.items,
    'portable', d.portable,
    'total', d.total,
    'locked_at', d.created_at,
    'locked_by_name', d.name,
    'locked_by_email', d.email
  ) order by d.created_at), '[]'::jsonb)
  from demo_kits d
  where d.emailed_at is null and d.created_at > now() - interval '2 days';
$$;

create or replace function public.demo_kit_mark_emailed(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update demo_kits set emailed_at = now() where id = p_id;
$$;

revoke all on function public.demo_kit_emails_due(), public.demo_kit_mark_emailed(uuid) from public, anon, authenticated;
grant execute on function public.demo_kit_emails_due(), public.demo_kit_mark_emailed(uuid) to service_role;

create or replace function private.demo_kit_kick_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform net.http_post(
      url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/kit-locked-email',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb, timeout_milliseconds := 60000);
  exception when others then null; -- the cron picks it up
  end;
  return new;
end $$;

create or replace trigger demo_kits_email
  after insert on public.demo_kits
  for each row execute function private.demo_kit_kick_email();
