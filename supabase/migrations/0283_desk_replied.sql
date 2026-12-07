-- My Desk: an email you've replied to leaves the inbox and Pressing straight
-- away (Kai, 7 Dec 2026). replied_at survives syncs; a newer message in the
-- thread comes in under a new msg_id. A failed send brings it back.
alter table desk_emails add column if not exists replied_at timestamptz;

create or replace function private.desk_outbox_failed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.error is not null and old.error is null and new.mode = 'send' then
    update desk_emails set replied_at = null
    where user_id = new.user_id and msg_id = new.msg_id;
  end if;
  return new;
end $$;

create or replace trigger desk_outbox_failed after update on desk_outbox
for each row execute function private.desk_outbox_failed();

create or replace function private.desk_outbox_replied() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.mode = 'send' then
    update desk_emails set replied_at = now()
    where user_id = new.user_id and msg_id = new.msg_id;
  end if;
  return new;
end $$;

create or replace trigger desk_outbox_replied after insert on desk_outbox
for each row execute function private.desk_outbox_replied();

-- Replies already waiting.
update desk_emails d set replied_at = o.created_at
from desk_outbox o
where o.user_id = d.user_id and o.msg_id = d.msg_id and o.mode = 'send'
  and o.error is null;

-- Two copies of the desk script (Kai, 7 Dec 2026): an old one kept writing
-- its version over the new one's, so CC'd replies were never handed out.
-- Keep the newest version; note the old copy so the desk can say so.
alter table desk_links add column if not exists old_script_version text,
  add column if not exists old_script_seen_at timestamptz;

create or replace function private.desk_links_keep_newest() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.script_version is not null and old.script_version is not null
     and new.script_version < old.script_version then
    new.old_script_version := new.script_version;
    new.old_script_seen_at := now();
    new.script_version := old.script_version;
  end if;
  return new;
end $$;

create or replace trigger desk_links_keep_newest before update on desk_links
for each row execute function private.desk_links_keep_newest();
