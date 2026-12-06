-- RelayManaged: a profile photo for coordinators (shown to the agent or brokerage once matched). Safe to run twice.
alter table public.managed_coordinators add column if not exists photo_url text;
