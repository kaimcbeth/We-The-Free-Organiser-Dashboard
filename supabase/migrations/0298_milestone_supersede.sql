-- Regional milestone actions (Kai, 8 Dec 2026: "Why am I seeing so many of
-- these same actions?"). Each step (50, 100, 250 … check-ins / events /
-- films) made its own action, so an RSL who didn't post them kept the old
-- steps too (Oceania had 6 open). A new step now dismisses the region's
-- open lower steps of the same count, and those already superseded are
-- dismissed here.
create or replace function private.milestone_supersede()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'rsl_social_milestone' and new.period ~ '^[a-z]+:[0-9]+$' then
    update tasks
       set dismissed_at = now()
     where kind = 'rsl_social_milestone'
       and region_id is not distinct from new.region_id
       and id <> new.id
       and done_at is null and dismissed_at is null
       and split_part(period, ':', 1) = split_part(new.period, ':', 1)
       and split_part(period, ':', 2) ~ '^[0-9]+$'
       and split_part(period, ':', 2)::bigint < split_part(new.period, ':', 2)::bigint;
  end if;
  return new;
end $$;

create or replace trigger tasks_milestone_supersede
  after insert on public.tasks
  for each row when (new.kind = 'rsl_social_milestone')
  execute function private.milestone_supersede();

update tasks t
   set dismissed_at = now()
 where t.kind = 'rsl_social_milestone'
   and t.done_at is null and t.dismissed_at is null
   and t.period ~ '^[a-z]+:[0-9]+$'
   and exists (
     select 1 from tasks h
      where h.kind = 'rsl_social_milestone'
        and h.region_id is not distinct from t.region_id
        and h.done_at is null and h.dismissed_at is null
        and h.period ~ '^[a-z]+:[0-9]+$'
        and split_part(h.period, ':', 1) = split_part(t.period, ':', 1)
        and split_part(h.period, ':', 2)::bigint > split_part(t.period, ':', 2)::bigint);
