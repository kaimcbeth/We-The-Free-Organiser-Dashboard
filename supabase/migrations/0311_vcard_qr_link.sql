-- V-Card card QR code (Kai, 9 Dec 2026: "make sure that qr code is dynamic so we
-- can update if needed"). The big QR on the card back opens the Hub's /v, which
-- redirects to whatever `short_links` says (default activism.wtf/vcard).
-- God / Community Managers change it on /vcard. The small till QR stays WTF-VCARD.

create table if not exists public.short_links (
  slug text primary key,
  url text not null check (url ~ '^https://'),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
alter table public.short_links enable row level security;
revoke all on public.short_links from anon, authenticated;

insert into public.short_links (slug, url, updated_by_name)
values ('vcard', 'https://activism.wtf/vcard', 'Claude')
on conflict (slug) do nothing;

-- anyone (the redirect runs signed out)
create or replace function public.short_link_target(p_slug text)
returns text language sql stable security definer set search_path = public as $$
  select url from public.short_links where slug = p_slug
$$;
grant execute on function public.short_link_target(text) to anon, authenticated;

create or replace function public.short_link_get(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when private.is_global_staff() then
    (select jsonb_build_object('url', url, 'updated_at', updated_at, 'updated_by_name', updated_by_name)
       from public.short_links where slug = p_slug)
  end
$$;
grant execute on function public.short_link_get(text) to authenticated;

create or replace function public.set_short_link(p_slug text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not private.is_global_staff() then raise exception 'Only God or a Community Manager can change this'; end if;
  p_url := trim(p_url);
  if p_url !~ '^https://[^\s]+\.[^\s]+$' then raise exception 'Use a full link starting with https://'; end if;
  select coalesce(nullif(trim(p.first_name), ''), 'Someone') into v_name
    from public.people p where p.user_id = auth.uid() limit 1;
  insert into public.short_links (slug, url, updated_at, updated_by_name)
  values (p_slug, p_url, now(), coalesce(v_name, 'Someone'))
  on conflict (slug) do update set url = excluded.url, updated_at = now(), updated_by_name = excluded.updated_by_name;
end $$;
grant execute on function public.set_short_link(text, text) to authenticated;
