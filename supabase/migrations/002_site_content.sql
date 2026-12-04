create table if not exists public.site_content (
  id uuid primary key default gen_random_uuid(),
  page_key text unique not null,
  title text,
  eyebrow text,
  subtitle text,
  description text,
  body text,
  phone text,
  whatsapp text,
  email text,
  location text,
  image_url text,
  social_links jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
create policy "Public can read site content" on public.site_content for select using (true);
create policy "Content managers can manage site content" on public.site_content for all using (public.has_admin_permission('content')) with check (public.has_admin_permission('content'));

create or replace function public.has_admin_permission(required_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active = true and (
      p.role = 'owner' or
      (p.role = 'admin' and required_permission in ('products','categories','orders','customers','communications','delivery','promotions','content')) or
      (p.role = 'sales_staff' and required_permission in ('orders','customers','communications','delivery')) or
      (p.role = 'inventory_staff' and required_permission in ('products','categories','inventory')) or
      (p.role = 'finance_staff' and required_permission = 'finance')
    )
  );
$$;
