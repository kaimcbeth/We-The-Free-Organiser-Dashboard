-- Where the grant is paid (Kai, 3 Dec 2026: "Safe to have a field for their
-- bank details for getting paid the grant?" → "Build it"). Locked down:
--   * RLS on with no policies: nobody reads the table directly.
--   * Organisers save the details after signing the grant agreement, then
--     only ever see them masked (BSB first 3 digits, account last 3).
--   * Only God / Community Manager (finance) can see the full numbers, and
--     every look is logged in grant_bank_views.
--   * A change alerts the community's organisers and WTF (bell + an email
--     with no numbers in it) and clears "checked", so finance confirms the
--     new account with the organiser before paying.
--   * Marking the grant paid wipes the BSB and account number; unpaid
--     details are wiped after 12 months.

create table if not exists public.grant_bank_details (
  team_id uuid primary key references public.teams(id) on delete cascade,
  account_name text not null,
  bsb text,                 -- 6 digits; null once paid / wiped
  account_number text,      -- null once paid / wiped
  bsb_start text not null,  -- first 3 digits, for the masked view
  account_end text not null, -- last 3 digits, for the masked view
  saved_by uuid,
  saved_by_name text,
  saved_at timestamptz not null default now(),
  changes int not null default 0,  -- how many times it was changed after the first save
  checked_at timestamptz,          -- finance confirmed it with the organiser
  checked_by_name text,
  paid_at timestamptz,
  paid_amount numeric(10,2),
  paid_by_name text,
  wiped_at timestamptz,
  emailed_at timestamptz           -- last saved_at that WTF was emailed about
);
alter table public.grant_bank_details enable row level security;
revoke all on public.grant_bank_details from anon, authenticated;

create table if not exists public.grant_bank_views (
  id bigint generated always as identity primary key,
  team_id uuid not null,
  viewer uuid,
  viewer_name text,
  viewed_at timestamptz not null default now()
);
alter table public.grant_bank_views enable row level security;
revoke all on public.grant_bank_views from anon, authenticated;

create or replace function private.my_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(trim(concat_ws(' ', p.first_name, p.last_name)), '')
       from people p where p.user_id = auth.uid() order by p.created_at limit 1),
    (select email from auth.users where id = auth.uid()));
$$;

create or replace function private.notify_global_staff(
  p_kind text, p_title text, p_body text, p_url text)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body, url)
  select o.id, p_kind, p_title, p_body, p_url
  from organisers o where o.access in ('god', 'community_manager');
$$;
revoke execute on function private.my_name(), private.notify_global_staff(text, text, text, text)
  from public, anon;

