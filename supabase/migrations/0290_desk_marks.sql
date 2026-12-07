-- Star and snooze emails and chats on My Desk (Kai, 7 Dec 2026: "a star or
-- priority option for emails and chats", "a reply in x days feature").
-- kind email: ref = Gmail thread id; kind chat: ref = Beeper chat id.
create table if not exists public.desk_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('email', 'chat')),
  ref text not null,
  starred boolean not null default false,
  snooze_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
alter table public.desk_marks enable row level security;
create policy "own desk marks" on public.desk_marks
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.desk_marks to authenticated;
