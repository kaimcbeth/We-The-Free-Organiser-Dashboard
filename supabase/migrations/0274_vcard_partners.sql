-- V-Card partner shops (Kai, 4 Dec 2026: "could we create a system that
-- automatically transfers money/donates to us based on a connection to the
-- customer account in their POS system" → Lightspeed first, "Excluding GST
-- then, yes start building please").
--
-- How it works:
--   * God / Community Manager add a partner shop on /vcard and send the shop
--     its connect link (/partner/<connect_token>).
--   * The shop clicks "Connect Lightspeed" there; the Edge Function
--     `vcard-lightspeed` does the OAuth dance (read-only scopes), keeps the
--     tokens in vcard_lightspeed_tokens and finds the shop's V-Card customer
--     by its customer code (WTF-VCARD).
--   * From 9 am on the 1st (shop's timezone), the same function adds up last
--     month's sales on that customer, excluding GST, takes refunds off, and
--     writes one vcard_statements row per shop per month: percent of spend
--     (10%) = the donation. With Stripe set up it makes a payment link.
--   * The statement is emailed to the shop automatically only when the
--     partner's auto_send is on (off at first, so the first months can be
--     checked against the shop's own report); otherwise Send on /vcard.
--   * Stripe tells the function when a payment link is paid
--     (`vcard-lightspeed?stripe=1`), which marks the statement paid.
--
-- Locked down like grant bank details: RLS on, no policies, everything
-- through security definer functions that check private.is_global_staff();
-- tokens are only ever read by the Edge Function (service role).

create table if not exists public.vcard_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  suburb text,
  contact_name text,
  contact_email text,
  pos text not null default 'lightspeed' check (pos in ('lightspeed')),
  percent numeric(5,2) not null default 10 check (percent > 0 and percent <= 100),
  customer_code text not null default 'WTF-VCARD',
  timezone text not null default 'Australia/Sydney',
  auto_send boolean not null default false,
  connect_token text not null unique
    default encode(extensions.gen_random_bytes(16), 'hex'),
  ls_domain_prefix text,
  ls_customer_id text,
  connected_at timestamptz,
  connection_error text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by_name text
);
alter table public.vcard_partners enable row level security;
revoke all on public.vcard_partners from anon, authenticated;

create table if not exists public.vcard_lightspeed_tokens (
  partner_id uuid primary key references public.vcard_partners(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.vcard_lightspeed_tokens enable row level security;
revoke all on public.vcard_lightspeed_tokens from anon, authenticated;

create table if not exists public.vcard_statements (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.vcard_partners(id) on delete cascade,
  month date not null,              -- first day of the month it covers
  sales_count int not null default 0,
  refunds_count int not null default 0,
  spend_ex_gst numeric(12,2) not null default 0,
  gst numeric(12,2) not null default 0,
  percent numeric(5,2) not null,
  donation numeric(12,2) not null default 0,
  calculated_at timestamptz not null default now(),
  pay_url text,
  stripe_link_id text,
  emailed_at timestamptz,
  emailed_to text,
  paid_at timestamptz,
  paid_via text,                    -- 'stripe' or 'manual'
  paid_by_name text,
  error text,
  unique (partner_id, month)
);
alter table public.vcard_statements enable row level security;
revoke all on public.vcard_statements from anon, authenticated;

-- Is the caller God / Community Manager? (The Edge Function asks with the
-- caller's own login before a "Recalculate" or "Send".)
create or replace function public.vcard_is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select private.is_global_staff();
$$;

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
      'ls_domain_prefix', p.ls_domain_prefix,
      'customer_found', p.ls_customer_id is not null,
      'connected_at', p.connected_at, 'connection_error', p.connection_error,
      'created_at', p.created_at,
      'statements', coalesce((
        select jsonb_agg(to_jsonb(s) - 'partner_id' - 'stripe_link_id'
                         order by s.month desc)
        from vcard_statements s where s.partner_id = p.id), '[]'::jsonb)
    ) order by p.created_at)
    from vcard_partners p where p.active), '[]'::jsonb);
end $$;

