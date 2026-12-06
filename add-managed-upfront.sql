-- RelayManaged: pay up front. Run once in the relaymanaged-dev Supabase SQL editor (safe to re-run).
-- Adds how each file is paid (split deposit or full) and lets the ledger hold a deposit row.
alter table public.managed_requests add column if not exists payment_option text not null default 'split';
alter table public.managed_requests add column if not exists upfront_cents int not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'managed_requests_payment_option_check') then
    alter table public.managed_requests add constraint managed_requests_payment_option_check check (payment_option in ('split','full'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'managed_requests_upfront_check') then
    alter table public.managed_requests add constraint managed_requests_upfront_check check (upfront_cents >= 0);
  end if;
end $$;
alter table public.managed_ledger drop constraint if exists managed_ledger_kind_check;
alter table public.managed_ledger add constraint managed_ledger_kind_check check (kind in ('invoice','payout','deposit'));
