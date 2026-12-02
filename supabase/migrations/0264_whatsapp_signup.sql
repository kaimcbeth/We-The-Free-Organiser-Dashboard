-- WhatsApp joining page: basic details (like a newcomer at check-in) before the chat link.
-- public_whatsapp no longer hands out the link; whatsapp_signup records the person and returns it.

create or replace function public.public_whatsapp(p_slug text)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
           'name', t.name,
           'slug', t.slug,
           'has_url', t.whatsapp_url ~ '^https://chat\.whatsapp\.com/')
    from teams t
   where t.slug = p_slug;
$$;

create or replace function public.whatsapp_signup(
  p_slug text,
  p_first text,
  p_last text,
  p_best_contact text,
  p_contact text,
  p_found_via text default null,
  p_note text default null,
  p_new_to_activism boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_team teams%rowtype;
  v_first text := left(trim(coalesce(p_first, '')), 60);
  v_last text := nullif(left(trim(coalesce(p_last, '')), 60), '');
  v_contact text := left(trim(coalesce(p_contact, '')), 120);
  v_found text := nullif(p_found_via, '');
  v_digits text;
  v_person uuid;
  v_new boolean := false;
begin
  select * into v_team from teams where slug = p_slug;
  if v_team.id is null or coalesce(v_team.whatsapp_url, '') !~ '^https://chat\.whatsapp\.com/' then
    return null;
  end if;
  if v_first = '' or v_contact = ''
     or p_best_contact not in ('whatsapp', 'text', 'call', 'email', 'instagram', 'facebook') then
    raise exception 'Please fill in your name and how to reach you';
  end if;
  if v_found is not null and v_found not in ('person', 'outreach', 'instagram', 'facebook', 'tiktok', 'youtube', 'website', 'event_listing', 'other') then
    v_found := null;
  end if;
  if p_best_contact = 'email' and v_contact !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email address doesn''t look right';
  end if;
  v_digits := regexp_replace(v_contact, '\D', '', 'g');
  if p_best_contact in ('whatsapp', 'text', 'call') and length(v_digits) < 8 then
    raise exception 'That number doesn''t look right';
  end if;

  -- Already in this community? Match on email or the last 9 digits of the phone.
  select id into v_person
    from people
   where team_id = v_team.id
     and (
       (p_best_contact = 'email' and lower(email) = lower(v_contact))
       or (p_best_contact in ('whatsapp', 'text', 'call')
           and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = right(v_digits, 9))
     )
   order by created_at
   limit 1;

  if v_person is null then
    insert into people (team_id, first_name, last_name, added_via, started_on)
    values (v_team.id, v_first, v_last, 'self_signup', date_trunc('month', now() at time zone coalesce(v_team.timezone, 'UTC'))::date)
    returning id into v_person;
    v_new := true;
  end if;

  update people set
    best_contact = coalesce(best_contact, p_best_contact),
    phone = case when p_best_contact in ('whatsapp', 'text', 'call') and coalesce(phone, '') = '' then v_contact else phone end,
    email = case when p_best_contact = 'email' and coalesce(email, '') = '' then lower(v_contact) else email end,
    contact_handle = case when p_best_contact in ('instagram', 'facebook') and coalesce(contact_handle, '') = '' then v_contact else contact_handle end,
    found_via = coalesce(found_via, v_found),
    found_via_note = coalesce(found_via_note, nullif(left(trim(coalesce(p_note, '')), 100), '')),
    new_to_activism = new_to_activism or coalesce(p_new_to_activism, false),
    whatsapp_joined_at = coalesce(whatsapp_joined_at, now())
  where id = v_person;

  if v_new then
    perform private.notify_team_organisers(
      v_team.id, 'whatsapp_signup',
      v_first || coalesce(' ' || v_last, '') || ' is joining the WhatsApp community',
      'They filled in their details on the WhatsApp joining page.',
      '/people/' || v_person);
  end if;

  return jsonb_build_object('url', v_team.whatsapp_url, 'new', v_new);
end;
$$;

revoke all on function public.whatsapp_signup(text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.whatsapp_signup(text, text, text, text, text, text, text, boolean) to anon, authenticated;
