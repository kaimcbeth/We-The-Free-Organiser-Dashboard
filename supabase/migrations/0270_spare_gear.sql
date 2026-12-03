-- Spare gear between communities (Kai, 3 Dec 2026: "I have a heap of spare
-- signs and equipment in Sydney that I'm not using … a team can list if they
-- are not using it and off for another team to be able to buy it with their
-- $450 grant (just pay for postage)"). Plan: Project doc claude/spare_gear_plan.md.
--
--   * A community offers gear from its inventory ("Not using this").
--   * Communities in the same country see it in Build Your Kit, priced at the
--     Australia Post postage (quoted by the postage-quote Edge Function).
--   * Locking in a kit with spare gear holds it (claim) and gives the giving
--     community a "Post it" action with the delivery address.
--   * Marked sent with the postage receipt: the refund shows on Grant
--     payments; the receiving community ticks "It arrived", which moves it
--     into their inventory and deletes the address.
--   * Not posted after 14 days: the receiving community can swap it for new.

create table if not exists public.spare_gear (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  item_key text not null check (char_length(item_key) <= 40),  -- guide item, e.g. signs
  inv_key text not null check (char_length(inv_key) <= 40),    -- inventory key, e.g. signs:best
  version text check (char_length(version) <= 40),            -- option label, e.g. Best
  name text not null check (char_length(name) between 1 and 100),
  quantity int not null check (quantity between 0 and 999),    -- still on offer (goes down when posted)
  condition text not null check (condition in ('like_new', 'good', 'well_used')),
  note text check (char_length(note) <= 300),
  from_postcode text not null check (from_postcode ~ '^[0-9]{4}$'),
  -- One item's parcel; several are stacked (height and weight × how many).
  length_cm numeric(6,1) not null check (length_cm > 0 and length_cm <= 200),
  width_cm numeric(6,1) not null check (width_cm > 0 and width_cm <= 200),
  height_cm numeric(6,1) not null check (height_cm > 0 and height_cm <= 200),
  weight_kg numeric(6,2) not null check (weight_kg > 0 and weight_kg <= 50),
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create unique index if not exists spare_gear_one_live
  on public.spare_gear (team_id, inv_key) where withdrawn_at is null;
alter table public.spare_gear enable row level security;
revoke all on public.spare_gear from anon, authenticated;

create table if not exists public.spare_gear_claims (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.spare_gear(id) on delete cascade,
  giver_team uuid not null references public.teams(id) on delete cascade,
  receiver_team uuid not null references public.teams(id) on delete cascade,
  quantity int not null check (quantity between 1 and 999),
  postage numeric(8,2),            -- the quote when the kit was locked in
  status text not null default 'held' check (status in ('held', 'sent', 'arrived', 'released')),
  claimed_at timestamptz not null default now(),
  claimed_by uuid,
  claimed_by_name text,
  -- Delivery address: only the giving community's organisers see it; wiped on arrival.
  ship_name text,
  ship_address text,
  ship_suburb text,
  ship_state text,
  ship_postcode text,
  sent_at timestamptz,
  sent_by_name text,
  tracking text,
  receipt_path text,
  postage_paid numeric(8,2),       -- from the receipt: what We The Free pays back
  refund_paid_at timestamptz,
  refund_paid_by_name text,
  arrived_at timestamptz,
  released_at timestamptz,
  release_reason text,             -- swapped / unlocked / withdrawn
  overdue_notified_at timestamptz
);
create index if not exists spare_claims_listing on public.spare_gear_claims (listing_id);
create index if not exists spare_claims_receiver on public.spare_gear_claims (receiver_team);
create index if not exists spare_claims_giver on public.spare_gear_claims (giver_team);
alter table public.spare_gear_claims enable row level security;
revoke all on public.spare_gear_claims from anon, authenticated;

alter table public.tasks
  add column if not exists spare_claim_id uuid references public.spare_gear_claims(id) on delete set null;

-- The two actions (made by the functions below, never on a schedule).
insert into task_kinds (kind, title, blurb, description, estimate_minutes, estimate_max_minutes,
  due_after_hours, sort_order, audience, core_role, schedule, default_enabled, importance, tier)
select 'spare_gear_post', 'Spare gear posted',
  'Another community locked in your spare gear: post it to them',
  'Another community picked gear you offered as spare in Build Your Kit. Pack it up, post it with Australia Post, then mark it sent with a photo of the postage receipt and the tracking number. We The Free pays the postage back.',
  20, 40, 168, 900, 'community', 'community_lead', 'special', true,
  (select coalesce(max(importance), 0) + 1 from task_kinds), 1
where not exists (select 1 from task_kinds where kind = 'spare_gear_post');
insert into task_kinds (kind, title, blurb, description, estimate_minutes, estimate_max_minutes,
  due_after_hours, sort_order, audience, core_role, schedule, default_enabled, importance, tier)
select 'spare_gear_arrived', 'Spare gear arrived',
  'Tick it off when the spare gear from another community arrives',
  'Another community posted you the spare gear from your kit. When it arrives, tick it off: it moves into your equipment inventory.',
  2, 5, 240, 901, 'community', 'community_lead', 'special', true,
  (select coalesce(max(importance), 0) + 1 from task_kinds), 2
where not exists (select 1 from task_kinds where kind = 'spare_gear_arrived');

-- Receipts: private bucket, <giver team>/<claim>/<file>.
insert into storage.buckets (id, name, public)
values ('spare-receipts', 'spare-receipts', false)
on conflict (id) do nothing;
drop policy if exists "spare gear receipts" on storage.objects;
create policy "spare gear receipts" on storage.objects for all to authenticated
  using (bucket_id = 'spare-receipts' and (private.is_global_staff()
    or private.is_team_organiser(((storage.foldername(name))[1])::uuid)))
  with check (bucket_id = 'spare-receipts'
    and private.is_team_organiser(((storage.foldername(name))[1])::uuid));

create or replace function private.team_city(p_team uuid)
returns text language sql stable security definer set search_path = public as $$
  select trim(split_part(name, ',', 1)) from teams where id = p_team;
$$;

-- How many are still free to claim.
create or replace function private.spare_available(p_listing uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, s.quantity - coalesce((select sum(c.quantity) from spare_gear_claims c
    where c.listing_id = s.id and c.status = 'held'), 0))::int
  from spare_gear s where s.id = p_listing;
$$;

-- Offer (or change) gear from the community's inventory.
create or replace function public.offer_spare_gear(
  p_team uuid, p_inv_key text, p_item_key text, p_version text, p_name text,
  p_quantity int, p_condition text, p_note text, p_postcode text,
  p_length numeric, p_width numeric, p_height numeric, p_weight numeric)
returns public.spare_gear language plpgsql security definer set search_path = public as $$
declare
  v_have int;
  v_held int;
  v_row spare_gear;
begin
  if not private.is_team_organiser(p_team) then
    raise exception 'Only organisers can offer the community''s gear.';
  end if;
  select coalesce(sum(quantity), 0) into v_have from gear_items
    where team_id = p_team and guide_key = p_inv_key;
  if v_have < 1 then raise exception 'That isn''t in your inventory.'; end if;
  if p_quantity < 1 or p_quantity > v_have then
    raise exception 'You can offer between 1 and %.', v_have;
  end if;
  select coalesce(sum(c.quantity), 0) into v_held from spare_gear_claims c
    join spare_gear s on s.id = c.listing_id
    where s.team_id = p_team and s.inv_key = p_inv_key and s.withdrawn_at is null and c.status = 'held';
  if p_quantity < v_held then
    raise exception '% already picked by another community: offer at least that many.', v_held;
  end if;
  insert into spare_gear (team_id, item_key, inv_key, version, name, quantity, condition, note,
    from_postcode, length_cm, width_cm, height_cm, weight_kg, created_by, created_by_name)
  values (p_team, p_item_key, p_inv_key, nullif(trim(p_version), ''), p_name, p_quantity, p_condition,
    nullif(trim(p_note), ''), p_postcode, p_length, p_width, p_height, p_weight, auth.uid(), private.my_name())
  on conflict (team_id, inv_key) where withdrawn_at is null do update set
    quantity = excluded.quantity, condition = excluded.condition, note = excluded.note,
    from_postcode = excluded.from_postcode, length_cm = excluded.length_cm,
    width_cm = excluded.width_cm, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
    version = excluded.version, name = excluded.name, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.withdraw_spare_gear(p_listing uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from spare_gear where id = p_listing;
  if v_team is null or not private.is_team_organiser(v_team) then
    raise exception 'Only the community''s organisers can stop offering it.';
  end if;
  if exists (select 1 from spare_gear_claims where listing_id = p_listing and status = 'held') then
    raise exception 'Another community is waiting on this: post it first.';
  end if;
  update spare_gear set withdrawn_at = now() where id = p_listing;
end $$;

-- The community's own offers and who's picked them (inventory page).
create or replace function public.my_spare_gear(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_team_organiser(p_team) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'item_key', s.item_key, 'inv_key', s.inv_key, 'version', s.version,
      'name', s.name, 'quantity', s.quantity, 'condition', s.condition, 'note', s.note,
      'from_postcode', s.from_postcode, 'length_cm', s.length_cm, 'width_cm', s.width_cm,
      'height_cm', s.height_cm, 'weight_kg', s.weight_kg,
      'available', private.spare_available(s.id),
      'claims', coalesce((select jsonb_agg(jsonb_build_object(
          'id', c.id, 'quantity', c.quantity, 'status', c.status,
          'to', private.team_city(c.receiver_team), 'claimed_at', c.claimed_at,
          'sent_at', c.sent_at) order by c.claimed_at)
        from spare_gear_claims c where c.listing_id = s.id and c.status in ('held', 'sent')), '[]'::jsonb))
      order by s.created_at)
    from spare_gear s where s.team_id = p_team and s.withdrawn_at is null), '[]'::jsonb);
