-- Finance hardening for projects that already applied 005_mpesa_payments.sql.

drop policy if exists "finance staff manage payments" on public.payments;
drop policy if exists "finance staff insert manual payments" on public.payments;
drop policy if exists "finance staff update manual payments" on public.payments;
drop policy if exists "finance staff delete manual payments" on public.payments;

create policy "finance staff insert manual payments"
  on public.payments for insert to authenticated
  with check (
    public.has_admin_permission('finance')
    and (method <> 'mpesa' or status = 'pending')
  );

create policy "finance staff update manual payments"
  on public.payments for update to authenticated
  using (public.has_admin_permission('finance') and method <> 'mpesa')
  with check (public.has_admin_permission('finance') and method <> 'mpesa');

create policy "finance staff delete manual payments"
  on public.payments for delete to authenticated
  using (public.has_admin_permission('finance') and method <> 'mpesa');

create or replace function public.refresh_order_payment_totals()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_total numeric(12, 2);
  v_paid numeric(12, 2);
  v_order_id uuid;
begin
  if tg_op = 'DELETE' then v_order_id := old.order_id; else v_order_id := new.order_id; end if;
  if v_order_id is not null then
    select coalesce(total_amount, subtotal, 0) into v_total from public.orders where id = v_order_id;
    select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = v_order_id and status = 'paid';
    update public.orders
    set deposit_amount = v_paid,
        balance_due = greatest(0, v_total - v_paid),
        payment_status = case when v_paid <= 0 then 'unpaid' when v_paid >= v_total then 'fully_paid' else 'partially_paid' end,
        updated_at = now()
    where id = v_order_id;
  end if;

  if tg_op = 'UPDATE' and old.order_id is distinct from new.order_id and old.order_id is not null then
    select coalesce(total_amount, subtotal, 0) into v_total from public.orders where id = old.order_id;
    select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = old.order_id and status = 'paid';
    update public.orders
    set deposit_amount = v_paid,
        balance_due = greatest(0, v_total - v_paid),
        payment_status = case when v_paid <= 0 then 'unpaid' when v_paid >= v_total then 'fully_paid' else 'partially_paid' end,
        updated_at = now()
    where id = old.order_id;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
