-- My desk: reply to emails from the desk (Kai, 6 Dec 2026: "Want to be able
-- to reply to emails in my desk … write what I want like 'tell neil I'll
-- forward his email to our eu rsl' and then it actually writes out a
-- polished response"). The desk writes the reply (desk-reply Edge Function),
-- Kai checks it, then Send or Save as draft puts it in desk_outbox. Mark as
-- read and Archive go the same way (Kai, 6 Dec: "How do I mark things as read
-- and make them go away"). His desk
-- script (version 2026-12-07a) picks it up within a minute and sends it
-- from his own Gmail, as a reply in the same thread.
--
-- Also includes 0275 (whole emails on the desk), which wasn't run yet.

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

-- Replies waiting for the desk script to send them.
create table if not exists public.desk_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  msg_id text not null,
  body text not null default '' check (length(body) <= 20000),
  -- send / draft = a reply; read / archive = tidy the email away in Gmail.
  mode text not null default 'send' check (mode in ('send', 'draft', 'read', 'archive')),
  reply_all boolean not null default false,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  done_at timestamptz,
  error text
);
create index if not exists desk_outbox_user on public.desk_outbox (user_id, created_at desc);
alter table public.desk_outbox enable row level security;
drop policy if exists "own desk outbox" on public.desk_outbox;
create policy "own desk outbox" on public.desk_outbox
  for select to authenticated using (user_id = auth.uid());
grant select on public.desk_outbox to authenticated;

-- Kai: queue a reply to one of his desk emails.
create or replace function public.desk_queue_reply(
  p_msg text, p_body text, p_mode text default 'send', p_all boolean default false
) returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from desk_emails where user_id = auth.uid() and msg_id = p_msg) then
    raise exception 'That email is no longer on your desk';
  end if;
  if p_mode not in ('send', 'draft', 'read', 'archive') then raise exception 'Unknown mode'; end if;
  if p_mode in ('send', 'draft') and coalesce(length(trim(p_body)), 0) = 0 then
    raise exception 'Nothing to send';
  end if;
  if (select count(*) from desk_outbox where user_id = auth.uid()
      and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'That''s a lot of emails in an hour. Try again a bit later';
  end if;
  insert into desk_outbox (user_id, msg_id, body, mode, reply_all)
  values (auth.uid(), p_msg, left(coalesce(p_body, ''), 20000), p_mode, coalesce(p_all, false))
  returning id into v_id;
  -- Mark as read / Archive: off the desk straight away (Gmail follows within
  -- a minute, so the next sync doesn't bring it back).
  if p_mode in ('read', 'archive') then
    delete from desk_emails where user_id = auth.uid() and msg_id = p_msg;
  end if;
  return v_id;
end $$;
revoke all on function public.desk_queue_reply(text, text, text, boolean) from public;
grant execute on function public.desk_queue_reply(text, text, text, boolean) to authenticated;

-- Kai: take a reply back before the script has picked it up.
create or replace function public.desk_cancel_reply(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from desk_outbox
  where id = p_id and user_id = auth.uid() and taken_at is null and done_at is null;
  return found;
end $$;
revoke all on function public.desk_cancel_reply(bigint) from public;
grant execute on function public.desk_cancel_reply(bigint) to authenticated;

-- The desk script (by its token): replies to send now.
create or replace function public.desk_outbox_take(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_out jsonb;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  with picked as (
    update desk_outbox set taken_at = now()
    where id in (
      select id from desk_outbox
      where user_id = v_user and done_at is null
        and (taken_at is null or taken_at < now() - interval '10 minutes')
        and created_at > now() - interval '1 day'
      order by id limit 10)
    returning id, msg_id, body, mode, reply_all
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'msg', msg_id, 'body', body,
    'mode', mode, 'all', reply_all) order by id), '[]'::jsonb) into v_out from picked;
  return v_out;
end $$;
revoke all on function public.desk_outbox_take(text) from public;
grant execute on function public.desk_outbox_take(text) to anon, authenticated;

-- The desk script: how each one went.
create or replace function public.desk_outbox_done(p_token text, p_results jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  update desk_outbox o set done_at = case when (r->>'ok')::boolean then now() end,
    taken_at = case when (r->>'ok')::boolean then o.taken_at end,
    error = case when (r->>'ok')::boolean then null else left(coalesce(r->>'error', 'Failed'), 500) end
  from jsonb_array_elements(coalesce(p_results, '[]')) r
  where o.user_id = v_user and o.id = (r->>'id')::bigint;
  -- A failed one isn't retried on its own: the desk shows the error.
  update desk_outbox set done_at = now()
  where user_id = v_user and error is not null and done_at is null;
end $$;
revoke all on function public.desk_outbox_done(text, jsonb) from public;
grant execute on function public.desk_outbox_done(text, jsonb) to anon, authenticated;