end $$;

-- Spare gear another community in the same country could pick (Build Your Kit).
create or replace function public.spare_gear_available(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_country text;
begin
  if not private.is_team_organiser(p_team) then return '[]'::jsonb; end if;
  select private.team_country(name) into v_country from teams where id = p_team;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'item_key', s.item_key, 'inv_key', s.inv_key, 'version', s.version,
      'name', s.name, 'condition', s.condition, 'note', s.note,
      'from', private.team_city(s.team_id), 'available', private.spare_available(s.id))
      order by s.created_at)
    from spare_gear s join teams t on t.id = s.team_id
    where s.withdrawn_at is null and s.team_id <> p_team
      and private.team_country(t.name) = v_country
      and not coalesce(t.is_example, false) and not coalesce(t.is_practice, false)
      and private.spare_available(s.id) > 0), '[]'::jsonb);
end $$;

-- Lock in: hold the spare gear picked in the kit and tell the givers.
-- p_claims: [{listing, qty, postage}]; p_ship: {name, address, suburb, state, postcode}.
create or replace function public.claim_spare_gear(p_team uuid, p_claims jsonb, p_ship jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_c jsonb;
  v_s spare_gear;
  v_qty int;
  v_claim uuid;
  v_task uuid;
  v_country text;
  v_to text := private.team_city(p_team);
  v_out jsonb := '[]'::jsonb;
begin
  if not private.is_team_organiser(p_team) then
    raise exception 'Only organisers can lock in the kit.';
  end if;
  if jsonb_array_length(coalesce(p_claims, '[]'::jsonb)) = 0 then return v_out; end if;
  if coalesce(trim(p_ship->>'name'), '') = '' or coalesce(trim(p_ship->>'address'), '') = ''
     or coalesce(trim(p_ship->>'suburb'), '') = '' or coalesce(p_ship->>'postcode', '') !~ '^[0-9]{4}$' then
    raise exception 'Add who to send it to and the full address.';
  end if;
  select private.team_country(name) into v_country from teams where id = p_team;
  for v_c in select * from jsonb_array_elements(p_claims) loop
    select * into v_s from spare_gear where id = (v_c->>'listing')::uuid for update;
    v_qty := (v_c->>'qty')::int;
    if v_s.id is null or v_s.withdrawn_at is not null then
      raise exception 'Some spare gear in your kit isn''t on offer any more. Pick again.';
    end if;
    if v_s.team_id = p_team or private.team_country((select name from teams where id = v_s.team_id)) <> v_country then
      raise exception 'That spare gear isn''t on offer to your community.';
    end if;
    if v_qty < 1 or v_qty > private.spare_available(v_s.id) then
      raise exception 'Only % spare % left from %. Change it and lock in again.',
        private.spare_available(v_s.id), lower(v_s.name), private.team_city(v_s.team_id);
    end if;
    insert into spare_gear_claims (listing_id, giver_team, receiver_team, quantity, postage,
      claimed_by, claimed_by_name, ship_name, ship_address, ship_suburb, ship_state, ship_postcode)
    values (v_s.id, v_s.team_id, p_team, v_qty, nullif(v_c->>'postage', '')::numeric,
      auth.uid(), private.my_name(), trim(p_ship->>'name'), trim(p_ship->>'address'),
      trim(p_ship->>'suburb'), nullif(trim(p_ship->>'state'), ''), p_ship->>'postcode')
    returning id into v_claim;
    insert into tasks (team_id, kind, due_at, period, spare_claim_id, note)
    values (v_s.team_id, 'spare_gear_post', now() + interval '7 days', 'spare:' || v_claim, v_claim,
      format('Post %s %s to %s.', v_qty, lower(v_s.name), v_to))
    returning id into v_task;
    perform private.notify_team_organisers(v_s.team_id, 'spare_gear',
      format('%s picked your spare %s', v_to, lower(v_s.name)),
      format('Post %s to them within a week. The address is on the action.', v_qty), '/tasks');
    v_out := v_out || jsonb_build_object('id', v_claim, 'listing', v_s.id, 'qty', v_qty);
  end loop;
  return v_out;
end $$;

-- One claim, for the action cards. The address only for the giving
-- community's organisers (and finance) while it's on its way.
create or replace function public.spare_claim(p_claim uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c spare_gear_claims;
  s spare_gear;
  v_giver boolean;
begin
  select * into c from spare_gear_claims where id = p_claim;
  if c.id is null then return null; end if;
  v_giver := private.is_team_organiser(c.giver_team) or private.is_global_staff();
  if not (v_giver or private.is_team_organiser(c.receiver_team)) then return null; end if;
  select * into s from spare_gear where id = c.listing_id;
  return jsonb_build_object(
    'id', c.id, 'status', c.status, 'quantity', c.quantity, 'name', s.name,
    'version', s.version, 'item_key', s.item_key, 'condition', s.condition,
    'from', private.team_city(c.giver_team), 'to', private.team_city(c.receiver_team),
    'giver', private.is_team_organiser(c.giver_team), 'receiver', private.is_team_organiser(c.receiver_team),
    'giver_team', c.giver_team,
    'postage', c.postage, 'postage_paid', c.postage_paid, 'tracking', c.tracking,
    'claimed_at', c.claimed_at, 'sent_at', c.sent_at, 'arrived_at', c.arrived_at,
    'length_cm', s.length_cm, 'width_cm', s.width_cm, 'height_cm', s.height_cm, 'weight_kg', s.weight_kg,
    'ship', case when v_giver and c.status in ('held', 'sent') then jsonb_build_object(
      'name', c.ship_name, 'address', c.ship_address, 'suburb', c.ship_suburb,
      'state', c.ship_state, 'postcode', c.ship_postcode) end);
end $$;

-- The receiving community's claims (Build Your Kit status lines).
create or replace function public.my_spare_claims(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_team_organiser(p_team) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'listing', c.listing_id, 'item_key', s.item_key, 'inv_key', s.inv_key,
      'name', s.name, 'quantity', c.quantity, 'status', c.status,
      'from', private.team_city(c.giver_team), 'postage', c.postage, 'tracking', c.tracking,
      'claimed_at', c.claimed_at, 'sent_at', c.sent_at, 'arrived_at', c.arrived_at,
      'overdue', c.status = 'held' and c.claimed_at < now() - interval '14 days')
      order by c.claimed_at)
    from spare_gear_claims c join spare_gear s on s.id = c.listing_id
    where c.receiver_team = p_team and c.status in ('held', 'sent', 'arrived')), '[]'::jsonb);
