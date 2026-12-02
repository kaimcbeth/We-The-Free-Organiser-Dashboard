-- Upload links get the Photo Hub's details (Kai, 2 Dec 2026: "Add the full
-- suite of tagging and stuff to the link for the photo hub"): which event,
-- when they were taken, a note, tags, and "not for promo".

-- The public page's info now also lists the community's events (last year to
-- the next fortnight) so people can say which one, when the link isn't
-- already for one event.
create or replace function public.photo_drop_info(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
           'team_id', l.team_id,
           'event_id', l.event_id,
           'community', t.name,
           'event', e.title,
           'expires_at', l.expires_at,
           'timezone', t.timezone,
           'events', case when l.event_id is null then coalesce((
             select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'starts_at', x.starts_at)
                              order by x.starts_at desc)
               from (select ev.id, ev.title, ev.starts_at
                       from events ev
                      where ev.team_id = l.team_id
                        and ev.starts_at > now() - interval '365 days'
                        and ev.starts_at < now() + interval '14 days'
                      order by ev.starts_at desc
                      limit 300) x), '[]'::jsonb)
             else '[]'::jsonb end)
    from private.live_drop(p_token) l
    join teams t on t.id = l.team_id
    left join events e on e.id = l.event_id
   where l.token is not null;
$$;

drop function if exists public.add_dropped_photo(text, text, int, int, text, text);

-- p_details (all optional): event_id (one of the community's events; only
-- when the link isn't for one event), taken_year, taken_month, caption,
-- tags, no_promo.
create or replace function public.add_dropped_photo(p_token text, p_path text, p_width int, p_height int,
                                                    p_phash text, p_name text, p_details jsonb default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_link photo_drop_links;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  v_event uuid;
  v_year int;
  v_month int;
  v_tags text[];
begin
  v_link := private.live_drop(p_token);
  if v_link.token is null then return 'ended'; end if;
  if not public.photo_drop_path_ok(p_path) or substr(split_part(p_path, '/', 3), 6, 32) <> p_token then
    return 'bad';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'event-photos' and name = p_path) then
    return 'missing';
  end if;

  v_event := v_link.event_id;
  if v_event is null and coalesce(d->>'event_id', '') ~ '^[0-9a-f-]{36}$' then
    select id into v_event from events
     where id = (d->>'event_id')::uuid and team_id = v_link.team_id;
  end if;
  if v_event is null then
    v_year := case when coalesce(d->>'taken_year', '') ~ '^\d{4}$' then (d->>'taken_year')::int end;
    if v_year is not null and (v_year < 1990 or v_year > 2100) then v_year := null; end if;
    v_month := case when coalesce(d->>'taken_month', '') ~ '^\d{1,2}$' then (d->>'taken_month')::int end;
    if v_year is null or v_month is null or v_month < 1 or v_month > 12 then v_month := null; end if;
  end if;
  select coalesce(array_agg(distinct t), '{}') into v_tags
    from jsonb_array_elements_text(coalesce(d->'tags', '[]'::jsonb)) t
   where t = any (array['outreach', 'group', 'volunteers', 'watching', 'reaction', 'community', 'sign', 'training']);

  insert into event_photos (team_id, event_id, path, width, height, phash, uploaded_by, dropped_by,
                            taken_year, taken_month, caption, tags, no_promo)
  values (v_link.team_id, v_event, p_path, p_width, p_height,
          nullif(p_phash, ''), null, nullif(left(trim(p_name), 60), ''),
          v_year, v_month, nullif(left(trim(coalesce(d->>'caption', '')), 120), ''),
          v_tags, coalesce(d->>'no_promo', '') = 'true')
  on conflict (path) do nothing;
  update photo_drop_links set uploads = uploads + 1 where token = p_token;
  return 'ok';
end $$;

grant execute on function public.add_dropped_photo(text, text, int, int, text, text, jsonb) to anon, authenticated;
