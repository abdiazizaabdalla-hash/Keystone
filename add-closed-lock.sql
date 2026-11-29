-- Closed-deal lock: remember when a deal was marked Closed. Safe to run more than once.
-- Deals closed before this runs keep closed_at empty and are never locked.
alter table transactions add column if not exists closed_at timestamptz;
