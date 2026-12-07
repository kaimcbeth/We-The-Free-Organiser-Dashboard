-- Group chat members for @-tagging from the Hub (Kai, 7 Dec 2026).
-- The helper sends each chat's participants [{id, name}] (Beeper user ids,
-- the same ids Beeper uses in matrix.to mention links). Kept only for
-- sorted chats (organiser / team / local), like messages.
alter table beeper_chats add column if not exists participants jsonb;

do $$
declare d text;
begin
  select pg_get_functiondef('public.beeper_sync'::regproc) into d;
  if position('participants' in d) = 0 then
    d := replace(d,
      E'  end loop;\n\n  for m in select',
      E'    if c ? ''participants'' and jsonb_typeof(c->''participants'') = ''array'' and v_tag in (''organiser'', ''team'', ''local'') then\n      update beeper_chats set participants = (\n        select coalesce(jsonb_agg(jsonb_build_object(''id'', p->>''id'', ''name'', left(p->>''name'', 120))), ''[]'')\n          from (select p from jsonb_array_elements(c->''participants'') p\n                 where coalesce(p->>''id'', '''') <> '''' and coalesce(p->>''name'', '''') <> '''' limit 500) x)\n       where user_id = v_user and chat_id = c->>''id'';\n    end if;\n  end loop;\n\n  for m in select');
    execute d;
  end if;
end $$;
