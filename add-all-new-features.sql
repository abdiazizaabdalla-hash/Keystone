-- All new Relay tables in one script (API keys + webhooks, connected accounts/Slack, AI read cache, push notifications).
-- Safe to re-run: every statement is idempotent. Run in the Supabase SQL editor.

-- ===== add-api-and-webhooks.sql =====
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

-- ===== add-connected-accounts.sql =====
-- Tokens are stored encrypted by the server (AES-256-GCM); nothing here is readable from the browser.
create table if not exists public.connected_accounts (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  provider      text not null check (provider in ('slack')),
  external_id   text not null,                 -- Slack workspace (team) id
  display_name  text,                          -- Slack workspace name
  token_encrypted text not null,
  scopes        text,
  status        text not null default 'connected' check (status in ('connected', 'needs_reconnect')),
  config        jsonb not null default '{}'::jsonb,   -- chosen channel and which events to post
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (owner_user_id, provider)
);
create index if not exists idx_connected_accounts_owner on public.connected_accounts (owner_user_id);

alter table public.connected_accounts enable row level security;
revoke all on table public.connected_accounts from anon, authenticated;

-- ===== add-ai-read-cache.sql =====
-- Remembers the result of an AI contract read for the same person and the exact same file, so re-uploading it costs nothing.
-- Only the extracted fields are kept (the same details that end up on the deal), never the document; rows older than 30 days are removed daily.
create table if not exists public.ai_read_cache (
  user_id    uuid not null,
  file_hash  text not null,
  version    text not null,           -- model + prompt version; changing either starts fresh
  result     jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, file_hash, version)
);
create index if not exists idx_ai_read_cache_created on public.ai_read_cache (created_at);
alter table public.ai_read_cache enable row level security;
revoke all on table public.ai_read_cache from anon, authenticated;

-- ===== add-push.sql =====
-- Push notifications for the installable app. Run once in the Supabase SQL editor.
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failures int not null default 0
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated;

alter table notifications add column if not exists pushed_at timestamptz;
-- Rows that already exist were seen in the bell; do not push them.
update notifications set pushed_at = now() where pushed_at is null;
create index if not exists notifications_unpushed_idx on notifications (created_at) where pushed_at is null;


-- ===== Agent visits (add-agent-visits.sql) =====
create table if not exists public.agent_visits (
  id uuid primary key default gen_random_uuid(),
  agent_user_id uuid not null,
  transaction_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_visits_agent on public.agent_visits (agent_user_id, created_at desc);
create index if not exists idx_agent_visits_tx on public.agent_visits (transaction_id, created_at desc);
alter table public.agent_visits enable row level security;
revoke all on table public.agent_visits from anon, authenticated;

-- Closed-deal lock (72-hour undo window, then the file locks). Deals closed before this runs are never locked.
alter table transactions add column if not exists closed_at timestamptz;

-- Deal types: tag a deal (Short Sale, REO, Cash...); email rules can be limited to some types.
alter table transactions add column if not exists deal_type text;
alter table template_rules add column if not exists deal_types text[] not null default '{}';
