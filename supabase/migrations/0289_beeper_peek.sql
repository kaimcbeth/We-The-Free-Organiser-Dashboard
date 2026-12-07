-- Read a chat before sorting it (Kai, 7 Dec 2026: "read messages before I categorise").
-- Opening an unsorted chat on the desk asks the helper for its messages for a day.
alter table public.beeper_chats add column if not exists peek_at timestamptz;

create or replace function private.beeper_readable(p_user uuid, p_chat text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from beeper_chats
                  where user_id = p_user and chat_id = p_chat
                    and (tag in ('organiser', 'team', 'local')
                         or (tag is null and peek_at > now() - interval '1 day')));
$$;

create or replace function public.beeper_peek(p_chat text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.can_use_beeper() then raise exception 'not allowed'; end if;
  update beeper_chats
     set peek_at = now(),
         messages_synced_at = case when peek_at > now() - interval '1 day' then messages_synced_at else null end
   where user_id = auth.uid() and chat_id = p_chat and tag is null;
end $$;
grant execute on function public.beeper_peek(text) to authenticated;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.beeper_sync(text, jsonb, jsonb, jsonb, text)'::regprocedure);
  d := replace(d, $x$continue when v_tag is null or v_tag not in ('organiser', 'team', 'local');$x$,
                  $x$continue when not private.beeper_readable(v_user, m->>'chatID');$x$);
  d := replace(d, $x$where user_id = v_user and tag in ('organiser', 'team', 'local')
       and (messages_synced_at$x$,
                  $x$where user_id = v_user
       and (tag in ('organiser', 'team', 'local') or (tag is null and peek_at > now() - interval '1 day'))
       and (messages_synced_at$x$);
  d := replace(d, $x$  return jsonb_build_object('want', v_want, 'outbox', v_out);$x$,
                  $x$  delete from beeper_messages bm using beeper_chats bc
   where bm.user_id = v_user and bc.user_id = bm.user_id and bc.chat_id = bm.chat_id
     and bc.tag is null and (bc.peek_at is null or bc.peek_at < now() - interval '1 day');

  return jsonb_build_object('want', v_want, 'outbox', v_out);$x$);
  if position('beeper_readable' in d) = 0 or position('bc.peek_at is null' in d) = 0
     or position('tag is null and peek_at' in d) = 0 then
    raise exception 'beeper_sync patch failed';
  end if;
  execute d;

  d := pg_get_functiondef('public.beeper_send(text, text)'::regprocedure);
  d := replace(d, $x$if not exists (select 1 from beeper_chats where user_id = auth.uid() and chat_id = p_chat and tag in ('organiser', 'team', 'local')) then$x$,
                  $x$if not private.beeper_readable(auth.uid(), p_chat) then$x$);
  if position('beeper_readable' in d) = 0 then raise exception 'beeper_send patch failed'; end if;
  execute d;

  d := pg_get_functiondef('public.beeper_tag_chat(text, text, uuid)'::regprocedure);
  d := replace(d, $x$  if p_tag is null or p_tag not in ('organiser', 'team', 'local') then
    delete$x$, $x$  if p_tag = 'other' then
    delete$x$);
  if position($x$if p_tag = 'other' then$x$ in d) = 0 then raise exception 'beeper_tag_chat patch failed'; end if;
  execute d;
end $$;
