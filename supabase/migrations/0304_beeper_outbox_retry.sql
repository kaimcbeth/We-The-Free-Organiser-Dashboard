-- Failed chat replies: try again or remove (Kai, 8 Dec 2026: "Should notify
-- me if it fails though").
create or replace function public.beeper_outbox_retry(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update beeper_outbox set status = 'queued', error = null, created_at = now()
   where id = p_id and user_id = auth.uid() and sent_at is null;
end $$;
revoke all on function public.beeper_outbox_retry(uuid) from public, anon;
grant execute on function public.beeper_outbox_retry(uuid) to authenticated;

create or replace function public.beeper_outbox_drop(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from beeper_outbox where id = p_id and user_id = auth.uid() and sent_at is null;
end $$;
revoke all on function public.beeper_outbox_drop(uuid) from public, anon;
grant execute on function public.beeper_outbox_drop(uuid) to authenticated;
