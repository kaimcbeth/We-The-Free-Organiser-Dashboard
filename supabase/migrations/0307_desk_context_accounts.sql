-- 0307: extra Gmail accounts as context only (Kai, 9 Dec 2026: "I want to
-- connect this gmail account to the hub as well - I don't want to see it in
-- my emails but I want it in the context", join@activism.wtf).
-- The same self-updating desk script (0306) runs in that account with its
-- own link. It never posts to desk_sync (nothing on the desk); it only
-- answers Lana's Gmail searches (desk_lookups) from that inbox.

create table if not exists public.desk_context_links (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  script_id text,
  account text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  last_error text
);
alter table public.desk_context_links enable row level security;
drop policy if exists "own context links" on public.desk_context_links;
create policy "own context links" on public.desk_context_links
  for select to authenticated using (user_id = auth.uid());

alter table public.desk_lookups
  add column if not exists context_wanted int not null default 0,
  add column if not exists context_taken bigint[] not null default '{}',
  add column if not exists context_done int not null default 0,
  add column if not exists context_results jsonb not null default '[]';

-- How many extra accounts should answer this search: the ones that checked
-- in within the last 10 minutes.
create or replace function private.desk_lookup_context()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  new.context_wanted := (
    select count(*) from desk_context_links
     where user_id = new.user_id and last_seen_at > now() - interval '10 minutes'
  );
  return new;
end $$;
create or replace trigger desk_lookups_context
  before insert on public.desk_lookups
  for each row execute function private.desk_lookup_context();

create or replace function public.desk_new_context_link()
returns text language plpgsql security definer set search_path to 'public' as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.can_use_desk() then raise exception 'not allowed'; end if;
  -- One unused link at a time.
  delete from desk_context_links
   where user_id = auth.uid() and script_id is null and last_seen_at is null;
  if (select count(*) from desk_context_links where user_id = auth.uid()) >= 5 then
    raise exception 'too many accounts';
  end if;
  insert into desk_context_links (user_id, token) values (auth.uid(), v);
  return v;
end $$;

create or replace function public.desk_remove_context_link(p_id bigint)
returns void language sql security definer set search_path to 'public' as $$
  delete from desk_context_links where id = p_id and user_id = auth.uid();
$$;

-- Claim and alive now cover both kinds of link.
create or replace function public.desk_claim_script(p_token text, p_script text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if coalesce(p_script, '') = '' or length(p_script) > 200 then
    raise exception 'bad script id';
  end if;
  update desk_links
     set token = v, script_id = p_script, script_claimed_at = now(),
         last_error = null
   where token = p_token;
  if found then return v; end if;
  update desk_context_links
     set token = v, script_id = p_script, last_error = null
   where token = p_token;
  if found then return v; end if;
  raise exception 'unknown desk link';
end $$;

create or replace function public.desk_script_alive(p_token text, p_script text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from desk_links
     where token = p_token and (script_id is null or script_id = p_script)
  ) or exists (
    select 1 from desk_context_links
     where token = p_token and (script_id is null or script_id = p_script)
  );
$$;

-- The extra account's script asks for searches it hasn't answered yet.
create or replace function public.desk_context_take(p_token text, p_account text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare l desk_context_links; v jsonb;
begin
  select * into l from desk_context_links where token = p_token;
  if l.id is null then raise exception 'unknown link'; end if;
  update desk_context_links
     set last_seen_at = now(), account = coalesce(nullif(lower(p_account), ''), account)
   where id = l.id;
  with picked as (
    select id from desk_lookups
     where user_id = l.user_id
       and created_at > now() - interval '10 minutes'
       and not (l.id = any(context_taken))
     order by created_at limit 3
     for update skip locked
  ), done as (
    update desk_lookups d set context_taken = d.context_taken || l.id
      from picked where d.id = picked.id
    returning d.id, d.query
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'query', query)), '[]'::jsonb)
    into v from done;
  return v;
end $$;

create or replace function public.desk_context_done(p_token text, p_results jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
declare l desk_context_links; r jsonb; n int := 0;
begin
  select * into l from desk_context_links where token = p_token;
  if l.id is null then raise exception 'unknown link'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]')) loop
    update desk_lookups
       set context_done = context_done + 1,
           context_results = context_results || jsonb_build_array(jsonb_build_object(
             'account', l.account,
             'emails', coalesce(r->'emails', '[]'),
             'error', left(r->>'error', 300)))
     where id = (r->>'id')::bigint and user_id = l.user_id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.desk_context_error(p_token text, p_error text)
returns void language sql security definer set search_path to 'public' as $$
  update desk_context_links set last_error = left(p_error, 300), last_seen_at = now()
   where token = p_token;
$$;

revoke all on function public.desk_new_context_link() from public, anon;
revoke all on function public.desk_remove_context_link(bigint) from public, anon;
grant execute on function public.desk_new_context_link() to authenticated;
grant execute on function public.desk_remove_context_link(bigint) to authenticated;
revoke all on function public.desk_context_take(text, text) from public;
revoke all on function public.desk_context_done(text, jsonb) from public;
revoke all on function public.desk_context_error(text, text) from public;
grant execute on function public.desk_context_take(text, text) to anon, authenticated;
grant execute on function public.desk_context_done(text, jsonb) to anon, authenticated;
grant execute on function public.desk_context_error(text, text) to anon, authenticated;
