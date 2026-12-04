-- V-Card: Stripe invoices + direct debit (Kai, 4 Dec 2026: "Can we build the
-- stripe part?"). Each statement becomes a Stripe invoice with a Pay now page
-- (card or bank account); a shop can set up BECS direct debit once from its
-- partner page, and then each month's invoice is taken automatically.
-- Stripe's webhook (vcard-lightspeed?stripe=1) marks statements paid.

alter table public.vcard_partners
  add column if not exists stripe_customer_id text,
  add column if not exists debit_pm text,          -- Stripe payment method (BECS)
  add column if not exists debit_label text,       -- "BSB 062-000, account ending 1234"
  add column if not exists debit_set_at timestamptz;

alter table public.vcard_statements
  add column if not exists stripe_invoice_id text,
  add column if not exists invoice_pdf text,
  add column if not exists pay_status text,        -- open | debit | failed | paid
  add column if not exists pay_error text;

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
    'connected', p.connected_at is not null,
    'customer_found', p.ls_customer_id is not null,
    'domain_prefix', p.ls_domain_prefix,
    'error', p.connection_error,
    'debit_label', p.debit_label)
  from vcard_partners p where p.connect_token = p_token and p.active;
$$;

-- Stop direct debit (God / CM): the next invoices go back to Pay now links.
create or replace function public.vcard_stop_debit(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  update vcard_partners set debit_pm = null, debit_label = null, debit_set_at = null
  where id = p_id;
end $$;
revoke all on function public.vcard_stop_debit(uuid) from public, anon;
grant execute on function public.vcard_stop_debit(uuid) to authenticated;
