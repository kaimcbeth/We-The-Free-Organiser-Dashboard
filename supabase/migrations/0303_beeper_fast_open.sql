-- Chats open fast + summaries (Kai, 8 Dec 2026: "Loading is soooo slow",
-- "Add a summarise chat button for past day, week and month").
-- open_at: the chat was just opened on the Hub, so the helper fetches it
-- before anything else. history_want: fetch older messages back to this time
-- (for Summarise). Kept messages per chat raised from 40 to 300.

alter table public.beeper_chats
  add column if not exists open_at timestamptz,
  add column if not exists history_want timestamptz;

create or replace function public.beeper_open(p_chat text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update beeper_chats set open_at = now(), messages_synced_at = null
   where user_id = auth.uid() and chat_id = p_chat
     and private.beeper_readable(auth.uid(), p_chat);
end $$;
revoke all on function public.beeper_open(text) from public, anon;
grant execute on function public.beeper_open(text) to authenticated;

create or replace function public.beeper_history(p_chat text, p_since timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  update beeper_chats set history_want = greatest(p_since, now() - interval '35 days'), open_at = now()
   where user_id = auth.uid() and chat_id = p_chat
     and private.beeper_readable(auth.uid(), p_chat);
end $$;
revoke all on function public.beeper_history(text, timestamptz) from public, anon;
grant execute on function public.beeper_history(text, timestamptz) to authenticated;

-- The helper says it has gone back as far as it could.
create or replace function public.beeper_history_done(p_token text, p_chat text)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select user_id into v_user from beeper_links where token = p_token;
  if v_user is null then raise exception 'unknown link'; end if;
  update beeper_chats set history_want = null where user_id = v_user and chat_id = p_chat;
end $$;
grant execute on function public.beeper_history_done(text, text) to anon, authenticated;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.beeper_sync'::regproc);
  d := replace(d, 'where r.rn > 40);', 'where r.rn > 300);');
  d := replace(d,
    'order by (tag is null and auto_peek) asc, last_activity desc nulls last limit 25',
    'order by (open_at > now() - interval ''5 minutes'') is true desc, (tag is null and auto_peek) asc, last_activity desc nulls last limit 25');
  d := replace(d,
    'return jsonb_build_object(''want'', v_want, ''outbox'', v_out);',
    'return jsonb_build_object(''want'', v_want, ''outbox'', v_out, ''history'', (
    select coalesce(jsonb_agg(jsonb_build_object(''chat'', chat_id, ''since'', history_want)), ''[]'')
      from (select chat_id, history_want from beeper_chats
             where user_id = v_user and history_want is not null
               and private.beeper_readable(v_user, chat_id)
             order by open_at desc nulls last limit 3) h));');
  if d not like '%r.rn > 300%' or d not like '%open_at > now()%' or d not like '%''history''%' then
    raise exception 'beeper_sync text changed; patch by hand';
  end if;
  execute d;
end $$;
