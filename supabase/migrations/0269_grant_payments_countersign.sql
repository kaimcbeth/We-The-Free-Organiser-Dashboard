-- Grant payments list also says whether each agreement is countersigned, so
-- finance can countersign from /grant-payments (Kai, 3 Dec 2026: "how do we
-- countersign?").
create or replace function public.grant_payments_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_global_staff() then raise exception 'Not allowed.'; end if;
  return coalesce((
    select jsonb_agg(row order by (row->>'signed_at') desc)
    from (
      select jsonb_build_object(
        'team_id', t.id, 'community', t.name,
        'agreement_id', a.id, 'rep_name', a.rep_name, 'rep_signed_at', a.rep_signed_at,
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
