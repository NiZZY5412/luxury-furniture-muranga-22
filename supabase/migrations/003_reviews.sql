create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  reviewer_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text,
  body text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  verified_purchase boolean not null default false,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  moderated_by uuid references auth.users(id)
);
alter table public.reviews enable row level security;
create policy "Public can read approved reviews" on public.reviews for select using (status = 'approved' or user_id = auth.uid() or public.has_admin_permission('reviews'));
create policy "Customers can submit own reviews" on public.reviews for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and verified_purchase = false);
create policy "Review moderators can manage reviews" on public.reviews for update using (public.has_admin_permission('reviews')) with check (public.has_admin_permission('reviews'));
create policy "Review moderators can delete reviews" on public.reviews for delete using (public.has_admin_permission('reviews'));

create or replace function public.has_admin_permission(required_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_active = true and (
      p.role = 'owner' or
      (p.role = 'admin' and required_permission in ('products','categories','orders','customers','communications','delivery','promotions','content','reviews')) or
      (p.role = 'sales_staff' and required_permission in ('orders','customers','communications','delivery')) or
      (p.role = 'inventory_staff' and required_permission in ('products','categories','inventory')) or
      (p.role = 'finance_staff' and required_permission = 'finance')
    )
  );
$$;
