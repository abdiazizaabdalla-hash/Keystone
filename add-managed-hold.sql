-- RelayManaged: put a file on hold. Safe to re-run. Run in the RelayManaged database only.
do $$
begin
  if to_regclass('public.managed_requests') is null then
    raise exception 'Stopped: managed_requests is missing. Run add-managed-service.sql first. Nothing was changed.';
  end if;
end $$;
alter table public.managed_requests add column if not exists held_at timestamptz;
alter table public.managed_requests add column if not exists held_by uuid;
alter table public.managed_requests add column if not exists hold_note text;
notify pgrst, 'reload schema';
