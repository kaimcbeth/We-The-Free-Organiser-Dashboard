-- My desk: CC and forward (Kai, 7 Dec 2026: "I want to be able CC and
-- forward in mydesk as well"). desk_outbox gets cc + to_addr and a 'forward'
-- mode; desk_queue_email takes them (desk_queue_reply stays for older
-- pages). The desk script only gets CC/forward items once it's version
-- 2026-12-07c or newer, so an older script never sends a forward as a reply.

alter table public.desk_outbox add column if not exists cc text check (length(cc) <= 1000);
alter table public.desk_outbox add column if not exists to_addr text check (length(to_addr) <= 1000);
alter table public.desk_outbox drop constraint if exists desk_outbox_mode_check;
alter table public.desk_outbox add constraint desk_outbox_mode_check
  check (mode in ('send', 'draft', 'read', 'archive', 'forward', 'forward_draft'));

create or replace function public.desk_queue_email(
  p_msg text, p_body text, p_mode text default 'send', p_all boolean default false,
  p_cc text default null, p_to text default null
) returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_cc text := nullif(trim(coalesce(p_cc, '')), '');
  v_to text := nullif(trim(coalesce(p_to, '')), '');
  v_addr text := '^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$';
  a text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from desk_emails where user_id = auth.uid() and msg_id = p_msg) then
    raise exception 'That email is no longer on your desk';
  end if;
  if p_mode not in ('send', 'draft', 'forward', 'forward_draft') then raise exception 'Unknown mode'; end if;
  if p_mode in ('send', 'draft') and coalesce(length(trim(p_body)), 0) = 0 then
    raise exception 'Nothing to send';
  end if;
  if p_mode in ('forward', 'forward_draft') and v_to is null then
    raise exception 'Who should it go to?';
  end if;
  foreach a in array regexp_split_to_array(coalesce(v_to, '') || ',' || coalesce(v_cc, ''), '\s*[,;]\s*') loop
    if a <> '' and a !~ v_addr then raise exception '"%" doesn''t look like an email address', a; end if;
  end loop;
  if (select count(*) from desk_outbox where user_id = auth.uid()
      and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'That''s a lot of emails in an hour. Try again a bit later';
  end if;
  insert into desk_outbox (user_id, msg_id, body, mode, reply_all, cc, to_addr)
  values (auth.uid(), p_msg, left(coalesce(p_body, ''), 20000), p_mode,
    coalesce(p_all, false) and p_mode in ('send', 'draft'),
    regexp_replace(v_cc, '\s*;\s*', ', ', 'g'), regexp_replace(v_to, '\s*;\s*', ', ', 'g'))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.desk_queue_email(text, text, text, boolean, text, text) from public;
grant execute on function public.desk_queue_email(text, text, text, boolean, text, text) to authenticated;

create or replace function public.desk_outbox_take(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_version text; v_new boolean; v_out jsonb;
begin
  select user_id, script_version into v_user, v_version from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  v_new := coalesce(v_version, '') >= '2026-12-07c';
  with picked as (
    update desk_outbox set taken_at = now()
    where id in (
      select id from desk_outbox
      where user_id = v_user and done_at is null
        and (taken_at is null or taken_at < now() - interval '10 minutes')
        and created_at > now() - interval '1 day'
        and (v_new or (cc is null and mode not in ('forward', 'forward_draft')))
      order by id limit 10)
    returning id, msg_id, body, mode, reply_all, cc, to_addr
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'msg', msg_id, 'body', body,
    'mode', mode, 'all', reply_all, 'cc', cc, 'to', to_addr) order by id), '[]'::jsonb)
  into v_out from picked;
  return v_out;
end $$;
revoke all on function public.desk_outbox_take(text) from public;
grant execute on function public.desk_outbox_take(text) to anon, authenticated;
