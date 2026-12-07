-- My Desk (Kai, 7 Dec 2026): "a brief preview on each card from ai … a
-- summary of the message" and "mark as read for some chats that don't
-- require a reply".
-- gist: one line saying what they want, written by desk-flag along with the
-- pressing verdict (so it's cached per email and per chat activity).
-- 'read' on desk_chat_flags: Kai marked this chat's latest activity as dealt
-- with; new activity brings it back (desk-flag judges it again).

alter table public.desk_emails add column if not exists gist text;
alter table public.desk_chat_flags add column if not exists gist text;

alter table public.desk_chat_flags drop constraint if exists desk_chat_flags_flag_check;
alter table public.desk_chat_flags add constraint desk_chat_flags_flag_check
  check (flag in ('pressing', 'not', 'dismissed', 'read'));

create or replace function public.desk_chat_read(p_chat text)
returns void language sql security definer set search_path = public as $$
  insert into desk_chat_flags (user_id, chat_id, activity, flag, flagged_at)
  select c.user_id, c.chat_id, c.last_activity, 'read', now()
  from beeper_chats c where c.user_id = auth.uid() and c.chat_id = p_chat
  on conflict (user_id, chat_id) do update
    set activity = excluded.activity, flag = 'read', flagged_at = now();
$$;
revoke all on function public.desk_chat_read(text) from public, anon;
grant execute on function public.desk_chat_read(text) to authenticated;

create or replace function public.desk_flag_queue()
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from (
    select l.user_id,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', e.msg_id, 'from', coalesce(e.from_name, e.from_email),
          'fromEmail', e.from_email, 'subject', e.subject,
          'snippet', e.snippet, 'at', e.received_at) order by e.received_at desc), '[]')
        from (select * from desk_emails e where e.user_id = l.user_id
                and (e.flag is null or e.gist is null)
              order by e.received_at desc limit 40) e) as emails,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', c.chat_id, 'title', c.title, 'network', c.network, 'unread', c.unread,
          'tag', c.tag, 'activity', c.last_activity,
          'messages', (select coalesce(jsonb_agg(jsonb_build_object(
                'from', m.sender_name, 'text', left(m.body, 400), 'at', m.sent_at)
                order by m.sent_at), '[]')
              from (select * from beeper_messages m
                    where m.user_id = c.user_id and m.chat_id = c.chat_id and not m.is_mine
                      and (c.last_mine_at is null or m.sent_at > c.last_mine_at)
                    order by m.sent_at desc limit 6) m),
          'preview', case when c.preview_mine then null else left(c.preview, 400) end)), '[]')
        from (select c.* from beeper_chats c
              left join desk_chat_flags f on f.user_id = c.user_id and f.chat_id = c.chat_id
              where c.user_id = l.user_id and c.unread > 0
                and coalesce(c.tag, '') <> 'other'
                and (f.chat_id is null or f.activity is distinct from c.last_activity
                     or (f.gist is null and f.flag <> 'read'))
              order by c.last_activity desc nulls last limit 40) c) as chats
    from desk_links l
    join organisers o on o.id = l.user_id and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null)
  ) q
  where jsonb_array_length(q.emails) > 0 or jsonb_array_length(q.chats) > 0;
$function$;

create or replace function public.desk_save_flags(p_user uuid, p_emails jsonb, p_chats jsonb)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  update desk_emails d set
    flag = coalesce(d.flag, case when (e->>'pressing')::boolean then 'pressing' else 'not' end),
    flag_reason = case when d.flag is null then left(e->>'reason', 200) else d.flag_reason end,
    flagged_at = coalesce(d.flagged_at, now()),
    gist = coalesce(left(e->>'gist', 160), '')
  from jsonb_array_elements(coalesce(p_emails, '[]')) e
  where d.user_id = p_user and d.msg_id = e->>'id' and (d.flag is null or d.gist is null);

  insert into desk_chat_flags (user_id, chat_id, activity, flag, flag_reason, flagged_at, gist)
  select p_user, c.chat_id, c.last_activity,
    case when (e->>'pressing')::boolean then 'pressing' else 'not' end,
    left(e->>'reason', 200), now(), coalesce(left(e->>'gist', 160), '')
  from jsonb_array_elements(coalesce(p_chats, '[]')) e
  join beeper_chats c on c.user_id = p_user and c.chat_id = e->>'id'
  on conflict (user_id, chat_id) do update set activity = excluded.activity,
    flag = case when desk_chat_flags.flag in ('dismissed', 'read')
                 and desk_chat_flags.activity is not distinct from excluded.activity
            then desk_chat_flags.flag else excluded.flag end,
    flag_reason = excluded.flag_reason, flagged_at = now(), gist = excluded.gist;
end $function$;
