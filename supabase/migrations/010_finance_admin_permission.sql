-- Allow administrators to access Analytics & Revenue alongside owners and finance staff.
create or replace function public.has_admin_permission(requested_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active = true
      and (
        p.role = 'owner'
        or (
          p.role = 'admin'
          and requested_permission in (
            'products', 'categories', 'orders', 'customers',
            'communications', 'delivery', 'promotions', 'content',
            'reviews', 'finance'
          )
        )
        or (
          p.role = 'sales_staff'
          and requested_permission in ('orders', 'customers', 'communications', 'delivery')
        )
        or (
          p.role = 'inventory_staff'
          and requested_permission in ('products', 'categories', 'inventory')
        )
        or (p.role = 'finance_staff' and requested_permission = 'finance')
      )
  );
$$;
