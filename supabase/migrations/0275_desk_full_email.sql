-- My desk: read emails in full (Kai, 4 Dec 2026: "should be able to read
-- email and messages in full inside it"). The Apps Script (version
-- 2026-12-04a) also sends every unread message in each thread, whole, as
-- `messages` [{from, at, body}]; desk_sync keeps it. Older scripts send
-- none, so the column stays as it was.

alter table public.desk_emails add column if not exists messages jsonb;

create or replace function public.desk_sync(
  p_token text, p_emails jsonb default '[]', p_events jsonb default '[]',
  p_version text default null, p_account text default null, p_error text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  v_new int;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;

  update desk_links set last_seen_at = now(), script_version = left(p_version, 40),
    account = left(p_account, 200), last_error = left(p_error, 500)
  where user_id = v_user;
  if p_error is not null then return jsonb_build_object('ok', true); end if;

  if jsonb_typeof(p_emails) = 'array' then
    with rows as (
      select e->>'id' as msg_id, left(e->>'thread', 200) as thread_id,
        left(e->>'fromName', 200) as from_name, left(e->>'fromEmail', 200) as from_email,
        left(e->>'subject', 300) as subject, left(e->>'snippet', 600) as snippet,
        greatest(1, coalesce((e->>'unread')::int, 1)) as unread,
        (e->>'at')::timestamptz as received_at, left(e->>'url', 400) as url,
        case when jsonb_typeof(e->'messages') = 'array' then e->'messages' end as messages
      from jsonb_array_elements(p_emails) with ordinality as x(e, n)
      where n <= 100 and e->>'id' is not null and e->>'at' is not null
    )
    insert into desk_emails (user_id, msg_id, thread_id, from_name, from_email,
      subject, snippet, unread, received_at, url, messages)
    select v_user, msg_id, thread_id, from_name, from_email, subject, snippet,
      unread, received_at, url, messages from rows
    on conflict (user_id, msg_id) do update set
      thread_id = excluded.thread_id, from_name = excluded.from_name,
      from_email = excluded.from_email, subject = excluded.subject,
      snippet = excluded.snippet, unread = excluded.unread,
      received_at = excluded.received_at, url = excluded.url,
      messages = coalesce(excluded.messages, desk_emails.messages);

    delete from desk_emails d
    where d.user_id = v_user
      and not exists (
        select 1 from jsonb_array_elements(p_emails) e where e->>'id' = d.msg_id
      );
  end if;

  if jsonb_typeof(p_events) = 'array' then
    delete from desk_events where user_id = v_user;
    insert into desk_events (user_id, event_id, title, starts_at, ends_at, all_day, location, url)
    select v_user, left(e->>'id', 300), left(coalesce(e->>'title', ''), 300),
      (e->>'start')::timestamptz, (e->>'end')::timestamptz,
      coalesce((e->>'allDay')::boolean, false), left(e->>'location', 300), left(e->>'url', 400)
    from jsonb_array_elements(p_events) with ordinality as x(e, n)
    where n <= 300 and e->>'id' is not null and e->>'start' is not null
    on conflict do nothing;
  end if;

  select count(*) into v_new from desk_emails where user_id = v_user and flag is null;
  if v_new > 0 then
    perform net.http_post(
      url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/desk-flag',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('user', v_user),
      timeout_milliseconds := 60000);
  end if;

  return jsonb_build_object('ok', true,
    'emails', (select count(*) from desk_emails where user_id = v_user),
    'events', (select count(*) from desk_events where user_id = v_user));
end $$;

revoke all on function public.desk_sync(text, jsonb, jsonb, text, text, text) from public;
grant execute on function public.desk_sync(text, jsonb, jsonb, text, text, text) to anon, authenticated;
