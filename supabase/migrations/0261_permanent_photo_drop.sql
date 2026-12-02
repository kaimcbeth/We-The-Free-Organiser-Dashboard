-- Permanent upload links for the Photo Hub (Kai, 2 Dec 2026: "Have a
-- permanent option as well"). p_hours = 0 makes a link that never expires
-- (expires_at = 'infinity'); it works until someone presses Stop. Permanent
-- links take up to 5,000 photos (timed ones stay at 500).

create or replace function private.live_drop(p_token text)
returns photo_drop_links
language sql stable security definer set search_path = public
as $$
  select * from photo_drop_links
   where token = p_token and stopped_at is null and expires_at > now()
     and uploads < case when expires_at = 'infinity' then 5000 else 500 end;
$$;

create or replace function public.create_photo_drop(p_team_id uuid, p_event_id uuid, p_hours int)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_token text;
begin
  if not private.is_team_core(p_team_id) then return null; end if;
  if p_event_id is not null and not exists (select 1 from events where id = p_event_id and team_id = p_team_id) then
    return null;
  end if;
  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  insert into photo_drop_links (token, team_id, event_id, expires_at)
  values (v_token, p_team_id, p_event_id,
          case when p_hours = 0 then 'infinity'::timestamptz
               else now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 168))) end);
  return v_token;
end $$;
