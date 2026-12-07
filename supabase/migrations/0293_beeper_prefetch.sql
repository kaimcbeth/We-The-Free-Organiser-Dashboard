-- New conversations open straight away (Kai, 8 Dec 2026: "Any way I can load
-- new conversations faster?"). Unsorted chats with activity in the last day
-- are read ahead by the helper, so their messages are already on the desk
-- when opened. Same one-day lifetime as opening a chat by hand (0289).
-- A chat opened by hand still goes first; the helper asks for up to 25 a run.
alter table beeper_chats add column if not exists auto_peek boolean not null default false;

do $$
declare d text := pg_get_functiondef('public.beeper_sync'::regproc);
begin
  d := replace(d, $q$  select coalesce(jsonb_agg(chat_id), '[]') into v_want from ($q$,
                  $q$  update beeper_chats
     set peek_at = now(), auto_peek = true, messages_synced_at = null
   where user_id = v_user and tag is null
     and last_activity > now() - interval '1 day'
     and (peek_at is null or peek_at < now() - interval '1 day');

  select coalesce(jsonb_agg(chat_id), '[]') into v_want from ($q$);
  d := replace(d, $q$     order by last_activity desc nulls last limit 15) w;$q$,
                  $q$     order by (tag is null and auto_peek) asc, last_activity desc nulls last limit 25) w;$q$);
  if position('auto_peek = true' in d) = 0 or position('limit 25) w;' in d) = 0 then
    raise exception 'beeper_sync patch failed';
  end if;
  execute d;

  d := pg_get_functiondef('public.beeper_peek(text)'::regprocedure);
  d := replace(d, $q$set peek_at = now(),$q$, $q$set peek_at = now(), auto_peek = false,$q$);
  if position('auto_peek = false' in d) = 0 then raise exception 'beeper_peek patch failed'; end if;
  execute d;
end $$;