end $$;

-- Posted: the receipt and tracking number, then the refund is due.
create or replace function public.mark_spare_sent(p_claim uuid, p_tracking text, p_receipt text, p_paid numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  c spare_gear_claims;
  s spare_gear;
  v_left int := 0;
  g record;
  v_take int;
begin
  select * into c from spare_gear_claims where id = p_claim for update;
  if c.id is null or not private.is_team_organiser(c.giver_team) then
    raise exception 'Only the giving community''s organisers can mark it sent.';
  end if;
  if c.status <> 'held' then raise exception 'This one''s already been marked sent.'; end if;
  if coalesce(p_receipt, '') not like c.giver_team || '/' || c.id || '/%' then
    raise exception 'Add a photo of the postage receipt.';
  end if;
  if p_paid is null or p_paid <= 0 or p_paid > 500 then
    raise exception 'Add what the postage cost (from the receipt).';
  end if;
  select * into s from spare_gear where id = c.listing_id for update;
  update spare_gear_claims set status = 'sent', sent_at = now(), sent_by_name = private.my_name(),
    tracking = nullif(trim(p_tracking), ''), receipt_path = p_receipt, postage_paid = round(p_paid, 2)
  where id = c.id;
  -- Off the offer and out of the giver's inventory.
  update spare_gear set quantity = greatest(0, quantity - c.quantity), updated_at = now(),
    withdrawn_at = case when quantity - c.quantity <= 0 then now() else withdrawn_at end
  where id = s.id;
  v_left := c.quantity;
  for g in select id, quantity from gear_items where team_id = c.giver_team and guide_key = s.inv_key
    order by quantity loop
    exit when v_left <= 0;
    v_take := least(v_left, g.quantity);
    if v_take >= g.quantity then delete from gear_items where id = g.id;
    else update gear_items set quantity = quantity - v_take where id = g.id; end if;
    v_left := v_left - v_take;
  end loop;
  update tasks set done_at = now(), done_by = auth.uid()
    where spare_claim_id = c.id and kind = 'spare_gear_post' and done_at is null;
  insert into tasks (team_id, kind, due_at, period, spare_claim_id, note)
  values (c.receiver_team, 'spare_gear_arrived', now() + interval '10 days', 'spare-in:' || c.id, c.id,
    format('%s %s from %s%s.', c.quantity, lower(s.name), private.team_city(c.giver_team),
      case when nullif(trim(p_tracking), '') is not null then ', tracking ' || trim(p_tracking) else '' end));
  perform private.notify_team_organisers(c.receiver_team, 'spare_gear',
    format('Your spare %s is on its way', lower(s.name)),
    format('%s posted %s.%s Tick it off when it arrives.', private.team_city(c.giver_team), c.quantity,
      case when nullif(trim(p_tracking), '') is not null then ' Tracking: ' || trim(p_tracking) || '.' else '' end),
    '/tasks');
  perform private.notify_global_staff('spare_gear',
    format('Postage refund to %s: $%s', private.team_city(c.giver_team), to_char(round(p_paid, 2), 'FM999990.00')),
    format('%s posted %s %s to %s. Receipt on Grant payments.', private.team_city(c.giver_team),
      c.quantity, lower(s.name), private.team_city(c.receiver_team)),
    '/grant-payments');
end $$;

-- Arrived: into the receiving community's inventory; the address is deleted.
create or replace function public.mark_spare_arrived(p_claim uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c spare_gear_claims;
  s spare_gear;
  v_row uuid;
begin
  select * into c from spare_gear_claims where id = p_claim for update;
  if c.id is null or not private.is_team_organiser(c.receiver_team) then
    raise exception 'Only the receiving community''s organisers can tick this off.';
  end if;
  if c.status <> 'sent' then raise exception 'It hasn''t been marked as posted yet.'; end if;
  select * into s from spare_gear where id = c.listing_id;
  update spare_gear_claims set status = 'arrived', arrived_at = now(),
    ship_name = null, ship_address = null, ship_suburb = null, ship_state = null, ship_postcode = null
  where id = c.id;
  select id into v_row from gear_items where team_id = c.receiver_team and guide_key = s.inv_key
    order by created_at limit 1;
  if v_row is null then
    insert into gear_items (team_id, name, guide_key, quantity, condition, notes)
    values (c.receiver_team, s.name, s.inv_key, c.quantity,
      case s.condition when 'well_used' then 'fair' else 'good' end,
      format('Spare from %s (%s).', private.team_city(c.giver_team), to_char(now(), 'FMMonth YYYY')));
  else
    update gear_items set quantity = least(999, quantity + c.quantity) where id = v_row;
  end if;
  update tasks set done_at = now(), done_by = auth.uid()
    where spare_claim_id = c.id and kind = 'spare_gear_arrived' and done_at is null;
end $$;

-- Not posted after 14 days: swap it for new in the locked kit (the app sends
-- the item's new row and the kit's new total).
create or replace function public.swap_spare_claim(p_claim uuid, p_item jsonb, p_total numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  c spare_gear_claims;
  s spare_gear;
begin
  select * into c from spare_gear_claims where id = p_claim for update;
  if c.id is null or not private.is_team_organiser(c.receiver_team) then
    raise exception 'Only your community''s organisers can swap it.';
  end if;
  if c.status <> 'held' or c.claimed_at > now() - interval '14 days' then
    raise exception 'You can swap it once it''s been 14 days without being posted.';
  end if;
  select * into s from spare_gear where id = c.listing_id;
  update spare_gear_claims set status = 'released', released_at = now(), release_reason = 'swapped',
    ship_name = null, ship_address = null, ship_suburb = null, ship_state = null, ship_postcode = null
  where id = c.id;
  update tasks set dismissed_at = now()
    where spare_claim_id = c.id and kind = 'spare_gear_post' and done_at is null and dismissed_at is null;
  update team_kits set
    items = (select coalesce(jsonb_agg(case when e->>'key' = p_item->>'key' then p_item else e end), '[]'::jsonb)
             from jsonb_array_elements(items) e),
    total = coalesce(p_total, total)
  where team_id = c.receiver_team;
  perform private.notify_team_organisers(c.giver_team, 'spare_gear',
    format('%s swapped your spare %s for a new one', private.team_city(c.receiver_team), lower(s.name)),
    'It wasn''t posted within 14 days, so it''s back on offer.', '/resources/equipment');
end $$;

-- Unlocking a kit lets its spare gear go again (if it hasn't been posted).
create or replace function private.spare_release_on_unlock()
returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  if old.locked_at is not null and new.locked_at is null then
    for c in select cl.id, cl.giver_team, s.name from spare_gear_claims cl
      join spare_gear s on s.id = cl.listing_id
      where cl.receiver_team = new.team_id and cl.status = 'held' loop
      update spare_gear_claims set status = 'released', released_at = now(), release_reason = 'unlocked',
        ship_name = null, ship_address = null, ship_suburb = null, ship_state = null, ship_postcode = null
      where id = c.id;
      update tasks set dismissed_at = now()
        where spare_claim_id = c.id and kind = 'spare_gear_post' and done_at is null and dismissed_at is null;
      perform private.notify_team_organisers(c.giver_team, 'spare_gear',
        format('No need to post the spare %s to %s', lower(c.name), private.team_city(new.team_id)),
        'They changed their kit, so it''s back on offer.', '/resources/equipment');
    end loop;
  end if;
  return new;
end $$;
create or replace trigger team_kits_spare_release after update of locked_at on public.team_kits
  for each row execute function private.spare_release_on_unlock();

-- Finance: postage refunds (Grant payments page).
create or replace function public.spare_refunds_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Only We The Free finance can see this.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'giver_team', c.giver_team, 'from', private.team_city(c.giver_team),
      'to', private.team_city(c.receiver_team), 'name', s.name, 'quantity', c.quantity,
      'postage', c.postage, 'postage_paid', c.postage_paid, 'tracking', c.tracking,
      'receipt_path', c.receipt_path, 'sent_at', c.sent_at, 'sent_by_name', c.sent_by_name,
      'arrived_at', c.arrived_at, 'refund_paid_at', c.refund_paid_at,
      'refund_paid_by_name', c.refund_paid_by_name,
      'bank_on_file', exists (select 1 from grant_bank_details b
        where b.team_id = c.giver_team and b.bsb is not null))
      order by c.refund_paid_at nulls first, c.sent_at)
    from spare_gear_claims c join spare_gear s on s.id = c.listing_id
    where c.status in ('sent', 'arrived')
      and (c.refund_paid_at is null or c.refund_paid_at > now() - interval '60 days')), '[]'::jsonb);
