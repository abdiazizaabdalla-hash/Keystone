-- RelayManaged: Careers (coordinator interest) and Contact (consultation) form submissions.
-- NOT APPLIED. Additive and safe to re-run. Run in the Supabase SQL editor of the project the site uses
-- (the dev project first, then production when you decide). No existing table is changed.

create table if not exists public.managed_leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('consultation','coordinator')),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 254),
  phone text,
  role text,
  data jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new','contacted','invited','closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_managed_leads_status on public.managed_leads (status, created_at desc);

alter table public.managed_leads enable row level security;
revoke all on table public.managed_leads from anon, authenticated;
grant select, insert, update, delete on table public.managed_leads to service_role;
notify pgrst, 'reload schema';
