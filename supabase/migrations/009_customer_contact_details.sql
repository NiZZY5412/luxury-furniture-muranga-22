-- Keep customer contact details available to the authenticated customer and CRM.
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists phone text;

-- Update the existing registration function used by on_auth_user_created.
-- This does not create another trigger.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    'customer'
  )
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    email = coalesce(excluded.email, public.profiles.email),
    phone = coalesce(excluded.phone, public.profiles.phone);
  return new;
end;
$$;

update public.profiles p
set email = u.email,
    phone = coalesce(p.phone, nullif(u.raw_user_meta_data ->> 'phone', ''))
from auth.users u
where p.id = u.id and (p.email is null or p.phone is null);
