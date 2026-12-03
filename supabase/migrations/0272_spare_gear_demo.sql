-- Spare gear on the public Build Your Kit demo (Kai, 3 Dec 2026: "I want to
-- be able to use this with the demo"): anyone can see what's on offer in a
-- country (no community names beyond the city, no addresses). The demo
-- never holds anything.
create or replace function public.spare_gear_on_offer(p_country text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'item_key', s.item_key, 'inv_key', s.inv_key, 'version', s.version,
      'name', s.name, 'condition', s.condition, 'note', s.note,
      'from', private.team_city(s.team_id), 'available', private.spare_available(s.id))
      order by s.created_at), '[]'::jsonb)
  from spare_gear s join teams t on t.id = s.team_id
  where s.withdrawn_at is null
    and private.team_country(t.name) = p_country
    and not coalesce(t.is_example, false) and not coalesce(t.is_practice, false)
    and private.spare_available(s.id) > 0;
$$;
grant execute on function public.spare_gear_on_offer(text) to anon, authenticated;
