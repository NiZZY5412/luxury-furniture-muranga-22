-- Persistent catalogue categories managed from the admin dashboard.
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  image text,
  display_order integer not null default 0 check (display_order >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists categories_display_order_idx
  on public.categories(display_order, name);

alter table public.categories enable row level security;

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories"
  on public.categories for select
  using (active = true or public.has_admin_permission('categories'));

drop policy if exists "Category managers can insert categories" on public.categories;
create policy "Category managers can insert categories"
  on public.categories for insert to authenticated
  with check (public.has_admin_permission('categories'));

drop policy if exists "Category managers can update categories" on public.categories;
create policy "Category managers can update categories"
  on public.categories for update to authenticated
  using (public.has_admin_permission('categories'))
  with check (public.has_admin_permission('categories'));

drop policy if exists "Category managers can delete categories" on public.categories;
create policy "Category managers can delete categories"
  on public.categories for delete to authenticated
  using (public.has_admin_permission('categories'));

insert into public.categories (name, slug, display_order)
values
  ('Sofas', 'sofas', 10),
  ('Beds', 'beds', 20),
  ('Dining Furniture', 'dining-furniture', 30),
  ('Office Furniture', 'office-furniture', 40),
  ('Wardrobes', 'wardrobes', 50),
  ('TV Stands', 'tv-stands', 60),
  ('Coffee Tables', 'coffee-tables', 70),
  ('Outdoor Furniture', 'outdoor-furniture', 80),
  ('Home Decor', 'home-decor', 90)
on conflict (slug) do nothing;
