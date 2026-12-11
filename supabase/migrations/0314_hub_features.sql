-- God-only Hub feature list (Kai, 11 Dec 2026: "a page only god mode can see
-- … a super clear but comprehensive list of basically every feature on the
-- hub so I can prioritise what to port over to our main system … what is
-- most used but I can also manually re-arrange it").
--
-- 1. hub_feature_order: Kai's own priority order (feature keys live in
--    src/lib/hub-features.ts).
-- 2. hub_feature_usage(p_days): page opens per path, records people made per
--    table, and actions ticked off per kind, over the last p_days days
--    (null = all time). Test people left out of page opens.

create table if not exists public.hub_feature_order (
  key text primary key,
  position int not null,
  updated_at timestamptz not null default now()
);
alter table public.hub_feature_order enable row level security;
drop policy if exists "god reads feature order" on public.hub_feature_order;
create policy "god reads feature order" on public.hub_feature_order
  for select to authenticated using (private.is_god());

create or replace function public.set_hub_feature_order(p_keys text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_god() then raise exception 'God only'; end if;
  delete from hub_feature_order where true;
  insert into hub_feature_order (key, position)
  select k, i from unnest(p_keys) with ordinality as u(k, i)
  where k is not null and length(k) <= 60
  on conflict (key) do nothing;
end $$;
revoke execute on function public.set_hub_feature_order(text[]) from public, anon;
grant execute on function public.set_hub_feature_order(text[]) to authenticated;

create or replace function public.hub_feature_usage(p_days int default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := case when p_days is null then '-infinity'::timestamptz
                            else now() - make_interval(days => p_days) end;
  v jsonb;
begin
  if not private.is_god() then raise exception 'God only'; end if;
  with
  pv as (
    select pv.path, pv.user_id from page_views pv
    where pv.at > since
      and not exists (select 1 from people p where p.user_id = pv.user_id and p.is_test)
  ),
  paths as (
    select path, count(*) as views, count(distinct user_id) as people
    from pv group by path
  ),
  acts(metric, n, people) as (
    select 'checkins', count(*), count(distinct person_id) from attendance where checked_in_at > since
    union all select 'photos', count(*), 0 from event_photos where created_at > since
    union all select 'photo_drops', count(*), count(distinct created_by) from photo_drop_links where created_at > since
    union all select 'film_answers', count(*), 0 from film_survey_responses where answered_at > since
    union all select 'film_stops', count(*), 0 from film_stops where created_at > since
    union all select 'live_claims', count(*), 0 from player_status where handled_at > since
    union all select 'rsvps', count(*), count(distinct person_id) from event_rsvps where updated_at > since
    union all select 'reminders', count(*), count(distinct person_id) from event_rsvps where reminded_at > since
    union all select 'heads_up', count(*), count(distinct person_id) from event_heads_up where sent_at > since
    union all select 'copy', count(*), count(distinct user_id) from copy_generations where created_at > since
    union all select 'social_plan', count(*), count(distinct created_by) from social_plan where created_at > since
    union all select 'member_feedback', count(*), 0 from volunteer_feedback where created_at > since
    union all select 'organiser_feedback', count(*), 0 from organiser_feedback where created_at > since
    union all select 'accounts', count(*), count(*) from people where linked_at > since
    union all select 'micro_roles', count(*), count(distinct person_id) from member_micro_roles where created_at > since
    union all select 'trainings', count(*), count(distinct person_id) from member_trainings where done_at > since
    union all select 'pod_posts', count(*), 0 from pod_posts where created_at > since
    union all select 'gear', count(*), 0 from gear_items where created_at > since
    union all select 'spare_gear', count(*), count(distinct created_by) from spare_gear where created_at > since
    union all select 'kits', count(*), 0 from team_kits where saved_at > since
    union all select 'grant_signed', count(*), 0 from grant_agreements where signed_at > since
    union all select 'grant_bank', count(*), 0 from grant_bank_details where saved_at > since
    union all select 'pdrs', count(*), 0 from pdrs where created_at > since
    union all select 'gst', count(*), count(distinct created_by) from gst_meetings where created_at > since
    union all select 'facts', count(*), 0 from outreach_facts where updated_at > since and status <> 'draft'
    union all select 'chat_replies', count(*), count(distinct user_id) from beeper_outbox where created_at > since
    union all select 'email_replies', count(*), count(distinct user_id) from desk_outbox where created_at > since
    union all select 'lana', count(*), count(distinct user_id) from desk_lookups where created_at > since
    union all select 'desk_agenda', count(*), count(distinct user_id) from desk_agenda where created_at > since
    union all select 'desk_marks', count(*), count(distinct user_id) from desk_marks where updated_at > since
    union all select 'vcard', count(*), 0 from vcard_partners where created_at > since
    union all select 'phone_photos', count(*), count(distinct user_id) from phone_sync_photos where added_at > since
    union all select 'special_plans', count(*), 0 from special_event_responses where at > since
    union all select 'hangout_plans', count(*), count(distinct created_by) from hangout_plans where created_at > since
    union all select 'pairings', count(*), count(distinct created_by) from buddy_pairings where created_at > since
    union all select 'messages', count(*), 0 from person_messages where sent_at > since
    union all select 'conversations', count(*), count(distinct person_id) from conversation_logs where created_at > since
    union all select 'reflections', count(*), count(distinct person_id) from outreach_reflections where created_at > since
    union all select 'prompts', count(*), 0 from discussion_prompt_posts where posted_at > since
    union all select 'pins', count(*), count(distinct user_id) from nav_pins where updated_at > since
    union all select 'intros', count(*), count(distinct user_id) from intro_dismissals where dismissed_at > since
    union all select 'weekly_summary', count(*), count(distinct user_id) from weekly_summary_sent where sent_at > since
    union all select 'win_feedback', count(*), count(distinct user_id) from win_feedback where created_at > since
    union all select 'notifications_read', count(*), count(distinct user_id) from notifications where read_at > since
    union all select 'role_invites', count(*), count(distinct created_by) from role_invite_links where created_at > since
    union all select 'person_invites', count(*), count(distinct created_by) from person_invites where created_at > since
    union all select 'checkin_links', count(*), count(distinct created_by) from checkin_links where created_at > since
    union all select 'approvals', count(*), 0 from approval_submissions where sent_at > since
    union all select 'feature_ideas', count(*), count(distinct user_id) from feature_suggestions where created_at > since
    union all select 'push', count(*), count(distinct user_id) from push_subscriptions where created_at > since
  ),
  done as (
    select kind, count(*) as n, count(distinct coalesce(person_id::text, team_id::text)) as people
    from tasks where done_at > since group by kind
  )
  select jsonb_build_object(
    'paths', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'views', views, 'people', people)) from paths), '[]'::jsonb),
    'activity', coalesce((select jsonb_object_agg(metric, jsonb_build_object('n', n, 'people', people)) from acts where n > 0), '{}'::jsonb),
    'done', coalesce((select jsonb_object_agg(kind, jsonb_build_object('n', n, 'people', people)) from done), '{}'::jsonb),
    'since', (select min(at) from page_views)
  ) into v;
  return v;
end $$;
revoke execute on function public.hub_feature_usage(int) from public, anon;
grant execute on function public.hub_feature_usage(int) to authenticated;
