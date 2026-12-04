-- Apply this migration in Supabase SQL Editor. Never put a service-role key in Vite.

alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists role text not null default 'sales_staff';

create table if not exists public.staff_invites (
  id uuid primary key default gen_random_uuid(), email text not null, full_name text not null,
  role text not null check (role in ('admin','sales_staff','inventory_staff','finance_staff')),
  status text not null default 'pending', invited_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id), action text not null,
  table_name text, record_id uuid, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.login_history (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id), email text,
  event text not null, ip_address inet, user_agent text, created_at timestamptz not null default now()
);

create or replace function public.has_admin_permission(required_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active = true and (
      p.role = 'owner' or
      (p.role = 'admin' and required_permission in ('products','categories','orders','customers','communications','delivery','promotions')) or
      (p.role = 'sales_staff' and required_permission in ('orders','customers','communications','delivery')) or
      (p.role = 'inventory_staff' and required_permission in ('products','categories','inventory')) or
      (p.role = 'finance_staff' and required_permission = 'finance')
    )
  );
$$;

alter table public.profiles enable row level security;
alter table public.staff_invites enable row level security;
alter table public.audit_logs enable row level security;
alter table public.login_history enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select to authenticated using (id = auth.uid() or public.has_admin_permission('customers'));
drop policy if exists "owner manages profiles" on public.profiles;
create policy "owner manages profiles" on public.profiles for update to authenticated using (public.has_admin_permission('staff')) with check (public.has_admin_permission('staff'));

drop policy if exists "authorized staff invites" on public.staff_invites;
create policy "authorized staff invites" on public.staff_invites for all to authenticated using (public.has_admin_permission('staff')) with check (public.has_admin_permission('staff'));
drop policy if exists "authorized audit read" on public.audit_logs;
create policy "authorized audit read" on public.audit_logs for select to authenticated using (public.has_admin_permission('staff'));
drop policy if exists "authorized login read" on public.login_history;
create policy "authorized login read" on public.login_history for select to authenticated using (public.has_admin_permission('staff') or user_id = auth.uid());

create or replace function public.revoke_staff_access(target_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_admin_permission('staff') then raise exception 'Not authorized'; end if;
  update public.profiles set is_active = false where id = target_user;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (auth.uid(), 'revoke_staff_access', 'profiles', target_user, jsonb_build_object('is_active', false));
end;
$$;

create or replace function public.record_audit_event(event_action text, event_table text, event_record uuid, event_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (auth.uid(), event_action, event_table, event_record, event_details);
end;
$$;

-- Use an Edge Function with the Supabase service role to send invitations through Auth.
-- The browser should only insert a pending staff_invites request, never call auth.admin directly.
