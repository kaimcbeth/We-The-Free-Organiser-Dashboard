-- Chats read before sorting keep their member list too, so sender names
-- (e.g. Discord, whose senderName is a raw id) can be shown (Kai, 8 Dec 2026).
do $$
declare d text := pg_get_functiondef('public.beeper_sync'::regproc);
begin
  d := replace(d, $q$and jsonb_typeof(c->'participants') = 'array' and v_tag in ('organiser', 'team', 'local') then$q$,
                  $q$and jsonb_typeof(c->'participants') = 'array' and private.beeper_readable(v_user, c->>'id') then$q$);
  if position('private.beeper_readable(v_user, c->>''id'')' in d) = 0 then raise exception 'patch failed'; end if;
  execute d;
end $$;
