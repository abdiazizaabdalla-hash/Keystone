-- API keys and outbound webhooks. Safe to re-run. Run in the Supabase SQL editor.
-- Keys: only a SHA-256 hash is stored; the key itself is shown once when created.
-- Webhooks: each endpoint belongs to one user and receives that user's automation events.
create table if not exists public.api_keys (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  name          text not null check (char_length(name) between 1 and 80),
  key_prefix    text not null,
  key_hash      text not null unique,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists idx_api_keys_owner on public.api_keys (owner_user_id) where revoked_at is null;

create table if not exists public.webhook_endpoints (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  url           text not null check (char_length(url) <= 500),
  secret        text not null,
  events        text[] not null default '{}',   -- empty = every event type
  enabled       boolean not null default true,
  failure_count integer not null default 0,
  disabled_reason text,
  created_at    timestamptz not null default now()
);
create index if not exists idx_webhook_endpoints_owner on public.webhook_endpoints (owner_user_id);

create table if not exists public.webhook_deliveries (
  id            uuid primary key default gen_random_uuid(),
  endpoint_id   uuid not null references public.webhook_endpoints (id) on delete cascade,
  event_id      uuid,
  event_type    text not null,
  payload       jsonb not null,
  status        text not null default 'pending' check (status in ('pending', 'delivered', 'failed')),
  attempts      integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_status_code integer,
  last_error    text,
  delivered_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists idx_webhook_deliveries_due on public.webhook_deliveries (next_attempt_at) where status = 'pending';
create index if not exists idx_webhook_deliveries_endpoint on public.webhook_deliveries (endpoint_id, created_at desc);

-- Same lock-down as every other table: only the server's service role can touch these.
alter table public.api_keys enable row level security;
alter table public.webhook_endpoints enable row level security;
alter table public.webhook_deliveries enable row level security;
revoke all on table public.api_keys, public.webhook_endpoints, public.webhook_deliveries from anon, authenticated;
