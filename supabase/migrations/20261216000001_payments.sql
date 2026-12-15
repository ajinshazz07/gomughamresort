-- Phase 5: payments, refunds and the webhook event log.
-- Access rules: docs/architecture/roles-and-permissions.md §5. These tables are written only by the
-- security definer functions of the next migration (service_role); anon and authenticated can only read.

create type public.payment_status as enum ('created', 'paid', 'failed');
create type public.refund_status as enum ('pending', 'processed', 'failed');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  provider text not null check (provider in ('razorpay', 'fake')),
  provider_order_id text not null unique,
  provider_payment_id text unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status public.payment_status not null default 'created',
  method text check (char_length(method) <= 30),
  failure_reason text check (char_length(failure_reason) <= 300),
  verified_at timestamptz,
  review_reason text check (review_reason in ('late_payment', 'amount_mismatch')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  provider_refund_id text unique,
  amount_minor bigint not null check (amount_minor > 0),
  status public.refund_status not null default 'pending',
  reason text not null check (char_length(reason) between 3 and 300),
  failure_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

-- One row per webhook event already handled (the payload is not stored).
create table public.payment_events (
  event_id text primary key,  -- Razorpay x-razorpay-event-id
  event_type text not null,
  payment_id uuid references public.payments (id),
  outcome text not null check (char_length(outcome) <= 100),
  received_at timestamptz not null default now()
);

-- A booking has at most one open order at a time.
create unique index payments_one_open_order on public.payments (booking_id) where status = 'created';
create index payments_booking_idx on public.payments (booking_id);
create index payments_needs_review_idx on public.payments (review_reason)
  where review_reason is not null and reviewed_at is null;
create index refunds_payment_idx on public.refunds (payment_id);
create index payment_events_payment_idx on public.payment_events (payment_id);

create trigger set_updated_at before update on public.payments for each row execute function private.set_updated_at();

-- ============================================================ access (§5)
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.payment_events enable row level security;

revoke all on public.payments, public.refunds, public.payment_events from public, anon, authenticated;
grant select on public.payments, public.refunds, public.payment_events to authenticated;
grant all on public.payments, public.refunds, public.payment_events to service_role;

create policy payments_select on public.payments for select to authenticated
  using (
    (select public.has_permission('payments.view'))
    or exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = (select auth.uid()))
  );

create policy refunds_select on public.refunds for select to authenticated
  using (
    (select public.has_permission('payments.view'))
    or exists (select 1 from public.payments p where p.id = payment_id)  -- RLS on payments decides
  );

create policy payment_events_select on public.payment_events for select to authenticated
  using ((select public.has_permission('payments.view')));
