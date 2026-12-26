-- Admin notifications: what guests and the payment provider did, for the bell in the admin panel.
-- Rows are written by triggers (so every route counts: website, webhook, checkout callback) and read by
-- permission. No guest name, phone or email is stored here.

create table public.admin_notifications (
  id bigint generated always as identity primary key,
  kind text not null,
  permission text not null references public.permissions (code),
  title text not null check (char_length(title) <= 200),
  link text not null check (link like '/admin/%'),
  created_at timestamptz not null default now()
);

-- The newest notice each staff member has seen.
create table public.admin_notification_reads (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_id bigint not null default 0
);

alter table public.admin_notifications enable row level security;
alter table public.admin_notification_reads enable row level security;

revoke all on public.admin_notifications, public.admin_notification_reads from public, anon, authenticated;
grant select on public.admin_notifications to authenticated;
grant select, insert, update on public.admin_notification_reads to authenticated;
grant all on public.admin_notifications, public.admin_notification_reads to service_role;

create policy admin_notifications_select on public.admin_notifications for select to authenticated
  using (public.has_permission(permission));

create policy admin_notification_reads_own on public.admin_notification_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A notice that can't be written must never stop the booking, payment or enquiry that caused it.
create function private.notify_admin(p_kind text, p_permission text, p_title text, p_link text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_notifications (kind, permission, title, link) values (p_kind, p_permission, p_title, p_link);
exception when others then
  raise warning 'admin notification % not saved: %', p_kind, sqlerrm;
end;
$$;
revoke execute on function private.notify_admin(text, text, text, text) from public, anon, authenticated;

create function private.rupees(p_minor bigint)
returns text
language sql immutable set search_path = ''
as $$ select '₹' || pg_catalog.to_char(p_minor / 100.0, 'FM99,99,99,990') $$;

-- Confirmed or cancelled by the guest (auth.uid() is the guest) or by payment (no signed-in user).
-- Staff actions carry a staff uid and are left out.
create function private.notify_booking()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'confirmed' and old.status <> 'confirmed' and (auth.uid() is null or auth.uid() = new.customer_id) then
    perform private.notify_admin('booking_confirmed', 'bookings.view',
      'Booking ' || new.reference || ' confirmed, ' || private.rupees(new.total_minor), '/admin/bookings/' || new.reference);
  elsif new.status = 'cancelled' and old.status not in ('cancelled', 'hold') and auth.uid() = new.customer_id then
    perform private.notify_admin('booking_cancelled', 'bookings.view',
      'Booking ' || new.reference || ' cancelled by the guest', '/admin/bookings/' || new.reference);
  end if;
  return null;
end;
$$;
create trigger notify_admin after update of status on public.bookings
  for each row execute function private.notify_booking();

create function private.notify_payment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ref text;
begin
  select reference into ref from public.bookings where id = new.booking_id;
  if new.review_reason is not null and old.review_reason is null then
    perform private.notify_admin('payment_attention', 'payments.view',
      'Payment needs attention on ' || ref || ', ' || private.rupees(new.amount_minor), '/admin/bookings/' || ref);
  elsif new.status = 'created' and coalesce(new.failure_reason, '') <> '' and new.failure_reason is distinct from old.failure_reason then
    perform private.notify_admin('payment_failed', 'payments.view', 'Payment failed on ' || ref, '/admin/bookings/' || ref);
  end if;
  return null;
end;
$$;
create trigger notify_admin after update on public.payments
  for each row execute function private.notify_payment();

create function private.notify_refund()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ref text;
begin
  if new.status <> old.status and new.status in ('processed', 'failed') then
    select b.reference into ref from public.payments p join public.bookings b on b.id = p.booking_id where p.id = new.payment_id;
    perform private.notify_admin('refund_' || new.status, 'payments.view',
      'Refund ' || new.status || ' on ' || ref || ', ' || private.rupees(new.amount_minor), '/admin/bookings/' || ref);
  end if;
  return null;
end;
$$;
create trigger notify_admin after update of status on public.refunds
  for each row execute function private.notify_refund();

create function private.notify_enquiry()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify_admin('enquiry', 'enquiries.view', 'New enquiry', '/admin/enquiries');
  return null;
end;
$$;
create trigger notify_admin after insert on public.enquiries
  for each row execute function private.notify_enquiry();

-- Every new profile starts as a customer (staff are promoted afterwards).
create function private.notify_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role = 'customer' then
    perform private.notify_admin('guest_registered', 'guests.view', 'New guest account', '/admin/guests');
  end if;
  return null;
end;
$$;
create trigger notify_admin after insert on public.profiles
  for each row execute function private.notify_profile();
