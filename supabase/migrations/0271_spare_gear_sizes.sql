-- Spare gear in several sizes (Kai, 3 Dec 2026: "Give me an option to have
-- both a1, a2 and a0 signs"): one live listing per community, inventory item
-- and name (the size goes in the name, e.g. "Handheld Signs (A1)"), and the
-- sizes together can't add up to more than the community has.
create unique index if not exists spare_gear_one_live_name
  on public.spare_gear (team_id, inv_key, name) where withdrawn_at is null;
drop index if exists public.spare_gear_one_live;

create or replace function public.offer_spare_gear(
  p_team uuid, p_inv_key text, p_item_key text, p_version text, p_name text,
  p_quantity int, p_condition text, p_note text, p_postcode text,
  p_length numeric, p_width numeric, p_height numeric, p_weight numeric)
returns public.spare_gear language plpgsql security definer set search_path = public as $$
declare
  v_have int;
  v_other int;
  v_held int;
  v_row spare_gear;
begin
  if not private.is_team_organiser(p_team) then
    raise exception 'Only organisers can offer the community''s gear.';
  end if;
  select coalesce(sum(quantity), 0) into v_have from gear_items
    where team_id = p_team and guide_key = p_inv_key;
  if v_have < 1 then raise exception 'That isn''t in your inventory.'; end if;
  -- Other sizes of the same item already on offer.
  select coalesce(sum(quantity), 0) into v_other from spare_gear
    where team_id = p_team and inv_key = p_inv_key and withdrawn_at is null and name <> p_name;
  if p_quantity < 1 or p_quantity + v_other > v_have then
    raise exception 'You can offer between 1 and % (you have %, % already on offer in other sizes).',
      greatest(0, v_have - v_other), v_have, v_other;
  end if;
  select coalesce(sum(c.quantity), 0) into v_held from spare_gear_claims c
    join spare_gear s on s.id = c.listing_id
    where s.team_id = p_team and s.inv_key = p_inv_key and s.name = p_name
      and s.withdrawn_at is null and c.status = 'held';
  if p_quantity < v_held then
    raise exception '% already picked by another community: offer at least that many.', v_held;
  end if;
  insert into spare_gear (team_id, item_key, inv_key, version, name, quantity, condition, note,
    from_postcode, length_cm, width_cm, height_cm, weight_kg, created_by, created_by_name)
  values (p_team, p_item_key, p_inv_key, nullif(trim(p_version), ''), p_name, p_quantity, p_condition,
    nullif(trim(p_note), ''), p_postcode, p_length, p_width, p_height, p_weight, auth.uid(), private.my_name())
  on conflict (team_id, inv_key, name) where withdrawn_at is null do update set
    quantity = excluded.quantity, condition = excluded.condition, note = excluded.note,
    from_postcode = excluded.from_postcode, length_cm = excluded.length_cm,
    width_cm = excluded.width_cm, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
    version = excluded.version, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;