create or replace function public.vcard_save_partner(
  p_id uuid, p_name text, p_suburb text, p_contact_name text,
  p_contact_email text, p_percent numeric, p_customer_code text,
  p_auto_send boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Add the shop''s name.'; end if;
  if nullif(trim(p_contact_email), '') is not null
     and trim(p_contact_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email doesn''t look right.';
  end if;
  if p_id is null then
    insert into vcard_partners (name, suburb, contact_name, contact_email,
      percent, customer_code, auto_send, created_by_name)
    values (trim(p_name), nullif(trim(p_suburb), ''), nullif(trim(p_contact_name), ''),
      nullif(lower(trim(p_contact_email)), ''), coalesce(p_percent, 10),
      coalesce(nullif(trim(p_customer_code), ''), 'WTF-VCARD'),
      coalesce(p_auto_send, false), private.my_name())
    returning id into v_id;
  else
    update vcard_partners set
      name = trim(p_name), suburb = nullif(trim(p_suburb), ''),
      contact_name = nullif(trim(p_contact_name), ''),
      contact_email = nullif(lower(trim(p_contact_email)), ''),
      percent = coalesce(p_percent, percent),
      customer_code = coalesce(nullif(trim(p_customer_code), ''), customer_code),
      -- a new code means finding the customer again
      ls_customer_id = case when coalesce(nullif(trim(p_customer_code), ''), customer_code)
                               = customer_code then ls_customer_id end,
      auto_send = coalesce(p_auto_send, auto_send)
    where id = p_id and active returning id into v_id;
    if v_id is null then raise exception 'Partner not found.'; end if;
  end if;
  return v_id;
end $$;

-- Stop working with a shop: hidden from the list, tokens deleted, statements kept.
create or replace function public.vcard_remove_partner(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  update vcard_partners set active = false where id = p_id;
  delete from vcard_lightspeed_tokens where partner_id = p_id;
end $$;

-- Disconnect Lightspeed (the shop can connect again from its link).
create or replace function public.vcard_disconnect(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  delete from vcard_lightspeed_tokens where partner_id = p_id;
  update vcard_partners set connected_at = null, ls_domain_prefix = null,
    ls_customer_id = null, connection_error = null where id = p_id;
end $$;

-- Paid by bank transfer (or undo).
create or replace function public.vcard_mark_paid(p_statement uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  update vcard_statements set
    paid_at = case when p_paid then coalesce(paid_at, now()) end,
    paid_via = case when p_paid then coalesce(paid_via, 'manual') end,
    paid_by_name = case when p_paid then coalesce(paid_by_name, private.my_name()) end
  where id = p_statement;
end $$;

-- The shop's connect page (no login: the link is the secret).
create or replace function public.vcard_connect_info(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', p.name, 'percent', p.percent, 'customer_code', p.customer_code,
    'connected', p.connected_at is not null,
    'customer_found', p.ls_customer_id is not null,
    'domain_prefix', p.ls_domain_prefix,
    'error', p.connection_error)
  from vcard_partners p where p.connect_token = p_token and p.active;
$$;

revoke all on function public.vcard_partners_list() from public, anon;
revoke all on function public.vcard_save_partner(uuid, text, text, text, text, numeric, text, boolean) from public, anon;
revoke all on function public.vcard_remove_partner(uuid) from public, anon;
revoke all on function public.vcard_disconnect(uuid) from public, anon;
revoke all on function public.vcard_mark_paid(uuid, boolean) from public, anon;
grant execute on function public.vcard_partners_list() to authenticated;
grant execute on function public.vcard_save_partner(uuid, text, text, text, text, numeric, text, boolean) to authenticated;
grant execute on function public.vcard_remove_partner(uuid) to authenticated;
grant execute on function public.vcard_disconnect(uuid) to authenticated;
grant execute on function public.vcard_mark_paid(uuid, boolean) to authenticated;
grant execute on function public.vcard_is_staff() to authenticated;
grant execute on function public.vcard_connect_info(text) to anon, authenticated;

-- Hourly: statements are made from 9 am on the 1st (each shop's timezone);
-- the function does nothing when there's nothing due.
select cron.schedule('vcard-monthly', '7 * * * *', $c$ select net.http_post(url := 'https://jmslxbygvmjtwwxuzkrt.supabase.co/functions/v1/vcard-lightspeed', headers := '{"Content-Type": "application/json"}'::jsonb, body := '{"action": "monthly"}'::jsonb, timeout_milliseconds := 120000) $c$);
