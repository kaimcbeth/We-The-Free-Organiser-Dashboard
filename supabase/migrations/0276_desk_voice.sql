-- My desk: examples of Kai's own messages to tune suggested replies
-- (Kai, 4 Dec 2026: "upload lots of examples of my voice to tune the
-- auto-replies"). Private to the person who uploaded them (own rows only).
-- `prompt` is the message just before (what was being answered), `hash`
-- stops the same message being stored twice.

create table if not exists public.desk_voice (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  source text not null check (source in ('whatsapp', 'messenger', 'instagram', 'paste')),
  chat text,
  prompt text,
  body text not null check (length(body) between 1 and 2000),
  sent_at timestamptz,
  hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, hash)
);
create index if not exists desk_voice_user on public.desk_voice (user_id, sent_at desc);

alter table public.desk_voice enable row level security;
drop policy if exists "own voice examples" on public.desk_voice;
create policy "own voice examples" on public.desk_voice
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, delete on public.desk_voice to authenticated;

-- How many examples per source + chat (for the My voice menu).
create or replace function public.desk_voice_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('source', source, 'chat', chat, 'n', n)
    order by n desc), '[]'::jsonb)
  from (
    select source, chat, count(*)::int as n
    from public.desk_voice
    where user_id = auth.uid()
    group by source, chat
  ) s;
$$;
grant execute on function public.desk_voice_summary() to authenticated;
