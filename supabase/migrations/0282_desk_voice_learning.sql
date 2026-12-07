-- My Desk: My Voice keeps learning from what Kai sends through the Hub
-- (Kai, 7 Dec 2026: "further reinforce and learn from what i send now that
-- I'm using it fully through the hub, whether i write it myself or have an
-- auto generation"), plus a subtle way to rate suggestions ("something that
-- I can review autoreplies … to help tune the voice further").

-- Sent replies are saved as examples: source hub_chat / hub_email, and `how`
-- says who wrote it: typed (all Kai), edited (started from a suggestion or AI
-- draft, then changed), ai (a suggestion or AI draft sent unchanged).
-- Imported examples keep how = null.
alter table public.desk_voice drop constraint if exists desk_voice_source_check;
alter table public.desk_voice add constraint desk_voice_source_check
  check (source in ('whatsapp', 'messenger', 'instagram', 'paste', 'hub_chat', 'hub_email'));
alter table public.desk_voice add column if not exists how text
  check (how in ('typed', 'edited', 'ai'));

-- Ratings of suggestions: good = sounds like me, bad = doesn't (+ why).
create table if not exists public.desk_voice_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('chat', 'email')),
  chat text,
  prompt text,
  suggestion text not null check (length(suggestion) between 1 and 8000),
  verdict text not null check (verdict in ('good', 'bad')),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists desk_voice_feedback_user
  on public.desk_voice_feedback (user_id, created_at desc);
alter table public.desk_voice_feedback enable row level security;
drop policy if exists "own voice feedback" on public.desk_voice_feedback;
create policy "own voice feedback" on public.desk_voice_feedback
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.desk_voice_feedback to authenticated;
