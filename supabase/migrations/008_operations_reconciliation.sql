-- Delivery, expense and payment reconciliation tables used by the admin modules.
create table if not exists public.delivery_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'scheduled', 'out_for_delivery', 'delivered', 'failed', 'cancelled')),
  delivery_date date,
  delivery_time text,
  delivery_person text,
  delivery_phone text,
  delivery_charge numeric(12, 2) check (delivery_charge is null or delivery_charge >= 0),
  address text not null,
  instructions text,
  failure_reason text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists delivery_records_order_idx on public.delivery_records(order_id);
create index if not exists delivery_records_status_idx on public.delivery_records(delivery_status);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'other',
  description text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  expense_date date not null default current_date,
  reference text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.delivery_records enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Delivery staff read delivery records" on public.delivery_records;
create policy "Delivery staff read delivery records" on public.delivery_records for select to authenticated
  using (public.has_admin_permission('delivery') or public.has_admin_permission('orders'));
drop policy if exists "Delivery staff manage delivery records" on public.delivery_records;
create policy "Delivery staff manage delivery records" on public.delivery_records for all to authenticated
  using (public.has_admin_permission('delivery')) with check (public.has_admin_permission('delivery'));
drop policy if exists "Finance staff read expenses" on public.expenses;
create policy "Finance staff read expenses" on public.expenses for select to authenticated
  using (public.has_admin_permission('finance'));
drop policy if exists "Finance staff manage expenses" on public.expenses;
create policy "Finance staff manage expenses" on public.expenses for all to authenticated
  using (public.has_admin_permission('finance')) with check (public.has_admin_permission('finance'));

create or replace function public.reconcile_order_payment_totals(target_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_total numeric(12, 2);
  v_paid numeric(12, 2);
begin
  select coalesce(total_amount, subtotal, 0) into v_total from public.orders where id = target_order_id;
  select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = target_order_id and status = 'paid';
  update public.orders
  set deposit_amount = v_paid,
      balance_due = greatest(0, v_total - v_paid),
      payment_status = case when v_paid <= 0 then 'unpaid' when v_paid >= v_total then 'fully_paid' else 'partially_paid' end,
      updated_at = now()
  where id = target_order_id;
end;
$$;

create or replace function public.reconcile_order_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.reconcile_order_payment_totals(new.id);
  return new;
end;
$$;

drop trigger if exists orders_reconcile_payment_trigger on public.orders;
create trigger orders_reconcile_payment_trigger after insert or update of subtotal, total_amount on public.orders
for each row execute function public.reconcile_order_after_change();

update public.orders set total_amount = coalesce(total_amount, subtotal, 0) where total_amount is null;
do $$
declare order_row record;
begin
  for order_row in select id from public.orders loop
    perform public.reconcile_order_payment_totals(order_row.id);
  end loop;
end;
$$;
