-- Agenda items for meetings in My Desk (Kai, 8 Dec 2026: "Want to be able to
-- attach agenda items to meeting in calendar"). One row per item, keyed to
-- the desk calendar event (desk_events.event_id = Google event id + "@" +
-- start ms, so each repeat of a recurring meeting has its own agenda).
-- Own rows only.
create table if not exists public.desk_agenda (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id text not null check (char_length(event_id) between 1 and 300),
  event_title text check (char_length(event_title) <= 300),
  starts_at timestamptz,
  body text not null check (char_length(body) between 1 and 500),
  done_at timestamptz,
  sort_order integer not null default 0,
  -- Where it came from, e.g. "email:<thread>", "chat:<id>", "action:<id>".
  source text check (char_length(source) <= 300),
  source_label text check (char_length(source_label) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists desk_agenda_user_event on public.desk_agenda (user_id, event_id);
alter table public.desk_agenda enable row level security;
drop policy if exists "desk agenda own" on public.desk_agenda;
create policy "desk agenda own" on public.desk_agenda
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.desk_agenda to authenticated;
