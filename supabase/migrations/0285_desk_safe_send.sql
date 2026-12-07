-- My desk: a failed send never disappears quietly, and a copy of the desk
-- script running in the wrong Google account can't send or replace the inbox.

alter table desk_outbox add column if not exists subject text;
alter table desk_outbox add column if not exists from_name text;
alter table desk_outbox add column if not exists dismissed_at timestamptz;

create or replace function private.desk_outbox_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select e.subject, coalesce(nullif(e.from_name, ''), e.from_email)
    into new.subject, new.from_name
  from desk_emails e where e.user_id = new.user_id and e.msg_id = new.msg_id;
  return new;
end $$;
create or replace trigger desk_outbox_fill before insert on desk_outbox
  for each row execute function private.desk_outbox_fill();

alter table desk_links add column if not exists home_account text;
alter table desk_links add column if not exists wrong_account text;
alter table desk_links add column if not exists wrong_account_at timestamptz;
update desk_links set home_account = lower(account)
  where home_account is null and account is not null;

create table if not exists desk_sync_log (
  id bigserial primary key,
  user_id uuid not null,
  at timestamptz not null default now(),
  version text, account text, emails int, refused boolean default false
);
alter table desk_sync_log enable row level security;
revoke all on desk_sync_log from anon, authenticated;

create or replace function public.desk_sync(p_token text, p_emails jsonb DEFAULT '[]'::jsonb, p_events jsonb DEFAULT '[]'::jsonb, p_version text DEFAULT NULL::text, p_account text DEFAULT NULL::text, p_error text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid;
  v_home text;
  v_acct text := lower(nullif(trim(coalesce(p_account, '')), ''));
  v_new int;
begin
  select user_id, home_account into v_user, v_home from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;

  delete from desk_sync_log where at < now() - interval '3 days';
  if v_home is null and v_acct is not null then
    update desk_links set home_account = v_acct where user_id = v_user;
    v_home := v_acct;
  end if;
  if v_home is not null and v_acct is not null and v_acct <> v_home then
    insert into desk_sync_log (user_id, version, account, emails, refused)
    values (v_user, left(p_version, 40), left(v_acct, 200),
      case when jsonb_typeof(p_emails) = 'array' then jsonb_array_length(p_emails) end, true);
    update desk_links set wrong_account = left(v_acct, 200), wrong_account_at = now()
    where user_id = v_user;
    return jsonb_build_object('ok', false, 'error',
      'This copy of the desk script runs in ' || v_acct || ', but your desk is set up for '
      || v_home || '. Remove this copy and run the script in ' || v_home || '.');
  end if;
  insert into desk_sync_log (user_id, version, account, emails)
  values (v_user, left(p_version, 40), left(v_acct, 200),
    case when jsonb_typeof(p_emails) = 'array' then jsonb_array_length(p_emails) end);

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

    -- Keep an email whose reply hasn't gone yet (waiting or failed).
    delete from desk_emails d
    where d.user_id = v_user
      and not exists (
        select 1 from jsonb_array_elements(p_emails) e where e->>'id' = d.msg_id
      )
      and not exists (
        select 1 from desk_outbox o where o.user_id = v_user and o.msg_id = d.msg_id
          and o.mode in ('send', 'forward') and o.dismissed_at is null
          and (o.done_at is null or o.error is not null)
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
end $function$;

-- Scripts from 2026-12-07g say which account they run in.
create or replace function public.desk_outbox_take(p_token text, p_account text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid; v_home text; v_out jsonb;
begin
  select user_id, home_account into v_user, v_home from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  if v_home is not null and lower(trim(coalesce(p_account, ''))) <> v_home then
    update desk_links set wrong_account = left(lower(p_account), 200), wrong_account_at = now()
    where user_id = v_user;
    return '[]'::jsonb;
  end if;
  with picked as (
    update desk_outbox set taken_at = now()
    where id in (
      select id from desk_outbox
      where user_id = v_user and done_at is null and dismissed_at is null
        and (taken_at is null or taken_at < now() - interval '10 minutes')
        and created_at > now() - interval '1 day'
      order by id limit 10)
    returning id, msg_id, body, mode, reply_all, cc, to_addr
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'msg', msg_id, 'body', body,
    'mode', mode, 'all', reply_all, 'cc', cc, 'to', to_addr) order by id), '[]'::jsonb)
  into v_out from picked;
  return v_out;
end $function$;

-- Older scripts don't say their account: they only get plain replies, mark
-- read and archive, and nothing at all once a wrong-account copy has shown up.
create or replace function public.desk_outbox_take(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid; v_wrong timestamptz; v_out jsonb;
begin
  select user_id, wrong_account_at into v_user, v_wrong from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  if v_wrong > now() - interval '1 day' then return '[]'::jsonb; end if;
  with picked as (
    update desk_outbox set taken_at = now()
    where id in (
      select id from desk_outbox
      where user_id = v_user and done_at is null and dismissed_at is null
        and (taken_at is null or taken_at < now() - interval '10 minutes')
        and created_at > now() - interval '1 day'
        and cc is null and mode not in ('forward', 'forward_draft')
      order by id limit 10)
    returning id, msg_id, body, mode, reply_all, cc, to_addr
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'msg', msg_id, 'body', body,
    'mode', mode, 'all', reply_all, 'cc', cc, 'to', to_addr) order by id), '[]'::jsonb)
  into v_out from picked;
  return v_out;
end $function$;

-- Try a failed send again (optionally with new words / CC), or put it away.
create or replace function public.desk_outbox_retry(p_id bigint, p_body text default null, p_cc text default null)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update desk_outbox set error = null, done_at = null, taken_at = null, created_at = now(),
    dismissed_at = null,
    body = coalesce(nullif(trim(p_body), ''), body),
    cc = case when p_cc is null then cc else nullif(trim(p_cc), '') end
  where id = p_id and user_id = auth.uid() and error is not null;
  if not found then raise exception 'That one isn''t waiting to be sent again'; end if;
end $function$;

create or replace function public.desk_outbox_dismiss(p_id bigint)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  update desk_outbox set dismissed_at = now() where id = p_id and user_id = auth.uid();
end $function$;

grant execute on function public.desk_outbox_take(text, text) to anon, authenticated;
grant execute on function public.desk_outbox_retry(bigint, text, text) to authenticated;
grant execute on function public.desk_outbox_dismiss(bigint) to authenticated;

-- Neil's reply (failed 7 Dec with "Not found"): label it for the desk.
update desk_outbox o set subject = coalesce(o.subject, 'Uppsala Co-organisers'),
  from_name = coalesce(o.from_name, 'Neil McGill')
where o.id = 10 and o.error is not null;
