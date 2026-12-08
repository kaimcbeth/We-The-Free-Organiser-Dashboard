-- 0308: photos in chat replies from My Desk (Kai, 9 Dec 2026: "Want to be
-- able to attach images to the chats"). The Hub queues the photo (a shrunk
-- JPEG as base64) with the reply; the helper on the computer uploads it to
-- Beeper (/v1/assets/upload/base64) and sends it. The photo is dropped from
-- the queue once it's sent. Safe to run more than once.

alter table public.beeper_outbox
  add column if not exists image text,
  add column if not exists image_name text,
  add column if not exists image_w int,
  add column if not exists image_h int;

create or replace function public.beeper_send_image(
  p_chat text, p_body text, p_image text, p_name text default 'photo.jpg',
  p_w int default null, p_h int default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare v uuid;
begin
  if not private.can_use_beeper() then raise exception 'not allowed'; end if;
  if not private.beeper_readable(auth.uid(), p_chat) then
    raise exception 'only organiser or WTF team chats';
  end if;
  if coalesce(p_image, '') = '' or length(p_image) > 4000000 then
    raise exception 'photo missing or too big';
  end if;
  insert into beeper_outbox (user_id, chat_id, body, image, image_name, image_w, image_h)
  values (auth.uid(), p_chat, trim(coalesce(p_body, '')), p_image,
          left(coalesce(nullif(p_name, ''), 'photo.jpg'), 120), p_w, p_h)
  returning id into v;
  return v;
end $$;

grant execute on function public.beeper_send_image(text, text, text, text, int, int) to authenticated;

-- beeper_sync: hand the photo to the helper (only helpers new enough to send
-- it; older ones update themselves within the hour) and drop it once sent.
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.beeper_sync(text,jsonb,jsonb,jsonb,text)'::regprocedure);
  if position('image_name' in d) > 0 then return; end if;
  d := replace(d,
    $a$sent_at = case when (s->>'ok')::boolean then now() else null end$a$,
    $a$sent_at = case when (s->>'ok')::boolean then now() else null end,
           image = case when (s->>'ok')::boolean then null else image end$a$);
  d := replace(d,
    $a$and created_at > now() - interval '1 day'
    returning id, chat_id, body, created_at)$a$,
    $a$and created_at > now() - interval '1 day'
       and (image is null or (select left(coalesce(helper_version, ''), 11) from beeper_links
                               where user_id = v_user) >= '2026-12-09a')
    returning id, chat_id, body, created_at, image, image_name, image_w, image_h)$a$);
  d := replace(d,
    $a$jsonb_build_object('id', id, 'chat', chat_id, 'body', body)$a$,
    $a$jsonb_strip_nulls(jsonb_build_object('id', id, 'chat', chat_id, 'body', body,
      'image', image, 'imageName', image_name, 'w', image_w, 'h', image_h))$a$);
  if position('image_name' in d) = 0 or position('2026-12-09a' in d) = 0 then
    raise exception 'beeper_sync did not look as expected; nothing changed';
  end if;
  execute d;
end $do$;
