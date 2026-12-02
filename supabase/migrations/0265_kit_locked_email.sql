-- Email a community's kit to We The Free when it's locked in (Kai, 3 Dec
-- 2026: "Make a lock in my kit button and have the results sent to
-- zachary@activism.wtf"). The Edge Function `kit-locked-email` sends it
-- (recipient in its KIT_EMAIL_TO secret, default zachary@activism.wtf).
-- Locking pokes the function straight away; a cron every 15 min catches
-- anything that didn't go. Unlocking and locking again sends a new email.
-- Example and practice communities (incl. God's New Organiser preview)
-- never send.

alter table public.team_kits add column if not exists emailed_at timestamptz;

-- Kits locked in but not emailed since they were locked.
create or replace function public.kit_emails_due()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'team_id', k.team_id,
    'community', t.name,
    'region', r.name,
    'timezone', coalesce(t.timezone, 'Australia/Sydney'),
    'items', k.items,
    'portable', k.portable,
    'total', k.total,
    'locked_at', k.locked_at,
    'locked_by_name', k.locked_by_name,
    'locked_by_email', (select p.email from people p
                         where p.user_id = k.locked_by and p.email is not null
                         order by p.created_at limit 1)
  ) order by k.locked_at), '[]'::jsonb)
  from team_kits k
  join teams t on t.id = k.team_id
  left join regions r on r.id = t.region_id
  where k.locked_at is not null
    and (k.emailed_at is null or k.emailed_at < k.locked_at)
    and not coalesce(t.is_example, false)
    and not coalesce(t.is_practice, false);
$$;

create or replace function public.kit_mark_emailed(p_team uuid, p_locked_at timestamptz)
returns void language sql security definer set search_path = public as $$
  update team_kits set emailed_at = now()
   where team_id = p_team and locked_at = p_locked_at;
$$;

revoke all on function public.kit_emails_due(), public.kit_mark_emailed(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.kit_emails_due(), public.kit_mark_emailed(uuid, timestamptz) to service_role;

create or replace function private.kit_kick_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.locked_at is not null and new.locked_at is distinct from old.locked_at then
    begin
      perform net.http_post(
        url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/kit-locked-email',
        headers := '{"Content-Type": "application/json"}'::jsonb,
        body := '{}'::jsonb, timeout_milliseconds := 60000);
    exception when others then null; -- the cron picks it up
    end;
  end if;
  return new;
end $$;

-- old is null on insert, so "is distinct from" covers locking on first save.
drop trigger if exists team_kits_locked_email on public.team_kits;
create trigger team_kits_locked_email
  after insert or update of locked_at on public.team_kits
  for each row execute function private.kit_kick_email();

select cron.unschedule('kit-locked-email') where exists (select 1 from cron.job where jobname = 'kit-locked-email');
select cron.schedule('kit-locked-email', '*/15 * * * *', $c$ select net.http_post(url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/kit-locked-email', headers := '{"Content-Type": "application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 60000) $c$);
