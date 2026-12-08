-- 0306: the desk script keeps itself up to date and only one copy runs
-- (Kai, 9 Dec 2026: "it creates a new project everytime and then don't we
-- run into a problem with having multiple??").
-- The script pasted into Apps Script is now a small loader: it fetches the
-- real script from the Hub (/desk-script) and runs it, so updates need no
-- pasting. Running start claims the link: the token changes, so every other
-- copy (older projects, a copy in another Google account) stops working and
-- switches itself off at its next run.

alter table public.desk_links
  add column if not exists script_id text,
  add column if not exists script_claimed_at timestamptz;

create or replace function public.desk_claim_script(p_token text, p_script text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if coalesce(p_script, '') = '' or length(p_script) > 200 then
    raise exception 'bad script id';
  end if;
  update desk_links
     set token = v, script_id = p_script, script_claimed_at = now(),
         last_error = null
   where token = p_token;
  if not found then raise exception 'unknown desk link'; end if;
  return v;
end $$;

create or replace function public.desk_script_alive(p_token text, p_script text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from desk_links
     where token = p_token
       and (script_id is null or script_id = p_script)
  );
$$;

-- A new link forgets the old project.
create or replace function public.desk_new_link()
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.can_use_desk() then raise exception 'not allowed'; end if;
  insert into desk_links (user_id, token) values (auth.uid(), v)
  on conflict (user_id) do update
    set token = excluded.token, created_at = now(), last_seen_at = null,
        last_error = null, script_id = null, script_claimed_at = null;
  return v;
end $$;

revoke all on function public.desk_claim_script(text, text) from public;
revoke all on function public.desk_script_alive(text, text) from public;
grant execute on function public.desk_claim_script(text, text) to anon, authenticated;
grant execute on function public.desk_script_alive(text, text) to anon, authenticated;
