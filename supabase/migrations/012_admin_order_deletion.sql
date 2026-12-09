-- Allow only active owners and administrators to delete unneeded orders.
-- Related delivery and inventory records are removed by their foreign keys;
-- payment records retain their history with order_id set to null.

drop policy if exists "Order managers can delete orders" on public.orders;
create policy "Order managers can delete orders"
  on public.orders for delete to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active = true
        and profiles.role in ('owner', 'admin')
    )
  );
