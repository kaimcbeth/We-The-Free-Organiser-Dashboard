-- My desk for RSLs and Community Managers (Kai, 7 Dec 2026: "I want my desk
-- to be a section IN the hub for RSLs and Community Manager"). Same people
-- as Chats (can_use_beeper): God, Community Manager, Regional Support Lead
-- or anyone leading a region. Every table is own rows, so each person sees
-- only their own email, calendar and chats.
create or replace function private.can_use_desk()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from organisers o
    where o.id = auth.uid()
      and (o.access in ('god', 'community_manager', 'regional_lead') or o.lead_region_id is not null)
  );
$$;

do $$
declare d text := pg_get_functiondef('public.desk_flag_queue'::regproc);
begin
  d := replace(d, 'join organisers o on o.id = l.user_id and o.access = ''god''',
    'join organisers o on o.id = l.user_id and (o.access in (''god'', ''community_manager'', ''regional_lead'') or o.lead_region_id is not null)');
  execute d;
end $$;
