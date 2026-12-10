-- Customer enquiries and internal messaging.
-- Apply this migration in the Supabase SQL Editor.

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'replied', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.enquiry_messages (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_type text not null check (sender_type in ('customer', 'admin')),
  body text not null check (char_length(trim(body)) > 0),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.communication_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Compatibility upgrades for the previously-created messaging schema.
-- These are safe when the richer columns already exist.
alter table public.enquiries add column if not exists name text;
alter table public.enquiries add column if not exists email text;
alter table public.enquiries add column if not exists phone text;
alter table public.enquiries add column if not exists last_message_at timestamptz default now();
alter table public.communication_templates add column if not exists body text;
alter table public.communication_templates add column if not exists message text;
alter table public.enquiries alter column customer_id drop not null;
alter table public.enquiry_messages add column if not exists sender_type text;
alter table public.enquiry_messages add column if not exists body text;
alter table public.enquiry_messages add column if not exists message text;
alter table public.enquiry_messages alter column sender_id drop not null;

update public.enquiries
set name = coalesce(name, 'Customer'), email = coalesce(email, ''), last_message_at = coalesce(last_message_at, created_at)
where name is null or email is null or last_message_at is null;
update public.enquiry_messages m
set body = coalesce(m.body, m.message), sender_type = coalesce(m.sender_type, case
  when exists (select 1 from public.profiles p where p.id = m.sender_id and p.role = 'customer') then 'customer'
  else 'admin' end)
where m.body is null or m.sender_type is null;
update public.communication_templates
set body = coalesce(body, message)
where body is null;
alter table public.enquiries alter column name set not null;
alter table public.enquiries alter column email set not null;
alter table public.enquiry_messages alter column body set not null;
alter table public.enquiry_messages alter column sender_type set not null;
alter table public.communication_templates alter column body set not null;
alter table public.enquiry_messages alter column message drop not null;
alter table public.communication_templates alter column message drop not null;

alter table public.enquiries drop constraint if exists enquiries_status_check;
alter table public.enquiries add constraint enquiries_status_check
  check (status in ('new', 'in_progress', 'replied', 'resolved', 'closed'));

create index if not exists enquiries_customer_id_idx on public.enquiries(customer_id);
create index if not exists enquiries_status_idx on public.enquiries(status);
create index if not exists enquiries_last_message_idx on public.enquiries(last_message_at desc);
create index if not exists enquiry_messages_enquiry_id_idx on public.enquiry_messages(enquiry_id, created_at);

alter table public.enquiries enable row level security;
alter table public.enquiry_messages enable row level security;
alter table public.communication_templates enable row level security;

drop policy if exists "customers read own enquiries" on public.enquiries;
create policy "customers read own enquiries" on public.enquiries
  for select to authenticated
  using (customer_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_active = true
  ));

drop policy if exists "communications staff read enquiries" on public.enquiries;
create policy "communications staff read enquiries" on public.enquiries
  for select to authenticated using (public.has_admin_permission('communications'));

drop policy if exists "communications staff update enquiries" on public.enquiries;
create policy "communications staff update enquiries" on public.enquiries
  for update to authenticated using (public.has_admin_permission('communications'))
  with check (public.has_admin_permission('communications'));

drop policy if exists "customers read own enquiry messages" on public.enquiry_messages;
create policy "customers read own enquiry messages" on public.enquiry_messages
  for select to authenticated using (exists (
    select 1 from public.enquiries e
    join public.profiles p on p.id = auth.uid() and p.is_active = true
    where e.id = enquiry_id and e.customer_id = auth.uid()
  ));

drop policy if exists "communications staff read messages" on public.enquiry_messages;
create policy "communications staff read messages" on public.enquiry_messages
  for select to authenticated using (public.has_admin_permission('communications'));

drop policy if exists "communications staff update messages" on public.enquiry_messages;
create policy "communications staff update messages" on public.enquiry_messages
  for update to authenticated using (public.has_admin_permission('communications'))
  with check (public.has_admin_permission('communications'));

drop policy if exists "communications staff manage templates" on public.communication_templates;
create policy "communications staff manage templates" on public.communication_templates
  for all to authenticated using (public.has_admin_permission('communications'))
  with check (public.has_admin_permission('communications'));

create or replace function public.create_customer_enquiry(
  p_name text, p_email text, p_phone text, p_subject text, p_body text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_enquiry_id uuid;
  current_user_id uuid := auth.uid();
begin
  if nullif(trim(p_name), '') is null or nullif(trim(p_email), '') is null
     or nullif(trim(p_subject), '') is null or nullif(trim(p_body), '') is null then
    raise exception 'Name, email, subject and message are required.';
  end if;

  if current_user_id is not null and not exists (
    select 1 from public.profiles where id = current_user_id and is_active = true
  ) then
    raise exception 'Your account is inactive and cannot send enquiries.';
  end if;

  insert into public.enquiries (customer_id, name, email, phone, subject)
  values (current_user_id, trim(p_name), lower(trim(p_email)), nullif(trim(p_phone), ''), trim(p_subject))
  returning id into new_enquiry_id;

  insert into public.enquiry_messages (enquiry_id, sender_id, sender_type, body)
  values (new_enquiry_id, current_user_id, 'customer', trim(p_body));

  return new_enquiry_id;
end;
$$;

create or replace function public.send_customer_enquiry_message(p_enquiry_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_message_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_active = true) then
    raise exception 'Your account is inactive and cannot send messages.';
  end if;
  if not exists (select 1 from public.enquiries where id = p_enquiry_id and customer_id = auth.uid()) then
    raise exception 'You are not allowed to reply to this enquiry.';
  end if;
  insert into public.enquiry_messages (enquiry_id, sender_id, sender_type, body)
  values (p_enquiry_id, auth.uid(), 'customer', trim(p_body)) returning id into new_message_id;
  update public.enquiries set status = 'in_progress', updated_at = now(), last_message_at = now() where id = p_enquiry_id;
  return new_message_id;
end;
$$;

create or replace function public.send_admin_enquiry_message(p_enquiry_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_message_id uuid;
begin
  if not public.has_admin_permission('communications') then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.enquiries where id = p_enquiry_id) then raise exception 'Enquiry not found'; end if;
  insert into public.enquiry_messages (enquiry_id, sender_id, sender_type, body)
  values (p_enquiry_id, auth.uid(), 'admin', trim(p_body)) returning id into new_message_id;
  update public.enquiries set status = 'replied', updated_at = now(), last_message_at = now() where id = p_enquiry_id;
  return new_message_id;
end;
$$;

create or replace function public.mark_enquiry_messages_read(p_enquiry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.has_admin_permission('communications') then
    update public.enquiry_messages set read_at = now()
    where enquiry_id = p_enquiry_id and sender_type = 'customer' and read_at is null;
  elsif exists (select 1 from public.enquiries where id = p_enquiry_id and customer_id = auth.uid()) then
    update public.enquiry_messages set read_at = now()
    where enquiry_id = p_enquiry_id and sender_type = 'admin' and read_at is null;
  else
    raise exception 'Not authorized';
  end if;
end;
$$;

grant execute on function public.create_customer_enquiry(text, text, text, text, text) to anon, authenticated;
grant execute on function public.send_customer_enquiry_message(uuid, text) to authenticated;
grant execute on function public.send_admin_enquiry_message(uuid, text) to authenticated;
grant execute on function public.mark_enquiry_messages_read(uuid) to authenticated;
