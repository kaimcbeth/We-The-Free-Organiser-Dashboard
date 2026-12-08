-- Trackwork actions (Kai, 8 Dec 2026: "Add action that comes up if there is
-- track work on any of the train lines in the area around an event (whole
-- sydney trains network basically for events in syd)").
--
-- The trackwork-check Edge Function (daily, cron `trackwork-check`) reads
-- Transport for NSW's planned trackwork (Trip Planner add_info, needs the
-- TFNSW_API_KEY secret) and calls record_trackwork with every Sydney-area
-- event it checked in the next 14 days. One `trackwork` action per event
-- (unique (event_id, kind), so reruns never duplicate); its note lists the
-- lines, days and what's happening, and is refreshed on every run. When the
-- trackwork goes away (cancelled or moved) the open action is dismissed, and
-- brought back if trackwork shows up again. No AI.

insert into task_kinds (kind, title, blurb, description, schedule, audience,
  anchor, appear_hours, due_after_hours, late_ok, default_enabled, tier,
  importance, sort_order, estimate_minutes, estimate_max_minutes, core_role)
values ('trackwork', 'Trackwork warning shared',
  'When trains near an event have planned trackwork, let everyone know how to get there.',
  'Check the details on transportnsw.info/trackwork, then post in the group chat (and on the Facebook event) how to get there: replacement buses, another line, or extra travel time.',
  'weather', 'community', 'start', -336, -48, true, true, 2,
  (select coalesce(max(importance), 0) + 1 from task_kinds), 2, 5, 10,
  'community_lead')
on conflict (kind) do update
  set title = excluded.title, blurb = excluded.blurb,
      description = excluded.description, archived_at = null;

create table if not exists event_trackwork (
  event_id uuid primary key references events(id) on delete cascade,
  lines text[] not null default '{}',
  summary text,
  checked_at timestamptz not null default now(),
  cleared_at timestamptz -- set when the check dismissed the action itself
);
alter table event_trackwork enable row level security;

create or replace function public.record_trackwork(p_checked uuid[], p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_now timestamptz := clock_timestamp(); -- not now(): two runs in one transaction must differ
  v_made int;
  v_back int;
  v_cleared int;
begin
  -- Trackwork that came back after this check had cleared it: undo our own
  -- dismissal (never one a person made).
  with back as (
    update tasks t set dismissed_at = null
      from event_trackwork w, jsonb_array_elements(p_rows) r
     where w.event_id = (r->>'event_id')::uuid
       and t.event_id = w.event_id and t.kind = 'trackwork'
       and t.done_at is null and w.cleared_at is not null
       and t.dismissed_at = w.cleared_at
    returning 1
  ) select count(*) into v_back from back;

  -- Latest trackwork per event (rows only for events that have some).
  insert into event_trackwork (event_id, lines, summary, checked_at, cleared_at)
  select (r->>'event_id')::uuid,
         coalesce(array(select jsonb_array_elements_text(r->'lines')), '{}'),
         r->>'summary', v_now, null
    from jsonb_array_elements(p_rows) r
    join events e on e.id = (r->>'event_id')::uuid
  on conflict (event_id) do update
    set lines = excluded.lines, summary = excluded.summary,
        checked_at = v_now, cleared_at = null;

  -- Open actions follow the latest details.
  update tasks t set note = w.summary
    from event_trackwork w
   where t.event_id = w.event_id and t.kind = 'trackwork'
     and w.checked_at = v_now and t.done_at is null
     and t.note is distinct from w.summary;

  -- New actions.
  with candidates as (
    select e.id event_id, e.team_id, e.starts_at, w.summary,
           private.task_assignee(e.team_id, 'trackwork', e.event_type_id,
             (now() at time zone coalesce(t.timezone, 'Australia/Sydney'))::date) assignee
      from event_trackwork w
      join events e on e.id = w.event_id
      join teams t on t.id = e.team_id
      left join team_task_kinds s on s.team_id = e.team_id and s.kind = 'trackwork'
     where w.checked_at = v_now
       and e.starts_at > now()
       and not t.is_example and not t.is_practice
       and coalesce(s.enabled, true)
       and (select k.archived_at from task_kinds k where k.kind = 'trackwork') is null
  ), made as (
    insert into tasks (team_id, event_id, kind, due_at, assigned_to, note)
    select team_id, event_id, 'trackwork',
           greatest(least(starts_at - interval '2 days', now() + interval '2 days'),
                    now() + interval '2 hours'),
           assignee, summary
      from candidates
    on conflict (event_id, kind) do nothing
    returning id, team_id, event_id, assigned_to
  ), notified as (
    insert into notifications (user_id, kind, title, body, url, task_id)
    select coalesce(p.user_id, o.id), 'task', 'Trackwork: ' || e.title,
           left(w.summary, 280), case when p.user_id is not null then '/me#tasks' else '/tasks' end, m.id
      from made m
      join events e on e.id = m.event_id
      join event_trackwork w on w.event_id = m.event_id
      left join people p on p.id = m.assigned_to
      left join organisers o on m.assigned_to is null
        and ((o.access = 'organiser' and o.team_id = m.team_id)
             or (o.access in ('god', 'community_manager') and o.organiser_team_id = m.team_id))
     where coalesce(p.user_id, o.id) is not null
    returning 1
  )
  select count(*) into v_made from made;

  -- Checked events with no trackwork any more: clear the open action.
  with gone as (
    update event_trackwork w set lines = '{}', summary = null,
           checked_at = v_now, cleared_at = coalesce(w.cleared_at, v_now)
     where w.event_id = any(p_checked) and w.checked_at <> v_now
    returning w.event_id, w.cleared_at
  ), cleared as (
    update tasks t set dismissed_at = g.cleared_at
      from gone g
     where t.event_id = g.event_id and t.kind = 'trackwork'
       and t.done_at is null and t.dismissed_at is null
    returning 1
  ) select count(*) into v_cleared from cleared;

  return jsonb_build_object('made', v_made, 'back', v_back, 'cleared', v_cleared);
end $$;

revoke all on function public.record_trackwork(uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.record_trackwork(uuid[], jsonb) to service_role;

-- Daily at 19:30 UTC = 6:30 am Sydney in summer (5:30 am in winter).
select cron.unschedule('trackwork-check') where exists (select 1 from cron.job where jobname = 'trackwork-check');
select cron.schedule('trackwork-check', '30 19 * * *', $c$
  select net.http_post(
    url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/trackwork-check',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 150000)
$c$);
