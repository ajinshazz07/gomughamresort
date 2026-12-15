-- Phase 5: the only way payments and refunds are written. Every function is security definer; all but
-- request_refund and mark_payment_reviewed are executable by service_role only (the server, after it has
-- checked the Razorpay signature and fetched the payment).
-- Placeholder rules until the owner answers (plan "Assumptions"):
--   PAYMENT_MINUTES  = 30  after the guest enters details, the booking waits this long for payment
--   CHECKOUT_MINUTES = 15  opening the payment keeps the rooms at least this long after the order is created (once)
-- Lock order everywhere: the payment row first, then its booking. Two calls for one payment (checkout callback
-- and webhook) queue on the payment row, so exactly one confirms the booking.
-- User-facing errors: 22023 bad input, KR002 wrong status, KR004 payment doesn't match the booking,
-- KR005 more than is left to refund, 42501 not allowed.

-- ============================================================ order
create function public.record_payment_order(p_booking_id uuid, p_provider text, p_order_id text, p_amount_minor bigint)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  checkout_minutes constant int := 15;  -- CHECKOUT_MINUTES
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null or b.status <> 'pending_payment' or not private.open_hold(b.id) then
    raise exception 'This booking can''t be paid now.' using errcode = 'KR002';
  end if;
  if exists (select 1 from public.payments where booking_id = b.id and status = 'created') then
    raise exception 'A payment is already open for this booking.' using errcode = 'KR002';
  end if;
  if p_amount_minor is distinct from b.total_minor then
    raise exception 'This payment doesn''t match the booking.' using errcode = 'KR004';
  end if;

  insert into public.payments (booking_id, provider, provider_order_id, amount_minor)
  values (b.id, p_provider, p_order_id, p_amount_minor);
  update public.inventory_holds set expires_at = greatest(expires_at, now() + make_interval(mins => checkout_minutes))
  where booking_id = b.id and released_at is null;
end;
$$;

create function public.open_payment_order(p_booking_id uuid)
returns table (provider_order_id text, amount_minor bigint)
language sql stable security definer set search_path = ''
as $$
  -- Only while the booking can still be paid: never reopen checkout for a cancelled, expired or run-out booking.
  select p.provider_order_id, p.amount_minor
  from public.payments p
  join public.bookings b on b.id = p.booking_id
  where p.booking_id = p_booking_id and p.status = 'created'
    and b.status = 'pending_payment' and private.open_hold(b.id);
$$;

