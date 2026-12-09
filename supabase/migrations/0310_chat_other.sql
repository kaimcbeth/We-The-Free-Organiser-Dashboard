-- 0310: an "Other" chat category (Kai, 9 Dec 2026: "Have an 'other' category
-- for chats"). Stored as tag 'misc' (the old 'other' stays "Not relevant").
-- Kept like the other categories: messages, preview and replies.
alter table public.beeper_chats drop constraint if exists beeper_chats_tag_check;
alter table public.beeper_chats add constraint beeper_chats_tag_check
  check (tag = any (array['organiser','team','local','misc','other']));

do $$
declare
  f record;
  def text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private')
      and p.proname in ('beeper_cross_sort','beeper_readable','beeper_sync','beeper_tag_chat')
  loop
    def := pg_get_functiondef(f.oid);
    def := replace(def, $q$('organiser', 'team', 'local', 'other')$q$, $q$('organiser', 'team', 'local', 'misc', 'other')$q$);
    def := replace(def, $q$('organiser', 'team', 'local')$q$, $q$('organiser', 'team', 'local', 'misc')$q$);
    execute def;
  end loop;
end $$;