-- The masked view, for the community's organisers and finance.
create or replace function public.grant_bank_status(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b grant_bank_details;
begin
  if not (private.is_team_organiser(p_team) or private.is_global_staff()) then
    raise exception 'Not allowed.';
  end if;
  select * into b from grant_bank_details where team_id = p_team;
  if not found then return null; end if;
  return jsonb_build_object(
    'account_name', b.account_name, 'bsb_start', b.bsb_start, 'account_end', b.account_end,
    'saved_at', b.saved_at, 'saved_by_name', b.saved_by_name, 'changes', b.changes,
    'checked_at', b.checked_at, 'paid_at', b.paid_at, 'paid_amount', b.paid_amount,
    'wiped', b.account_number is null);
end $$;

-- Organisers save (or change) the details once the agreement is signed.
create or replace function public.save_grant_bank_details(
  p_team uuid, p_account_name text, p_bsb text, p_account text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_bsb text := regexp_replace(coalesce(p_bsb, ''), '\D', '', 'g');
  v_acc text := regexp_replace(coalesce(p_account, ''), '\D', '', 'g');
  v_name text := left(trim(coalesce(p_account_name, '')), 120);
  v_me text := private.my_name();
  v_old grant_bank_details;
  v_team text;
begin
  if not private.is_team_organiser(p_team) then
    raise exception 'Only organisers can add bank details for their community.';
  end if;
  if not exists (select 1 from grant_agreements where team_id = p_team) then
    raise exception 'Sign the grant agreement first.';
  end if;
  if v_name = '' then raise exception 'Please add the account name.'; end if;
  if length(v_bsb) <> 6 then raise exception 'The BSB should be 6 digits.'; end if;
  if length(v_acc) < 5 or length(v_acc) > 10 then
    raise exception 'The account number should be 5 to 10 digits.';
  end if;
  select * into v_old from grant_bank_details where team_id = p_team;
  if found and v_old.paid_at is not null then
    raise exception 'The grant has already been paid.';
  end if;

  insert into grant_bank_details (team_id, account_name, bsb, account_number, bsb_start,
    account_end, saved_by, saved_by_name, saved_at)
  values (p_team, v_name, v_bsb, v_acc, left(v_bsb, 3), right(v_acc, 3), auth.uid(), v_me, now())
  on conflict (team_id) do update set
    account_name = excluded.account_name, bsb = excluded.bsb,
    account_number = excluded.account_number, bsb_start = excluded.bsb_start,
    account_end = excluded.account_end, saved_by = excluded.saved_by,
    saved_by_name = excluded.saved_by_name, saved_at = excluded.saved_at,
    changes = grant_bank_details.changes + 1, checked_at = null, checked_by_name = null,
    wiped_at = null;

  select split_part(name, ',', 1) into v_team from teams where id = p_team;
  if v_old.team_id is not null then
    perform private.notify_team_organisers(p_team, 'grant_bank',
      'Grant bank details changed',
      coalesce(v_me, 'Someone') || ' changed where the grant is paid. If this wasn''t you, tell We The Free straight away.',
      '/resources/equipment');
    perform private.notify_global_staff('grant_bank',
      'Grant bank details changed: ' || coalesce(v_team, 'a community'),
      'Confirm the new account with the organiser before paying.', '/grant-payments');
  else
    perform private.notify_global_staff('grant_bank',
      'Grant bank details added: ' || coalesce(v_team, 'a community'),
      'Confirm them with the organiser before paying.', '/grant-payments');
  end if;
  return public.grant_bank_status(p_team);
end $$;

-- Finance: every community with a signed agreement, masked.
create or replace function public.grant_payments_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  return coalesce((
    select jsonb_agg(row order by (row->>'signed_at') desc)
    from (
      select jsonb_build_object(
        'team_id', t.id, 'community', t.name,
        'signed_at', a.signed_at, 'signer_name', a.signer_name, 'signer_email', a.signer_email,
        'kit_total', k.total, 'kit_locked_at', k.locked_at,
        'bank', public.grant_bank_status(t.id)) as row
      from teams t
      join lateral (select * from grant_agreements g where g.team_id = t.id
                    order by g.signed_at desc limit 1) a on true
      left join team_kits k on k.team_id = t.id
      where not coalesce(t.is_example, false) and not coalesce(t.is_practice, false)
    ) s), '[]'::jsonb);
end $$;

-- Finance: the full numbers. Every look is logged.
create or replace function public.grant_bank_reveal(p_team uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b grant_bank_details;
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  select * into b from grant_bank_details where team_id = p_team;
  if not found or b.account_number is null then return null; end if;
  insert into grant_bank_views (team_id, viewer, viewer_name) values (p_team, auth.uid(), private.my_name());
  return jsonb_build_object('account_name', b.account_name,
    'bsb', left(b.bsb, 3) || '-' || right(b.bsb, 3), 'account_number', b.account_number,
    'views', (select jsonb_agg(jsonb_build_object('name', v.viewer_name, 'at', v.viewed_at)
                               order by v.viewed_at desc)
              from (select * from grant_bank_views where team_id = p_team
                    order by viewed_at desc limit 10) v));
end $$;

create or replace function public.grant_bank_mark_checked(p_team uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  update grant_bank_details
     set checked_at = case when p_on then now() end,
         checked_by_name = case when p_on then private.my_name() end
   where team_id = p_team;
  return public.grant_bank_status(p_team);
end $$;

-- Paid: keep the account name, masked digits, amount and date; wipe the rest.
create or replace function public.grant_mark_paid(p_team uuid, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b grant_bank_details;
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  select * into b from grant_bank_details where team_id = p_team;
  if not found then raise exception 'No bank details for this community.'; end if;
  if b.checked_at is null then
    raise exception 'Confirm the account with the organiser first.';
  end if;
  update grant_bank_details
     set paid_at = now(), paid_amount = p_amount, paid_by_name = private.my_name(),
         bsb = null, account_number = null, wiped_at = now()
   where team_id = p_team;
  perform private.notify_team_organisers(p_team, 'grant_bank', 'Your grant has been paid',
    case when p_amount is not null then 'We The Free sent $' || to_char(p_amount, 'FM999G990D00') || ' to the account ending '
      else 'We The Free sent the grant to the account ending ' end || b.account_end || '.',
    '/resources/equipment');
  return public.grant_bank_status(p_team);
end $$;

-- Emails to WTF (no numbers): new or changed details.
create or replace function public.bank_emails_due()
returns table (team_id uuid, community text, account_name text, account_end text,
               saved_by_name text, saved_at timestamptz, changed boolean)
language sql stable security definer set search_path = public as $$
  select b.team_id, t.name, b.account_name, b.account_end, b.saved_by_name, b.saved_at, b.changes > 0
  from grant_bank_details b join teams t on t.id = b.team_id
  where b.account_number is not null
    and (b.emailed_at is null or b.emailed_at < b.saved_at)
    and b.saved_at > now() - interval '2 days';
$$;
create or replace function public.bank_mark_emailed(p_team uuid, p_saved_at timestamptz)
returns void language sql security definer set search_path = public as $$
  update grant_bank_details set emailed_at = p_saved_at where team_id = p_team;
$$;

-- Reuses 0266's trigger function (pokes kit-locked-email).
create or replace trigger grant_bank_details_email
  after insert or update of saved_at on public.grant_bank_details
  for each row execute function private.demo_kit_kick_email();

-- Unpaid details don't sit there forever.
create or replace function private.wipe_old_bank_details()
returns void language sql security definer set search_path = public as $$
  update grant_bank_details set bsb = null, account_number = null, wiped_at = now()
  where account_number is not null and paid_at is null and saved_at < now() - interval '12 months';
$$;
select cron.schedule('grant-bank-wipe', '41 3 * * *', 'select private.wipe_old_bank_details()');

revoke execute on function public.grant_bank_status(uuid), public.save_grant_bank_details(uuid, text, text, text),
  public.grant_payments_list(), public.grant_bank_reveal(uuid), public.grant_bank_mark_checked(uuid, boolean),
  public.grant_mark_paid(uuid, numeric), public.bank_emails_due(), public.bank_mark_emailed(uuid, timestamptz)
  from public, anon;
grant execute on function public.grant_bank_status(uuid), public.save_grant_bank_details(uuid, text, text, text),
  public.grant_payments_list(), public.grant_bank_reveal(uuid), public.grant_bank_mark_checked(uuid, boolean),
  public.grant_mark_paid(uuid, numeric) to authenticated;
revoke execute on function public.bank_emails_due(), public.bank_mark_emailed(uuid, timestamptz) from authenticated;
grant execute on function public.bank_emails_due(), public.bank_mark_emailed(uuid, timestamptz) to service_role;
