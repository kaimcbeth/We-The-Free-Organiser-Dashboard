-- WhatsApp onboarding for anyone (Kai, 2 Dec 2026: "I want the whatsapp
-- resources to link to the onboarding for the whatsapp with the guidelines
-- and stuff not just direct link"). /share/<slug>/whatsapp reads the
-- community's name and chat link here (anon can't read teams).
create or replace function public.public_whatsapp(p_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
           'name', t.name,
           'slug', t.slug,
           'url', case when t.whatsapp_url ~ '^https://chat\.whatsapp\.com/' then t.whatsapp_url end)
    from teams t
   where t.slug = p_slug;
$$;

revoke all on function public.public_whatsapp(text) from public;
grant execute on function public.public_whatsapp(text) to anon, authenticated;
