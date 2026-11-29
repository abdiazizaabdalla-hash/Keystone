-- Connected accounts (Slack first; other providers reuse this table). Safe to re-run. Run in the Supabase SQL editor.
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
