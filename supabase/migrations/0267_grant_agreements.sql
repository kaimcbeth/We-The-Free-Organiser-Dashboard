-- Team Grant Agreement signed in the Hub (Kai, 3 Dec 2026: "build a form of
-- this grant agreement into the hub … get them to sign it after the lock in
-- kit"). After a community locks in its kit (or someone locks one in on the
-- public demo), the organiser reads the agreement, types their name, draws
-- their signature and ticks to agree. Each signing is its own row with the
-- exact text signed. A WTF representative (God / Community Manager) can
-- countersign. `kit-locked-email` also emails each new signature to WTF.

create table if not exists public.grant_agreements (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete cascade,
  demo_kit_id uuid references public.demo_kits(id) on delete cascade,
  version text not null,
  text text not null,
  signer_name text not null,
  signer_email text,
  signature text not null, -- PNG data URL of the drawn signature
  signed_by uuid,
  signed_at timestamptz not null default now(),
  rep_name text,
  rep_signature text,
  rep_by uuid,
  rep_signed_at timestamptz,
  emailed_at timestamptz,
  check (team_id is not null or demo_kit_id is not null)
);
create index if not exists grant_agreements_team on public.grant_agreements (team_id, signed_at desc);
alter table public.grant_agreements enable row level security;

drop policy if exists "organisers read grant agreements" on public.grant_agreements;
create policy "organisers read grant agreements" on public.grant_agreements
  for select to authenticated
  using ((team_id is not null and private.is_team_organiser(team_id))
         or private.is_global_staff());

create or replace function private.check_signature(p_name text, p_signature text)
returns void language plpgsql immutable as $$
begin
  if nullif(trim(p_name), '') is null then raise exception 'Please type your full name.'; end if;
  if p_signature is null or p_signature !~ '^data:image/png;base64,' or length(p_signature) > 400000 then
    raise exception 'Please draw your signature.';
  end if;
end $$;

-- An organiser signs for their community; the kit must be locked in first.
create or replace function public.sign_grant_agreement(
  p_team uuid, p_version text, p_text text, p_name text, p_signature text)
returns public.grant_agreements
language plpgsql security definer set search_path = public as $$
declare v_row grant_agreements; v_email text;
begin
  if not private.is_team_organiser(p_team) then
    raise exception 'Only organisers can sign for their community.';
  end if;
  if not exists (select 1 from team_kits where team_id = p_team and locked_at is not null) then
    raise exception 'Lock in your kit first.';
  end if;
  perform private.check_signature(p_name, p_signature);
  select p.email into v_email from people p
   where p.user_id = auth.uid() and p.email is not null order by p.created_at limit 1;
  insert into grant_agreements (team_id, version, text, signer_name, signer_email, signature, signed_by)
  values (p_team, left(p_version, 40), left(p_text, 20000), left(trim(p_name), 120),
          coalesce(v_email, (select email from auth.users where id = auth.uid())),
          p_signature, auth.uid())
  returning * into v_row;
  return v_row;
end $$;

-- Demo: the kit's id (returned when it was locked in) is the key; once only,
-- within a day of locking in.
create or replace function public.sign_demo_agreement(
  p_demo uuid, p_version text, p_text text, p_name text, p_signature text)
returns void language plpgsql security definer set search_path = public as $$
declare d demo_kits;
begin
  select * into d from demo_kits where id = p_demo and created_at > now() - interval '1 day';
  if not found then raise exception 'That kit has expired. Please lock it in again.'; end if;
  if exists (select 1 from grant_agreements where demo_kit_id = p_demo) then
    raise exception 'This agreement is already signed.';
  end if;
  perform private.check_signature(p_name, p_signature);
  insert into grant_agreements (demo_kit_id, version, text, signer_name, signer_email, signature)
  values (p_demo, left(p_version, 40), left(p_text, 20000), left(trim(p_name), 120), d.email, p_signature);
end $$;

-- A WTF representative countersigns (God or Community Manager).
create or replace function public.countersign_grant_agreement(p_id uuid, p_name text, p_signature text)
returns public.grant_agreements
language plpgsql security definer set search_path = public as $$
declare v_row grant_agreements;
begin
  if not private.is_global_staff() then
    raise exception 'Only a We The Free representative can countersign.';
  end if;
  perform private.check_signature(p_name, p_signature);
  update grant_agreements
     set rep_name = left(trim(p_name), 120), rep_signature = p_signature,
         rep_by = auth.uid(), rep_signed_at = now()
   where id = p_id
  returning * into v_row;
  if not found then raise exception 'Agreement not found.'; end if;
  return v_row;
end $$;

-- Locking in on the demo through lock_demo_kit returns the kit's id, so the
-- agreement can be signed straight after (same as submit_demo_kit, which
-- stays for older pages; a new name avoids dropping it).
create or replace function public.lock_demo_kit(
  p_name text, p_email text, p_community text,
  p_items jsonb, p_portable boolean, p_total numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(nullif(trim(p_name), ''), 80);
  v_email text := lower(left(nullif(trim(p_email), ''), 200));
  v_id uuid;
begin
  if v_name is null then raise exception 'Please add your name.'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please add a working email address.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 100 then
    raise exception 'That kit doesn''t look right';
  end if;
  if (select count(*) from demo_kits where email = v_email and created_at > now() - interval '1 day') >= 3
     or (select count(*) from demo_kits where created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many kits sent today. Please try again tomorrow.';
  end if;
  insert into demo_kits (name, email, community, items, portable, total)
  values (v_name, v_email, left(nullif(trim(p_community), ''), 80), p_items,
          coalesce(p_portable, false), p_total)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.lock_demo_kit(text, text, text, jsonb, boolean, numeric) from public;
grant execute on function public.lock_demo_kit(text, text, text, jsonb, boolean, numeric) to anon, authenticated;
revoke all on function public.sign_grant_agreement(uuid, text, text, text, text) from public, anon;
grant execute on function public.sign_grant_agreement(uuid, text, text, text, text) to authenticated;
revoke all on function public.sign_demo_agreement(uuid, text, text, text, text) from public;
grant execute on function public.sign_demo_agreement(uuid, text, text, text, text) to anon, authenticated;
revoke all on function public.countersign_grant_agreement(uuid, text, text) from public, anon;
grant execute on function public.countersign_grant_agreement(uuid, text, text) to authenticated;

-- Signatures not yet emailed (service role, for `kit-locked-email`).
create or replace function public.agreement_emails_due()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id,
    'demo', g.demo_kit_id is not null,
    'community', coalesce(t.name, d.community, 'Not given'),
    'timezone', coalesce(t.timezone, 'Australia/Sydney'),
    'version', g.version,
    'text', g.text,
    'signer_name', g.signer_name,
    'signer_email', g.signer_email,
    'signature', g.signature,
    'signed_at', g.signed_at
  ) order by g.signed_at), '[]'::jsonb)
  from grant_agreements g
  left join teams t on t.id = g.team_id
  left join demo_kits d on d.id = g.demo_kit_id
  where g.emailed_at is null and g.signed_at > now() - interval '2 days'
    and not coalesce(t.is_example, false) and not coalesce(t.is_practice, false);
$$;

create or replace function public.agreement_mark_emailed(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update grant_agreements set emailed_at = now() where id = p_id;
$$;

revoke all on function public.agreement_emails_due(), public.agreement_mark_emailed(uuid) from public, anon, authenticated;
grant execute on function public.agreement_emails_due(), public.agreement_mark_emailed(uuid) to service_role;

create or replace trigger grant_agreements_email
  after insert on public.grant_agreements
  for each row execute function private.demo_kit_kick_email();
