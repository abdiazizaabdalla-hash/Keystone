-- RelayManaged: coordinator profile photo. Run in the relaymanaged-dev Supabase project ONLY.
-- Safe guard: it stops with an error unless this is the RelayManaged database (the managed_leads table exists only there so far).
-- Safe to run twice.
do $$
begin
  if to_regclass('public.managed_leads') is null then
    raise exception 'Stopped: this does not look like the RelayManaged database (no managed_leads table). Nothing was changed.';
  end if;
  if to_regclass('public.managed_coordinators') is null then
    raise exception 'Stopped: managed_coordinators is missing. Run add-managed-service.sql first.';
  end if;
end $$;

alter table public.managed_coordinators add column if not exists photo_url text;
