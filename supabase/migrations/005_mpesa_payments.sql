-- M-Pesa payment ledger and order payment state.

alter table public.orders
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text,
  add column if not exists deposit_amount numeric(12, 2) not null default 0,
  add column if not exists balance_due numeric(12, 2),
  add column if not exists total_amount numeric(12, 2);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  customer_name text,
  customer_phone text,
  amount numeric(12, 2) not null check (amount > 0),
  method text not null default 'mpesa' check (method in ('mpesa', 'bank_transfer', 'cash', 'card')),
  transaction_reference text,
  checkout_request_id text unique,
  merchant_request_id text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  payment_date timestamptz,
  paid_at timestamptz,
  result_code text,
  result_description text,
  metadata jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_order_idx on public.payments(order_id);
create index if not exists payments_status_idx on public.payments(status);
create index if not exists payments_reference_idx on public.payments(transaction_reference);

alter table public.payments enable row level security;

drop policy if exists "finance staff read payments" on public.payments;
create policy "finance staff read payments"
  on public.payments for select to authenticated
  using (public.has_admin_permission('finance') or public.has_admin_permission('orders'));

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
        payment_status = case
          when v_paid <= 0 then 'unpaid'
          when v_paid >= v_total then 'fully_paid'
          else 'partially_paid'
        end,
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

drop trigger if exists payments_refresh_order_trigger on public.payments;
create trigger payments_refresh_order_trigger
after insert or update or delete on public.payments
for each row execute function public.refresh_order_payment_totals();
