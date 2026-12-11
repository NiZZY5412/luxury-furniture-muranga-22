-- Persist customer login and website order notifications for authorized staff.
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  notification_type text not null check (notification_type in ('customer_login', 'customer_order')),
  title text not null,
  message text not null,
  customer_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists admin_notifications_unread_created_idx
  on public.admin_notifications (created_at desc) where is_read = false;

alter table public.admin_notifications enable row level security;

drop policy if exists "Authorized staff read admin notifications" on public.admin_notifications;
create policy "Authorized staff read admin notifications"
  on public.admin_notifications for select to authenticated
  using (public.has_admin_permission('orders') or public.has_admin_permission('customers'));

drop policy if exists "Authorized staff dismiss admin notifications" on public.admin_notifications;
create policy "Authorized staff dismiss admin notifications"
  on public.admin_notifications for update to authenticated
  using (public.has_admin_permission('orders') or public.has_admin_permission('customers'))
  with check (public.has_admin_permission('orders') or public.has_admin_permission('customers'));

grant select on public.admin_notifications to authenticated;
revoke update on public.admin_notifications from authenticated;
grant update (is_read) on public.admin_notifications to authenticated;

create or replace function public.record_customer_login_notification()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  customer_name text;
  customer_email text;
begin
  select full_name, email into customer_name, customer_email
  from public.profiles
  where id = auth.uid() and role = 'customer' and is_active = true;

  if not found then
    return;
  end if;

  -- Supabase can emit duplicate sign-in events during session restoration.
  if exists (
    select 1 from public.admin_notifications
    where notification_type = 'customer_login'
      and customer_id = auth.uid()
      and created_at > now() - interval '5 minutes'
  ) then
    return;
  end if;

  insert into public.admin_notifications (notification_type, title, message, customer_id)
  values (
    'customer_login',
    'Customer signed in',
    coalesce(nullif(customer_name, ''), customer_email, 'A customer') || ' signed in to their account.',
    auth.uid()
  );
end;
$$;

revoke all on function public.record_customer_login_notification() from public, anon;
grant execute on function public.record_customer_login_notification() to authenticated;

create or replace function public.notify_admins_of_customer_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  order_values jsonb := to_jsonb(new);
  customer_uuid uuid;
  customer_name text;
  order_reference text;
  order_total text;
begin
  customer_uuid := nullif(order_values ->> 'customer_id', '')::uuid;

  -- Only customer website orders should create this alert.
  if customer_uuid is null
     or coalesce(order_values ->> 'sales_channel', order_values ->> 'source', 'website') <> 'website' then
    return new;
  end if;

  customer_name := coalesce(nullif(order_values ->> 'customer_name', ''), 'A customer');
  order_reference := coalesce(nullif(order_values ->> 'order_number', ''), left(new.id::text, 8));
  order_total := coalesce(nullif(order_values ->> 'total_amount', ''), nullif(order_values ->> 'subtotal', ''), '0');

  insert into public.admin_notifications (notification_type, title, message, customer_id, order_id)
  values (
    'customer_order',
    'New customer order',
    customer_name || ' placed order ' || order_reference || ' for KSh ' || order_total || '. Review the order and delivery details.',
    customer_uuid,
    new.id
  );

  return new;
end;
$$;

drop trigger if exists admin_notify_customer_order on public.orders;
create trigger admin_notify_customer_order
  after insert on public.orders
  for each row execute function public.notify_admins_of_customer_order();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'admin_notifications'
  ) then
    execute 'alter publication supabase_realtime add table public.admin_notifications';
  end if;
end;
$$;
