-- Agent visits: one row each time an invited agent opens their dashboard or one of their deals in the agent portal
-- (at most one per agent per deal every 10 minutes), so the Admin panel can show whether invited agents are actually using it.
-- Only who, which deal and when. Safe to re-run. Run in the Supabase SQL editor.
create table if not exists public.agent_visits (
  id             uuid primary key default gen_random_uuid(),
  agent_user_id  uuid not null,
  transaction_id uuid,
  created_at     timestamptz not null default now()
);
create index if not exists idx_agent_visits_agent on public.agent_visits (agent_user_id, created_at desc);
create index if not exists idx_agent_visits_tx on public.agent_visits (transaction_id, created_at desc);
alter table public.agent_visits enable row level security;
revoke all on table public.agent_visits from anon, authenticated;
