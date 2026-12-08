-- Resource links the AI can give out (Kai, 8 Dec 2026: "make sure context and
-- auto reply suggestions knows exactly where to find IBC resources").
-- Read by desk-reply (suggested replies) and desk-assistant (Lana).
-- Everyone signed in reads; God / Community Manager edit at /resources/links.
create table if not exists public.resource_links (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  url text not null check (url ~ '^https?://' and length(url) <= 500),
  about text check (length(about) <= 200),
  keywords text check (length(keywords) <= 300),
  sort_order int not null default 100,
  archived_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by_name text
);
alter table public.resource_links enable row level security;
drop policy if exists "resource links read" on public.resource_links;
create policy "resource links read" on public.resource_links
  for select to authenticated using (true);
drop policy if exists "resource links write" on public.resource_links;
create policy "resource links write" on public.resource_links
  for all to authenticated
  using (private.is_global_staff())
  with check (private.is_global_staff());

create or replace function private.resource_links_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by_name := (select o.name from organisers o where o.id = auth.uid());
  return new;
end $$;
create or replace trigger resource_links_stamp
  before insert or update on public.resource_links
  for each row execute function private.resource_links_stamp();

insert into public.resource_links (title, url, about, keywords, sort_order)
select * from (values
  ('IBC: Inspiring Behaviour Change (our outreach method)', 'https://activism.wtf/ibc', 'Awareness, Accountability, Action. The conversation method we use at outreach.', 'ibc outreach method methodology conversation street talk script awareness accountability action', 10),
  ('IBC Masterclass', 'https://activism.wtf/ibc/masterclass', 'Free online masterclass on the IBC method.', 'ibc masterclass course learn outreach training video', 11),
  ('Workshops', 'https://activism.wtf/workshops', 'Free live workshops, incl. IBC.', 'workshop live training ibc session', 12),
  ('Training', 'https://activism.wtf/training', 'All We The Free training.', 'training learn course skills', 13),
  ('Outreach guide (questions for street conversations)', 'https://wtf-movement-hub.vercel.app/guide', 'Questions to use between conversations; QR for newcomers.', 'outreach guide questions conversation newcomer street', 20),
  ('Fact cards for the street', 'https://wtf-movement-hub.vercel.app/facts', 'Common objections and quick facts with sources.', 'facts objections answers protein health environment', 21),
  ('The Animal Advocate''s Handbook (ch. 1–2, Hub login)', 'https://wtf-movement-hub.vercel.app/files/animal-advocates-handbook', 'Pre-release chapters, Australian edition.', 'handbook book advocate reading', 22),
  ('Mental health support', 'https://activism.wtf/mental-health', 'Activist support line, burnout course, support groups.', 'mental health burnout support wellbeing', 30),
  ('Theory of change', 'https://activism.wtf/blog/theory-of-change', 'Why we do what we do.', 'theory change strategy why', 31),
  ('Constellation model of leadership', 'https://activism.wtf/blog/the-constellation-model-of-leadership', 'How leadership works at We The Free.', 'leadership constellation model organiser structure', 32),
  ('Events', 'https://activism.wtf/events', 'Every upcoming We The Free event.', 'events upcoming calendar', 40),
  ('Start a community / apply', 'https://activism.wtf/apply', 'Apply to start or organise a community.', 'apply start community organiser new team', 41),
  ('Get involved', 'https://activism.wtf/getinvolved', 'Ways to get involved.', 'get involved join help', 42),
  ('Donate', 'https://activism.wtf/donate', 'Support We The Free.', 'donate money support fund', 43),
  ('Incident report form', 'https://docs.google.com/forms/d/e/1FAIpQLSeTH5tQQFNhgtFqllx_uMjCaO7JhGKwKjXQiiNvnF8RfXExQw/viewform', 'Report an incident at an event.', 'incident report form police safety problem', 50),
  ('Sign splitter (print signs and banners)', 'https://wtf-movement-hub.vercel.app/resources/signs', 'Split a sign into A3/A4 sheets to print, with a shopping list.', 'sign banner print diy splitter', 60),
  ('Equipment guide + Build Your Kit', 'https://wtf-movement-hub.vercel.app/resources/equipment', 'What gear to get, prices and purchasing guides.', 'equipment gear kit laptop headphones table banner buy', 61),
  ('Recommended prizes', 'https://wtf-movement-hub.vercel.app/resources/prizes', 'Vegan snack prizes for Movie Challenges.', 'prizes snacks donuts movie challenge', 62),
  ('Movie player', 'https://wtf-movement-hub.vercel.app/resources/movie-player', 'Offline player for Movie Challenge laptops.', 'movie player video laptop 3mmc film', 63),
  ('Social Media Hub', 'https://wtf-movement-hub.vercel.app/resources/social', 'Ready-made posts, planner, graphic maker.', 'social media instagram posts graphic', 64),
  ('Team fundraising guide', 'https://wtf-movement-hub.vercel.app/resources/team-fundraising-guide-2025.pdf', 'How to raise money for your community.', 'fundraising sponsor money guide', 65),
  ('Notice of legal protections (NSW)', 'https://wtf-movement-hub.vercel.app/resources/notice-of-legal-protections-nsw.pdf', 'Printable legal notice for outreach in NSW.', 'legal police rights nsw notice', 66)
) v(title, url, about, keywords, sort_order)
where not exists (select 1 from public.resource_links);
