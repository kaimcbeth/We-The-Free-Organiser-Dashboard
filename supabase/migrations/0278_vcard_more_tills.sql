-- V-Card partner shops on more tills (Kai, 7 Dec 2026: "Can we setup for square
-- please?", then "Build them all"): Square (incl. Square for Restaurants),
-- Shopify POS, Lightspeed Restaurant (O-Series, ex-Kounta), Loyverse, Epos Now.
-- Lightspeed Retail (X-Series) keeps finding the V-Card *customer*; the other
-- tills can't attach a customer from a scanned code, so the shop adds a $0 item
-- "We The Free V-Card" with the barcode/SKU WTF-VCARD. Scanning the member's
-- card adds it to the sale, and the monthly count adds up the sales that have it.
-- Safe to run more than once.

drop table if exists public.vcard_square_tokens;  -- from a first draft
alter table public.vcard_partners drop constraint if exists vcard_partners_pos_check;
alter table public.vcard_partners
  add constraint vcard_partners_pos_check check (pos in
    ('lightspeed', 'square', 'shopify', 'lightspeed_restaurant', 'loyverse', 'eposnow')),
  add column if not exists pos_account text,   -- Shopify shop, Square merchant, O-Series company…
  add column if not exists pos_item_id text;   -- the V-Card item, once found
alter table public.vcard_partners
  drop column if exists sq_merchant_id,
  drop column if exists sq_variation_id,
  drop column if exists sq_location_ids;

create table if not exists public.vcard_pos_tokens (
  partner_id uuid primary key references public.vcard_partners(id) on delete cascade,
  pos text not null,
  access_token text not null,     -- or the API key (Loyverse, Epos Now)
  refresh_token text,             -- or the API secret (Epos Now)
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.vcard_pos_tokens enable row level security;
revoke all on public.vcard_pos_tokens from anon, authenticated;

create or replace function public.vcard_partners_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'suburb', p.suburb,
      'contact_name', p.contact_name, 'contact_email', p.contact_email,
      'pos', p.pos, 'percent', p.percent, 'customer_code', p.customer_code,
      'timezone', p.timezone, 'auto_send', p.auto_send,
      'connect_token', p.connect_token,
      'ls_domain_prefix', coalesce(p.ls_domain_prefix, p.pos_account),
      'customer_found', case when p.pos = 'lightspeed' then p.ls_customer_id is not null
                             else p.pos_item_id is not null end,
      'connected_at', p.connected_at, 'connection_error', p.connection_error,
      'debit_label', p.debit_label, 'debit_set_at', p.debit_set_at,
      'created_at', p.created_at,
      'statements', coalesce((
        select jsonb_agg(to_jsonb(s) - 'partner_id' - 'stripe_link_id'
                         order by s.month desc)
        from vcard_statements s where s.partner_id = p.id), '[]'::jsonb)
    ) order by p.created_at)
    from vcard_partners p where p.active), '[]'::jsonb);
end $$;

create or replace function public.vcard_connect_info(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', p.name, 'percent', p.percent, 'customer_code', p.customer_code,
    'pos', p.pos,
    'connected', p.connected_at is not null,
    'customer_found', case when p.pos = 'lightspeed' then p.ls_customer_id is not null
                           else p.pos_item_id is not null end,
    'domain_prefix', coalesce(p.ls_domain_prefix, p.pos_account),
    'error', p.connection_error,
    'debit_label', p.debit_label)
  from vcard_partners p where p.connect_token = p_token and p.active;
$$;

create or replace function public.vcard_disconnect(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  delete from vcard_lightspeed_tokens where partner_id = p_id;
  delete from vcard_pos_tokens where partner_id = p_id;
  update vcard_partners set connected_at = null, ls_domain_prefix = null,
    ls_customer_id = null, pos_account = null, pos_item_id = null,
    connection_error = null where id = p_id;
end $$;

create or replace function public.vcard_remove_partner(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  update vcard_partners set active = false where id = p_id;
  delete from vcard_lightspeed_tokens where partner_id = p_id;
  delete from vcard_pos_tokens where partner_id = p_id;
end $$;
