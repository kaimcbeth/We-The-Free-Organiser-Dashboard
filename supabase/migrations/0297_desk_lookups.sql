-- My Desk assistant answers questions about people (Kai, 8 Dec 2026:
-- "Someone has made a wtf organiser application but I think keeps
-- cancelling, I want the AI assistant to be able to answer"). The Hub only
-- keeps unread email, so the assistant asks the desk script to search all
-- of Gmail (and the calendar's last 6 months) through this queue. The
-- script (2026-12-08b+) takes waiting searches every minute and posts the
-- results back; the desk shows the first answer straight away and a
-- better one when the search comes back.
create table if not exists public.desk_lookups (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  query text not null check (length(query) between 1 and 300),
  status text not null default 'waiting' check (status in ('waiting','taken','done','error')),
  results jsonb,
  error text,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  done_at timestamptz
);
create index if not exists desk_lookups_user on public.desk_lookups (user_id, created_at desc);
alter table public.desk_lookups enable row level security;
drop policy if exists "own desk lookups" on public.desk_lookups;
create policy "own desk lookups" on public.desk_lookups
  for select using (user_id = auth.uid());
drop policy if exists "add own desk lookups" on public.desk_lookups;
create policy "add own desk lookups" on public.desk_lookups
  for insert with check (user_id = auth.uid());

-- The script takes up to 3 waiting searches (made in the last 10 minutes).
create or replace function public.desk_lookup_take(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v jsonb;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  with picked as (
    select id from desk_lookups
     where user_id = v_user and status = 'waiting'
       and created_at > now() - interval '10 minutes'
     order by created_at limit 3
     for update skip locked
  ), done as (
    update desk_lookups l set status = 'taken', taken_at = now()
      from picked where l.id = picked.id
    returning l.id, l.query
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'query', query)), '[]'::jsonb)
    into v from done;
  return v;
end $$;

-- p_results: [{id, emails: [...], events: [...]}] or {id, error}.
create or replace function public.desk_lookup_done(p_token text, p_results jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_user uuid; r jsonb; n int := 0;
begin
  select user_id into v_user from desk_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]')) loop
    update desk_lookups
       set status = case when r ? 'error' then 'error' else 'done' end,
           error = left(r->>'error', 300),
           results = case when r ? 'error' then null else r - 'id' end,
           done_at = now()
     where id = (r->>'id')::bigint and user_id = v_user;
    n := n + 1;
  end loop;
  -- Old searches are only needed for a moment.
  delete from desk_lookups where user_id = v_user and created_at < now() - interval '2 days';
  return n;
end $$;
revoke all on function public.desk_lookup_take(text) from public;
revoke all on function public.desk_lookup_done(text, jsonb) from public;
grant execute on function public.desk_lookup_take(text) to anon, authenticated;
grant execute on function public.desk_lookup_done(text, jsonb) to anon, authenticated;
