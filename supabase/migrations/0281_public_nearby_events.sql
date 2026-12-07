-- Nearby communities on the public events link (Kai, 7 Dec 2026: "if I am
-- showing events of nearby teams in my events view I also want them to show
-- up there"). The Events tab's Nearby communities choice is now saved on the
-- community (was a per-device cookie), and public_events returns those
-- communities' upcoming events under 'nearby' (own events stay in 'events',
-- so the public graphic maker and share pages are unchanged).
alter table public.teams add column if not exists nearby_km integer
  check (nearby_km is null or nearby_km between 0 and 300);

create or replace function public.set_team_nearby_km(p_team_id uuid, p_km integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_team_organiser(p_team_id) then
    raise exception 'Only organisers can change this';
  end if;
  update teams set nearby_km = least(greatest(coalesce(p_km, 0), 0), 300)
  where id = p_team_id;
end;
$$;
revoke execute on function public.set_team_nearby_km(uuid, integer) from public, anon;
grant execute on function public.set_team_nearby_km(uuid, integer) to authenticated;

create or replace function public.public_events(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'team', jsonb_build_object('name', t.name, 'slug', t.slug,
                               'timezone', coalesce(t.timezone, 'Australia/Sydney'),
                               'url', t.activism_team_url),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
        'venue', e.venue, 'address', e.address, 'moved_to', e.moved_to,
        'description', left(e.description, 600), 'image_url', e.image_url,
        'url', e.source_url) order by e.starts_at)
      from (select * from events
            where team_id = t.id
              and coalesce(ends_at, starts_at + interval '3 hours') > now()
              and starts_at < now() + interval '120 days'
            order by starts_at limit 40) e), '[]'::jsonb),
    'nearby', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
        'venue', e.venue, 'address', e.address, 'moved_to', e.moved_to,
        'description', left(e.description, 600), 'image_url', e.image_url,
        'url', e.source_url, 'community', e.community, 'km', e.km) order by e.starts_at)
      from (select ev.*, split_part(n.name, ',', 1) as community, n.km
            from (select o.id, o.name,
                    round(6371 * acos(least(1, greatest(-1,
                      cos(radians(t.lat)) * cos(radians(o.lat)) * cos(radians(o.lng) - radians(t.lng))
                      + sin(radians(t.lat)) * sin(radians(o.lat))))))::int as km
                  from teams o
                  where coalesce(t.nearby_km, 0) > 0
                    and o.id <> t.id and o.lat is not null and t.lat is not null
                    and not coalesce(o.is_example, false) and not coalesce(o.is_practice, false)) n
            join events ev on ev.team_id = n.id
            where n.km <= t.nearby_km
              and coalesce(ev.ends_at, ev.starts_at + interval '3 hours') > now()
              and ev.starts_at < now() + interval '120 days'
              and not coalesce(ev.time_unknown, false)
            order by ev.starts_at limit 40) e), '[]'::jsonb))
  from teams t
  where t.slug = p_slug and not t.is_example and not t.is_practice;
$$;
grant execute on function public.public_events(text) to anon, authenticated;

-- Sydney: Kai shows nearby communities at 50 km (Manly 11 km, Parramatta 20 km).
update public.teams set nearby_km = 50 where slug = 'sydney-au';
