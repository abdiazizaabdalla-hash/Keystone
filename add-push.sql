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