end $$;

create or replace function public.mark_spare_refund_paid(p_claim uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare c spare_gear_claims;
begin
  if not private.is_global_staff() then raise exception 'Only We The Free finance can do this.'; end if;
  select * into c from spare_gear_claims where id = p_claim;
  if c.id is null or c.status not in ('sent', 'arrived') then raise exception 'Nothing to pay back here.'; end if;
  update spare_gear_claims set
    refund_paid_at = case when p_paid then now() end,
    refund_paid_by_name = case when p_paid then private.my_name() end
  where id = c.id;
  if p_paid then
    perform private.notify_team_organisers(c.giver_team, 'spare_gear',
      format('Postage paid back: $%s', to_char(c.postage_paid, 'FM999990.00')),
      'We The Free paid back the postage for the spare gear you sent.', '/resources/equipment');
  end if;
end $$;

-- Daily: tell the receiving community when spare gear hasn't been posted
-- after 14 days (they can swap it for new in Build Your Kit).
create or replace function private.spare_gear_overdue()
returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select cl.id, cl.receiver_team, cl.giver_team, s.name from spare_gear_claims cl
    join spare_gear s on s.id = cl.listing_id
    where cl.status = 'held' and cl.claimed_at < now() - interval '14 days' and cl.overdue_notified_at is null loop
    update spare_gear_claims set overdue_notified_at = now() where id = c.id;
    perform private.notify_team_organisers(c.receiver_team, 'spare_gear',
      format('Your spare %s from %s hasn''t been posted', lower(c.name), private.team_city(c.giver_team)),
      'It''s been 14 days. You can swap it for a new one in Build Your Kit.', '/resources/equipment');
  end loop;
end $$;
select cron.schedule('spare-gear-overdue', '19 * * * *', 'select private.spare_gear_overdue()');

grant execute on function public.offer_spare_gear(uuid, text, text, text, text, int, text, text, text, numeric, numeric, numeric, numeric) to authenticated;
grant execute on function public.withdraw_spare_gear(uuid) to authenticated;
grant execute on function public.my_spare_gear(uuid) to authenticated;
grant execute on function public.spare_gear_available(uuid) to authenticated;
grant execute on function public.claim_spare_gear(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.spare_claim(uuid) to authenticated;
grant execute on function public.my_spare_claims(uuid) to authenticated;
grant execute on function public.mark_spare_sent(uuid, text, text, numeric) to authenticated;
grant execute on function public.mark_spare_arrived(uuid) to authenticated;
grant execute on function public.swap_spare_claim(uuid, jsonb, numeric) to authenticated;
grant execute on function public.spare_refunds_list() to authenticated;
grant execute on function public.mark_spare_refund_paid(uuid, boolean) to authenticated;
revoke execute on function public.offer_spare_gear(uuid, text, text, text, text, int, text, text, text, numeric, numeric, numeric, numeric) from anon;
revoke execute on function public.withdraw_spare_gear(uuid) from anon;
revoke execute on function public.my_spare_gear(uuid) from anon;
revoke execute on function public.spare_gear_available(uuid) from anon;
revoke execute on function public.claim_spare_gear(uuid, jsonb, jsonb) from anon;
revoke execute on function public.spare_claim(uuid) from anon;
revoke execute on function public.my_spare_claims(uuid) from anon;
revoke execute on function public.mark_spare_sent(uuid, text, text, numeric) from anon;
revoke execute on function public.mark_spare_arrived(uuid) from anon;
revoke execute on function public.swap_spare_claim(uuid, jsonb, numeric) from anon;
revoke execute on function public.spare_refunds_list() from anon;
revoke execute on function public.mark_spare_refund_paid(uuid, boolean) from anon;