-- ============================================================ capture: confirm exactly once
-- Returns 'confirmed', 'mismatch' (flagged amount_mismatch, booking untouched) or 'late' (flagged late_payment,
-- booking untouched). The same payment id again changes nothing and returns the stored outcome: 'late' or
-- 'mismatch' when the payment is flagged that way, otherwise 'already_confirmed'.
-- What was actually paid on a mismatch is written to failure_reason (≤ 300), for staff to see and refund.
create function public.record_payment_captured(
  p_order_id text, p_payment_id text, p_amount_minor bigint, p_currency text, p_method text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.payments;
  b public.bookings;
  outcome text;
  note text;
begin
  select * into p from public.payments where provider_order_id = p_order_id for update;
  if p.id is null then
    raise exception 'This payment doesn''t match the booking.' using errcode = 'KR004';
  end if;

  if p.status = 'paid' then
    if p.provider_payment_id = p_payment_id then
      return case p.review_reason when 'late_payment' then 'late' when 'amount_mismatch' then 'mismatch'
                                  else 'already_confirmed' end;
    end if;
    -- A second, different payment for an order already paid: the guest paid twice. Record it and flag it so
    -- staff refund the extra; an existing review reason is kept. (Not raised as an error: that would roll
    -- the flag back.) The same second payment again is recorded once.
    note := 'Second payment ' || coalesce(p_payment_id, '?') || ' for ' || coalesce(p_amount_minor::text, '?') || ' '
            || coalesce(p_currency, '?');
    update public.payments set review_reason = coalesce(review_reason, 'amount_mismatch'), reviewed_at = null,
      failure_reason = case
        when coalesce(failure_reason, '') = '' then left(note, 300)
        when strpos(failure_reason, note) > 0 then failure_reason
        else left(failure_reason || '; ' || note, 300) end
    where id = p.id;
    return 'mismatch';
  end if;

  select * into b from public.bookings where id = p.booking_id for update;

  if p_amount_minor is distinct from p.amount_minor or p_currency is distinct from p.currency then
    outcome := 'mismatch';
  elsif b.status in ('pending_payment', 'hold') and private.open_hold(b.id) then
    outcome := 'confirmed';
  else
    outcome := 'late';
  end if;

  if outcome = 'mismatch' then
    note := 'Paid ' || coalesce(p_amount_minor::text, '?') || ' ' || coalesce(p_currency, '?') || ', expected '
            || p.amount_minor || ' ' || p.currency || ' (' || coalesce(p_payment_id, '?') || ')';
    note := left(case when coalesce(p.failure_reason, '') = '' then note else p.failure_reason || '; ' || note end, 300);
  end if;

  update public.payments set status = 'paid', provider_payment_id = p_payment_id, method = left(p_method, 30),
    verified_at = now(), failure_reason = note,
    review_reason = case outcome when 'mismatch' then 'amount_mismatch' when 'late' then 'late_payment' end
  where id = p.id;

  if outcome = 'confirmed' then
    update public.bookings set status = 'confirmed', confirmed_at = now() where id = b.id;
    update public.inventory_holds set released_at = now(), release_reason = 'converted'
    where booking_id = b.id and released_at is null;
  end if;
  return outcome;
end;
$$;

-- The status stays 'created', so the guest can try again with the same order until the window ends.
create function public.record_payment_failed(p_order_id text, p_payment_id text, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.payments;
begin
  select * into p from public.payments where provider_order_id = p_order_id for update;
  if p.id is null then
    raise exception 'This payment doesn''t match the booking.' using errcode = 'KR004';
  end if;
  if p.status = 'created' then
    update public.payments set failure_reason = left(coalesce(p_reason, ''), 300) where id = p.id;
  end if;
end;
$$;

-- ============================================================ refunds (staff session)
create function public.request_refund(p_payment_id uuid, p_amount_minor bigint, p_reason text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.payments;
  refunded bigint;
  new_id uuid;
begin
  if not public.has_permission('refunds.create') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'Enter an amount to refund.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 3 and 300 then
    raise exception 'Give a reason (3 to 300 characters).' using errcode = '22023';
  end if;

  -- Locked before the sum, so two refunds at once can't both fit in what is left.
  select * into p from public.payments where id = p_payment_id for update;
  if p.id is null then
    raise exception 'Payment not found.' using errcode = '22023';
  end if;
  if p.status <> 'paid' then
    raise exception 'Only a paid payment can be refunded.' using errcode = 'KR002';
  end if;
  select coalesce(sum(amount_minor), 0) into refunded from public.refunds where payment_id = p.id and status <> 'failed';
  if refunded + p_amount_minor > p.amount_minor then
    raise exception 'That''s more than is left to refund.' using errcode = 'KR005';
  end if;

  insert into public.refunds (payment_id, amount_minor, reason, created_by)
  values (p.id, p_amount_minor, trim(p_reason), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- True only when this call moved the refund to 'processed' (the "refunded" email is sent exactly then).
-- A refund that is processed or failed is final: later results change nothing, so a failed refund can't come
-- back and count towards the total again.
create function public.record_refund_result(
  p_refund_id uuid, p_provider_refund_id text, p_status public.refund_status, p_failure text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  rf public.refunds;
begin
  select * into rf from public.refunds where id = p_refund_id for update;
  if rf.id is null then
    raise exception 'Refund not found.' using errcode = '22023';
  end if;
  if rf.status <> 'pending' then
    return false;
  end if;

  update public.refunds set provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id), status = p_status,
    failure_reason = case when p_status = 'failed' then left(p_failure, 300) end,
    processed_at = case when p_status = 'processed' then now() end
  where id = rf.id;
  return p_status = 'processed';
end;
$$;

create function public.mark_payment_reviewed(p_payment_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.has_permission('refunds.create') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  update public.payments set reviewed_at = coalesce(reviewed_at, now()) where id = p_payment_id;
  if not found then
    raise exception 'Payment not found.' using errcode = '22023';
  end if;
end;
$$;

-- ============================================================ changed Phase 4 functions (grants kept)
create or replace function public.complete_booking(
  p_booking_id uuid, p_guest_name text, p_guest_email text, p_guest_phone text, p_special_requests text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  payment_minutes constant int := 30;  -- PAYMENT_MINUTES
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null or b.customer_id is distinct from auth.uid() then
    raise exception 'Booking not found.' using errcode = '42501';
  end if;
  if b.status <> 'hold' then
    raise exception 'This booking is no longer waiting for your details.' using errcode = 'KR002';
  end if;
  if not private.open_hold(b.id) then
    raise exception 'This booking has expired. Please search again.' using errcode = 'KR002';
  end if;
  if char_length(trim(coalesce(p_guest_name, ''))) not between 2 and 100
     or coalesce(p_guest_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_guest_email) > 254
     or coalesce(p_guest_phone, '') !~ '^\+?[0-9][0-9 -]{6,18}$'
     or char_length(coalesce(p_special_requests, '')) > 500 then
    raise exception 'Check your details and try again.' using errcode = '22023';
  end if;

  update public.bookings set status = 'pending_payment', guest_name = trim(p_guest_name), guest_email = trim(p_guest_email),
    guest_phone = trim(p_guest_phone), special_requests = coalesce(trim(p_special_requests), '')
  where id = b.id;
  insert into public.booking_guests (booking_id, full_name, is_lead) values (b.id, trim(p_guest_name), true);
  update public.inventory_holds set expires_at = now() + make_interval(mins => payment_minutes) where booking_id = b.id;
end;
$$;

-- Staff confirm an online booking by hand only with a note saying how it was paid.
create or replace function public.confirm_booking(p_booking_id uuid, p_note text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
begin
  if not public.has_permission('bookings.update') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Booking not found.' using errcode = '22023';
  end if;
  if b.status in ('confirmed', 'checked_in', 'checked_out') then
    raise exception 'This booking is already confirmed.' using errcode = 'KR002';
  end if;
  if b.status not in ('hold', 'pending_payment') then
    raise exception 'This booking can''t be confirmed now.' using errcode = 'KR002';
  end if;
  if not private.open_hold(b.id) then
    raise exception 'This booking has expired. Please search again.' using errcode = 'KR002';
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say how this booking was paid.' using errcode = '22023';
  end if;

  update public.bookings set status = 'confirmed', confirmed_at = now(), staff_note = left(trim(p_note), 500)
  where id = b.id;
  update public.inventory_holds set released_at = now(), release_reason = 'converted'
  where booking_id = b.id and released_at is null;
end;
$$;

-- ============================================================ RLS: qualify the outer columns (same rules)
drop policy payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using (
    (select public.has_permission('payments.view'))
    or exists (select 1 from public.bookings b where b.id = payments.booking_id and b.customer_id = (select auth.uid()))
  );

drop policy refunds_select on public.refunds;
create policy refunds_select on public.refunds for select to authenticated
  using (
    (select public.has_permission('payments.view'))
    or exists (select 1 from public.payments p where p.id = refunds.payment_id)  -- RLS on payments decides
  );

-- ============================================================ access
revoke execute on function public.record_payment_order(uuid, text, text, bigint), public.open_payment_order(uuid),
  public.record_payment_captured(text, text, bigint, text, text), public.record_payment_failed(text, text, text),
  public.record_refund_result(uuid, text, public.refund_status, text)
  from public, anon, authenticated;
grant execute on function public.record_payment_order(uuid, text, text, bigint), public.open_payment_order(uuid),
  public.record_payment_captured(text, text, bigint, text, text), public.record_payment_failed(text, text, text),
  public.record_refund_result(uuid, text, public.refund_status, text)
  to service_role;

revoke execute on function public.request_refund(uuid, bigint, text), public.mark_payment_reviewed(uuid) from public, anon;
grant execute on function public.request_refund(uuid, bigint, text), public.mark_payment_reviewed(uuid) to authenticated, service_role;
