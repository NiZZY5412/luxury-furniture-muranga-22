-- Inventory controls for stocked and made-to-order furniture.
-- Apply after the existing products and orders tables are available.

alter table public.products
  add column if not exists inventory_mode text not null default 'stocked',
  add column if not exists inventory_method text not null default 'automatic',
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists reserved_quantity integer not null default 0,
  add column if not exists low_stock_threshold integer not null default 0,
  add column if not exists damaged_quantity integer not null default 0,
  add column if not exists returned_quantity integer not null default 0,
  add column if not exists cost_price numeric(12, 2);

alter table public.products
  drop constraint if exists products_inventory_mode_check,
  drop constraint if exists products_inventory_method_check,
  drop constraint if exists products_stock_quantity_check,
  drop constraint if exists products_reserved_quantity_check,
  drop constraint if exists products_low_stock_threshold_check,
  drop constraint if exists products_damaged_quantity_check,
  drop constraint if exists products_returned_quantity_check,
  drop constraint if exists products_cost_price_check;

alter table public.products
  add constraint products_inventory_mode_check check (inventory_mode in ('stocked', 'made_to_order')),
  add constraint products_inventory_method_check check (inventory_method in ('automatic', 'manual')),
  add constraint products_stock_quantity_check check (stock_quantity >= 0),
  add constraint products_reserved_quantity_check check (reserved_quantity >= 0),
  add constraint products_low_stock_threshold_check check (low_stock_threshold >= 0),
  add constraint products_damaged_quantity_check check (damaged_quantity >= 0),
  add constraint products_returned_quantity_check check (returned_quantity >= 0),
  add constraint products_cost_price_check check (cost_price is null or cost_price >= 0);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  product_name text,
  order_id uuid references public.orders(id) on delete set null,
  type text not null check (type in ('incoming', 'sale', 'reserved', 'released', 'damaged', 'returned', 'adjustment')),
  quantity integer not null check (quantity > 0),
  stock_before integer not null default 0,
  stock_after integer not null default 0,
  reserved_before integer not null default 0,
  reserved_after integer not null default 0,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.order_inventory_deductions (
  order_id uuid primary key references public.orders(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create index if not exists inventory_movements_product_created_idx
  on public.inventory_movements(product_id, created_at desc);
create index if not exists inventory_movements_order_idx
  on public.inventory_movements(order_id);

alter table public.inventory_movements enable row level security;
alter table public.order_inventory_deductions enable row level security;

drop policy if exists "inventory staff manage movements" on public.inventory_movements;
create policy "inventory staff manage movements"
  on public.inventory_movements for all to authenticated
  using (public.has_admin_permission('inventory'))
  with check (public.has_admin_permission('inventory'));

drop policy if exists "inventory staff read deductions" on public.order_inventory_deductions;
create policy "inventory staff read deductions"
  on public.order_inventory_deductions for select to authenticated
  using (public.has_admin_permission('inventory') or public.has_admin_permission('orders'));

create or replace function public.record_inventory_movement(
  p_product_id uuid,
  p_type text,
  p_quantity integer,
  p_stock_delta integer default 0,
  p_reserved_delta integer default 0,
  p_notes text default null,
  p_order_id uuid default null
)
returns public.inventory_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.products;
  v_stock_after integer;
  v_reserved_after integer;
  v_row public.inventory_movements;
begin
  if auth.uid() is not null and not public.has_admin_permission('inventory') and not public.has_admin_permission('orders') then
    raise exception 'Not authorized to change inventory';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Movement quantity must be greater than zero';
  end if;
  if p_type not in ('incoming', 'sale', 'reserved', 'released', 'damaged', 'returned', 'adjustment') then
    raise exception 'Unsupported inventory movement';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then raise exception 'Product not found'; end if;
  if v_product.inventory_mode = 'made_to_order' and (p_stock_delta <> 0 or p_reserved_delta <> 0) then
    raise exception 'Made-to-order products do not use stock quantities';
  end if;

  v_stock_after := v_product.stock_quantity + coalesce(p_stock_delta, 0);
  v_reserved_after := v_product.reserved_quantity + coalesce(p_reserved_delta, 0);
  if v_stock_after < 0 or v_reserved_after < 0 or v_reserved_after > v_stock_after then
    raise exception 'Inventory movement would create a negative available quantity';
  end if;

  update public.products
  set stock_quantity = v_stock_after,
      reserved_quantity = v_reserved_after,
      damaged_quantity = damaged_quantity + case when p_type = 'damaged' then p_quantity else 0 end,
      returned_quantity = returned_quantity + case when p_type = 'returned' then p_quantity else 0 end,
      availability = case
        when inventory_mode = 'made_to_order' then availability
        when v_stock_after - v_reserved_after <= 0 then 'out_of_stock'
        when availability = 'pre_order' then availability
        else 'in_stock'
      end,
      updated_at = now()
  where id = p_product_id;

  insert into public.inventory_movements (
    product_id, product_name, order_id, type, quantity,
    stock_before, stock_after, reserved_before, reserved_after,
    notes, created_by
  ) values (
    v_product.id, v_product.name, p_order_id, p_type, p_quantity,
    v_product.stock_quantity, v_stock_after,
    v_product.reserved_quantity, v_reserved_after,
    p_notes, auth.uid()
  ) returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.confirm_order_inventory(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
  v_product_id uuid;
  v_quantity integer;
  v_available integer;
begin
  if auth.uid() is not null and not public.has_admin_permission('orders') and not public.has_admin_permission('inventory') then
    raise exception 'Not authorized to confirm inventory';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if exists (select 1 from public.order_inventory_deductions where order_id = p_order_id) then
    return jsonb_build_object('deducted', false, 'reason', 'already_processed');
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(v_order.items, '[]'::jsonb)) loop
    if nullif(v_item->>'product_id', '') is null then continue; end if;
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := greatest(1, coalesce((v_item->>'quantity')::integer, 1));
    select * into v_product from public.products where id = v_product_id for update;
    if not found then raise exception 'Product % was not found', v_product_id; end if;
    if v_product.inventory_mode = 'made_to_order' or v_product.inventory_method = 'manual' then continue; end if;
    v_available := v_product.stock_quantity - v_product.reserved_quantity;
    if v_available < v_quantity then
      raise exception 'Insufficient stock for % (available %, requested %)', v_product.name, v_available, v_quantity;
    end if;
    perform public.record_inventory_movement(
      v_product.id, 'sale', v_quantity, -v_quantity, 0,
      format('Automatic deduction for order %s', coalesce(v_order.order_number, p_order_id::text)), p_order_id
    );
  end loop;

  insert into public.order_inventory_deductions(order_id, created_by)
  values (p_order_id, auth.uid());
  return jsonb_build_object('deducted', true, 'order_id', p_order_id);
end;
$$;

create or replace function public.restore_order_inventory(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
  v_product_id uuid;
  v_quantity integer;
begin
  if auth.uid() is not null and not public.has_admin_permission('orders') and not public.has_admin_permission('inventory') then
    raise exception 'Not authorized to restore inventory';
  end if;
  if not exists (select 1 from public.order_inventory_deductions where order_id = p_order_id) then
    return jsonb_build_object('restored', false, 'reason', 'not_processed');
  end if;
  select * into v_order from public.orders where id = p_order_id;
  for v_item in select value from jsonb_array_elements(coalesce(v_order.items, '[]'::jsonb)) loop
    if nullif(v_item->>'product_id', '') is null then continue; end if;
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := greatest(1, coalesce((v_item->>'quantity')::integer, 1));
    select * into v_product from public.products where id = v_product_id for update;
    if not found or v_product.inventory_mode = 'made_to_order' or v_product.inventory_method = 'manual' then continue; end if;
    perform public.record_inventory_movement(
      v_product.id, 'returned', v_quantity, v_quantity, 0,
      format('Restored after cancellation of order %s', coalesce(v_order.order_number, p_order_id::text)), p_order_id
    );
  end loop;
  delete from public.order_inventory_deductions where order_id = p_order_id;
  return jsonb_build_object('restored', true, 'order_id', p_order_id);
end;
$$;

revoke all on function public.record_inventory_movement(uuid, text, integer, integer, integer, text, uuid) from public;
revoke all on function public.confirm_order_inventory(uuid) from public;
revoke all on function public.restore_order_inventory(uuid) from public;
grant execute on function public.record_inventory_movement(uuid, text, integer, integer, integer, text, uuid) to authenticated;
grant execute on function public.confirm_order_inventory(uuid) to authenticated;
grant execute on function public.restore_order_inventory(uuid) to authenticated;

create or replace function public.handle_order_inventory_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed' then
    perform public.confirm_order_inventory(new.id);
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    perform public.restore_order_inventory(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists orders_inventory_status_trigger on public.orders;
create trigger orders_inventory_status_trigger
after update of status on public.orders
for each row execute function public.handle_order_inventory_status();
