-- 011_daily_product_digest.sql
-- Customer preferences and daily new-arrivals email history.

-- 1. Customer email preferences
alter table public.profiles
  add column if not exists product_email_opt_in boolean
  not null default false,
  add column if not exists product_email_opt_in_at timestamptz;

-- 2. Daily campaign records
create table if not exists public.product_email_digests (
  id uuid primary key default gen_random_uuid(),
  digest_date date not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed', 'empty')),
  product_count integer not null default 0,
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  error_message text,
  created_at timestamptz not null default now()
);

-- 3. Products included in each digest
create table if not exists public.product_email_digest_items (
  id uuid primary key default gen_random_uuid(),
  digest_id uuid not null references public.product_email_digests(id)
    on delete cascade,
  product_id uuid not null references public.products(id)
    on delete restrict,
  product_name text not null,
  created_at timestamptz not null default now(),
  unique (digest_id, product_id),
  unique (product_id)
);

-- 4. Individual recipient delivery history
create table if not exists public.product_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  digest_id uuid not null references public.product_email_digests(id)
    on delete cascade,
  customer_id uuid not null references public.profiles(id)
    on delete cascade,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (digest_id, customer_id)
);

create index if not exists product_email_deliveries_status_idx
  on public.product_email_deliveries(digest_id, status);

create index if not exists product_email_digest_items_product_idx
  on public.product_email_digest_items(product_id);

-- 5. Protect campaign history with RLS
alter table public.product_email_digests enable row level security;
alter table public.product_email_digest_items enable row level security;
alter table public.product_email_deliveries enable row level security;

drop policy if exists "Finance and content admins view product digests"
  on public.product_email_digests;

create policy "Finance and content admins view product digests"
  on public.product_email_digests
  for select to authenticated
  using (
    public.has_admin_permission('finance')
    or public.has_admin_permission('content')
  );

drop policy if exists "Finance and content admins view digest items"
  on public.product_email_digest_items;

create policy "Finance and content admins view digest items"
  on public.product_email_digest_items
  for select to authenticated
  using (
    public.has_admin_permission('finance')
    or public.has_admin_permission('content')
  );

drop policy if exists "Finance and content admins view email deliveries"
  on public.product_email_deliveries;

create policy "Finance and content admins view email deliveries"
  on public.product_email_deliveries
  for select to authenticated
  using (
    public.has_admin_permission('finance')
    or public.has_admin_permission('content')
  );

-- 6. Allow customers to manage only their own email preference
drop policy if exists "Customers manage own product email preference"
  on public.profiles;

create policy "Customers manage own product email preference"
  on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Service role will perform campaign operations securely.
grant all on public.product_email_digests to service_role;
grant all on public.product_email_digest_items to service_role;
grant all on public.product_email_deliveries to service_role;
