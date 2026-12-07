-- Photos, replies and reactions in desk chats (Kai, 8 Dec 2026: "Any way I
-- can get images in?", a Discord photo with replies and reactions). The
-- helper sends each message's reply link, reactions and attachment list, and
-- uploads small copies of photos (shrunk on the computer) with
-- beeper_save_media. Photos go when their message goes (newest 40 kept).
alter table beeper_messages
  add column if not exists reply_to text,
  add column if not exists reactions jsonb,
  add column if not exists attachments jsonb;

create table if not exists public.beeper_media (
  user_id uuid not null,
  chat_id text not null,
  message_id text not null,
  idx smallint not null,
  mime text not null,
  data text not null, -- base64
  created_at timestamptz not null default now(),
  primary key (user_id, chat_id, message_id, idx),
  foreign key (user_id, chat_id, message_id)
    references public.beeper_messages (user_id, chat_id, message_id) on delete cascade
);
alter table public.beeper_media enable row level security;
drop policy if exists "own beeper media" on public.beeper_media;
create policy "own beeper media" on public.beeper_media
  for select using (user_id = auth.uid());

-- p_media: [{chatID, id, idx, mime, data}] (data = base64, ≤ 600 KB).
-- Returns how many were saved (messages not on the desk are skipped).
create or replace function public.beeper_save_media(p_token text, p_media jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_user uuid; m jsonb; n int := 0;
begin
  select user_id into v_user from beeper_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  for m in select * from jsonb_array_elements(coalesce(p_media, '[]')) loop
    continue when length(m->>'data') > 600000
      or coalesce(m->>'mime', '') not like 'image/%'
      or not exists (select 1 from beeper_messages
                      where user_id = v_user and chat_id = m->>'chatID' and message_id = m->>'id');
    insert into beeper_media (user_id, chat_id, message_id, idx, mime, data)
    values (v_user, m->>'chatID', m->>'id', coalesce((m->>'idx')::int, 0), m->>'mime', m->>'data')
    on conflict (user_id, chat_id, message_id, idx) do update set data = excluded.data, mime = excluded.mime;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.beeper_save_media(text, jsonb) from public;
grant execute on function public.beeper_save_media(text, jsonb) to anon, authenticated;

do $$
declare d text := pg_get_functiondef('public.beeper_sync'::regproc);
begin
  d := replace(d, $q$insert into beeper_messages (user_id, chat_id, message_id, sender_name, is_mine, body, has_attachment, sent_at)
    values (v_user, m->>'chatID', m->>'id', left(m->>'senderName', 120),
            coalesce((m->>'isSender')::boolean, false), left(m->>'text', 8000),
            coalesce((m->>'hasAttachment')::boolean, false), (m->>'timestamp')::timestamptz)
    on conflict (user_id, chat_id, message_id) do update
      set body = excluded.body, sender_name = excluded.sender_name;$q$,
  $q$insert into beeper_messages (user_id, chat_id, message_id, sender_name, is_mine, body, has_attachment, sent_at,
                                 reply_to, reactions, attachments)
    values (v_user, m->>'chatID', m->>'id', left(m->>'senderName', 120),
            coalesce((m->>'isSender')::boolean, false), left(m->>'text', 8000),
            coalesce((m->>'hasAttachment')::boolean, false), (m->>'timestamp')::timestamptz,
            left(m->>'replyTo', 300),
            case when jsonb_typeof(m->'reactions') = 'array' then m->'reactions' end,
            case when jsonb_typeof(m->'attachments') = 'array' then m->'attachments' end)
    on conflict (user_id, chat_id, message_id) do update
      set body = excluded.body, sender_name = excluded.sender_name,
          reply_to = coalesce(excluded.reply_to, beeper_messages.reply_to),
          reactions = coalesce(excluded.reactions, beeper_messages.reactions),
          attachments = coalesce(excluded.attachments, beeper_messages.attachments);$q$);
  if position('excluded.reactions' in d) = 0 then raise exception 'beeper_sync patch failed'; end if;
  execute d;
end $$;

-- Backfill (8 Dec 2026, Kai: "Still not seeing images or names properly"):
-- the helper fetches kept and recently read chats again, so messages it
-- already had get names, photos, replies and reactions too.
update beeper_chats set messages_synced_at = null
 where tag in ('organiser','team','local') or (tag is null and peek_at > now() - interval '1 day');
