-- GST meeting agendas (Kai, 10 Dec 2026: "drop an agenda document into the
-- hub for our gst meeting (only for community manager and god mode) and it
-- make that agenda in the hub and I can generate promo graphics based on
-- it"). The agenda is read from the document by the gst-agenda Edge
-- Function and kept on the meeting as jsonb:
-- {title, intro, items: [{time, title, who, minutes, points: []}], highlights: []}.
-- RSLs, CMs and God can read it; God / CM change it.

alter table public.gst_meetings
  add column if not exists agenda jsonb,
  add column if not exists agenda_file text,
  add column if not exists agenda_at timestamptz;

-- One meeting with its agenda.
create or replace function public.gst_meeting(p_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id, 'title', m.title, 'starts_at', m.starts_at, 'ends_at', m.ends_at,
    'link', m.link, 'notes', m.notes, 'agenda', m.agenda,
    'agenda_file', m.agenda_file, 'agenda_at', m.agenda_at)
  from gst_meetings m
  where m.id = p_id and private.is_regional_staff();
$$;

-- Which meetings in a stretch have an agenda (for the "Agenda" link).
create or replace function public.gst_agenda_ids(p_from timestamptz, p_to timestamptz)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.id from gst_meetings m
  where private.is_regional_staff() and m.agenda is not null
    and coalesce(m.ends_at, m.starts_at + interval '2 hours') >= p_from
    and m.starts_at < p_to;
$$;

-- Save (or clear, with null) a meeting's agenda. God / CM only.
create or replace function public.save_gst_agenda(p_id uuid, p_agenda jsonb, p_file text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_global_staff() then
    raise exception 'Only God or a Community Manager can change GST agendas';
  end if;
  if p_agenda is not null and octet_length(p_agenda::text) > 100000 then
    raise exception 'That agenda is too long';
  end if;
  update gst_meetings set
    agenda = p_agenda,
    agenda_file = case when p_agenda is null then null else left(nullif(btrim(coalesce(p_file, '')), ''), 200) end,
    agenda_at = case when p_agenda is null then null else now() end
  where id = p_id;
end;
$$;

revoke all on function public.gst_meeting(uuid) from public, anon;
revoke all on function public.gst_agenda_ids(timestamptz, timestamptz) from public, anon;
revoke all on function public.save_gst_agenda(uuid, jsonb, text) from public, anon;
grant execute on function public.gst_meeting(uuid) to authenticated;
grant execute on function public.gst_agenda_ids(timestamptz, timestamptz) to authenticated;
grant execute on function public.save_gst_agenda(uuid, jsonb, text) to authenticated;
