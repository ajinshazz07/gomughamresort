-- A guest may read the expiry of their own hold (the checkout page counts down to it).
drop policy inventory_holds_select on public.inventory_holds;
create policy inventory_holds_select on public.inventory_holds for select to authenticated
  using ((select public.has_permission('bookings.view'))
         or exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = (select auth.uid())));
