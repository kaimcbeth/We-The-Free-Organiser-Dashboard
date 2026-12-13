-- Vegan athletes feed (Kai, 14 Dec 2026: "a resource that basically looks like
-- an instagram feed but has pictures of vegan athletes that I can scroll down
-- through"). Public page /athletes; God / Community Manager add posts there.
-- Photos live in the public bucket athletes/<uuid>.jpg.
create table public.vegan_athletes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  sport text not null default '' check (char_length(sport) <= 60),
  caption text not null default '' check (char_length(caption) <= 2200),
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  photo_path text not null check (char_length(photo_path) <= 200),
  photo_w int,
  photo_h int,
  photo_credit text check (char_length(photo_credit) <= 120),
  hidden boolean not null default false,
  posted_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
alter table public.vegan_athletes enable row level security;

create policy "anyone reads vegan athletes" on public.vegan_athletes
  for select to anon, authenticated
  using (not hidden or private.is_global_staff());
create policy "global staff add vegan athletes" on public.vegan_athletes
  for insert to authenticated with check (private.is_global_staff());
create policy "global staff change vegan athletes" on public.vegan_athletes
  for update to authenticated
  using (private.is_global_staff()) with check (private.is_global_staff());
create policy "global staff remove vegan athletes" on public.vegan_athletes
  for delete to authenticated using (private.is_global_staff());

grant select on public.vegan_athletes to anon;
grant select, insert, update, delete on public.vegan_athletes to authenticated;

-- Lets the public page show "+ New post" to God / Community Manager.
create or replace function public.can_edit_athletes()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce(private.is_global_staff(), false) $$;
revoke all on function public.can_edit_athletes() from public;
grant execute on function public.can_edit_athletes() to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('athletes', 'athletes', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;
create policy "global staff upload athlete photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'athletes' and private.is_global_staff());
create policy "global staff remove athlete photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'athletes' and private.is_global_staff());
