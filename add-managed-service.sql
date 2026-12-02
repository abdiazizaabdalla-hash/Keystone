-- RelayManaged: brokerages and agents hand files to vetted independent coordinators; the first coordinator to accept is added to the
-- file; after BOTH sides confirm the closing the coordinator is paid and the payer is invoiced.
-- NOT APPLIED. Review, then run once in the Supabase SQL editor. Safe to re-run. All access goes through server routes (service role).
-- A managed file is a normal row in transactions / listings; managed_requests only adds the service layer on top.

create table if not exists public.managed_coordinators (
  user_id uuid primary key,
  status text not null default 'applied' check (status in ('applied','waitlist','active','paused','declined')),
  available boolean not null default false,
  states text[] not null default '{}',
  deal_types text[] not null default '{}',
  monthly_capacity int not null default 3 check (monthly_capacity between 1 and 30),
  years_experience int not null default 0,
  business_name text,
  website text,
  bio text,
  last_assigned_at timestamptz,
  applied_at timestamptz not null default now(),
  waitlisted_at timestamptz,
  activated_at timestamptz
);

create sequence if not exists public.managed_request_seq start 1001;

-- Per-customer pricing: an agent or brokerage can have its own fee and payout. No row means the defaults ($500 fee, $150 payout).
create table if not exists public.managed_pricing (
  payer_user_id uuid primary key,
  fee_cents int not null check (fee_cents >= 0),
  payout_cents int not null check (payout_cents >= 0),
  retention_cents int not null default 0 check (retention_cents >= 0),
  note text,
  updated_at timestamptz not null default now(),
  constraint managed_pricing_payout_le_fee check (payout_cents <= fee_cents)
);
alter table public.managed_pricing enable row level security;

create table if not exists public.managed_requests (
  id uuid primary key default gen_random_uuid(),
  number text unique default ('RM-' || nextval('public.managed_request_seq')),
  kind text not null check (kind in ('transaction','listing')),
  transaction_id uuid references public.transactions(id) on delete set null,
  listing_id uuid references public.listings(id) on delete set null,
  requested_by uuid not null,
  payer_type text not null check (payer_type in ('brokerage','agent')),
  payer_user_id uuid not null,
  brokerage_owner_id uuid,
  city text not null,
  state text not null,
  deal_type text not null check (deal_type in ('Resale','New build','Commercial','Land')),
  side text,
  key_date date not null,
  status text not null default 'submitted' check (status in ('submitted','offered','assigned','in_progress','awaiting_confirmation','closed','unfilled','cancelled')),
  tc_user_id uuid,
  fee_cents int not null default 50000 check (fee_cents >= 0),
  payout_cents int not null default 15000 check (payout_cents >= 0),
  retention_cents int not null default 0 check (retention_cents >= 0),
  excluded_tc_ids uuid[] not null default '{}',
  disputed boolean not null default false,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  assigned_at timestamptz,
  closed_at timestamptz,
  -- the file is created after a coordinator accepts; the client then confirms everything is set up correctly
  setup_approved_at timestamptz,
  setup_approved_by uuid,
  constraint managed_requests_payout_le_fee check (payout_cents <= fee_cents)
);
create index if not exists idx_managed_requests_status on public.managed_requests (status);
create index if not exists idx_managed_requests_tc on public.managed_requests (tc_user_id) where tc_user_id is not null;
create index if not exists idx_managed_requests_payer on public.managed_requests (payer_user_id);

create table if not exists public.managed_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.managed_requests(id) on delete cascade,
  tc_user_id uuid not null,
  status text not null default 'offered' check (status in ('offered','accepted','declined','expired','withdrawn')),
  payout_cents int not null,
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (request_id, tc_user_id)
);
create index if not exists idx_managed_offers_tc on public.managed_offers (tc_user_id, status);

create table if not exists public.managed_confirmations (
  request_id uuid not null references public.managed_requests(id) on delete cascade,
  party text not null check (party in ('coordinator','client')),
  confirmed_by uuid,
  auto boolean not null default false,
  confirmed_at timestamptz not null default now(),
  primary key (request_id, party)
);

-- One row per money movement. The unique key is the idempotency guard: a retry hits the conflict instead of paying twice.
create table if not exists public.managed_ledger (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.managed_requests(id) on delete restrict,
  kind text not null check (kind in ('invoice','payout')),
  idempotency_key text not null unique,
  amount_cents int not null check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending','settled','waiting','failed')),
  stripe_ref text,
  message text,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  paid_at timestamptz
);
alter table public.managed_ledger add column if not exists paid_at timestamptz;

create table if not exists public.managed_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text,
  detail text
);

alter table public.managed_coordinators enable row level security;
alter table public.managed_requests enable row level security;
alter table public.managed_offers enable row level security;
alter table public.managed_confirmations enable row level security;
alter table public.managed_ledger enable row level security;
alter table public.managed_audit enable row level security;

-- Atomic accept: locks the request row, so two coordinators accepting at once cannot both win.
create or replace function public.managed_accept_offer(p_offer uuid, p_tc uuid)
returns text language plpgsql security definer set search_path = public as $$
declare o public.managed_offers; r public.managed_requests; c public.managed_coordinators; load int;
begin
  select * into o from public.managed_offers where id = p_offer;
  if not found or o.tc_user_id <> p_tc then return 'not_yours'; end if;
  select * into r from public.managed_requests where id = o.request_id for update;
  select * into o from public.managed_offers where id = p_offer for update;
  if o.status <> 'offered' or r.tc_user_id is not null or r.status <> 'offered' then return 'gone'; end if;
  if o.expires_at <= now() then return 'expired'; end if;
  select * into c from public.managed_coordinators where user_id = p_tc for update;
  if not found or c.status <> 'active' or not c.available then return 'unavailable'; end if;
  select count(*) into load from public.managed_requests
    where tc_user_id = p_tc and status <> 'cancelled' and date_trunc('month', assigned_at) = date_trunc('month', now());
  if load >= c.monthly_capacity then return 'capacity'; end if;
  update public.managed_offers set status = 'accepted' where id = p_offer;
  update public.managed_offers set status = 'withdrawn' where request_id = r.id and id <> p_offer and status = 'offered';
  update public.managed_requests set tc_user_id = p_tc, status = 'assigned', assigned_at = now() where id = r.id;
  update public.managed_coordinators set last_assigned_at = now() where user_id = p_tc;
  return 'ok';
end $$;
revoke all on function public.managed_accept_offer(uuid, uuid) from public, anon, authenticated;
