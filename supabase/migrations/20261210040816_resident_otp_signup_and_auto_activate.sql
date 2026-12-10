-- Public resident registration: activate only the least-privileged village role.
-- Contact number and NIC are stored in a non-exposed private schema.

create schema if not exists private;
alter schema private owner to postgres;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.profile_contact_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mobile_number text,
  nic_number text,
  signup_channel text not null check (signup_channel in ('email', 'phone')),
  created_at timestamptz not null default now()
);

alter table private.profile_contact_data owner to postgres;
alter table private.profile_contact_data enable row level security;
revoke all on table private.profile_contact_data from public, anon, authenticated;

comment on table private.profile_contact_data is
  'Private resident contact details and NIC. Not exposed to the Supabase Data API.';

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_village_name text := nullif(trim(v_meta->>'village_name'), '');
  v_district text := nullif(trim(v_meta->>'district'), '');
  v_village_id uuid := null;
  v_email text := nullif(lower(trim(coalesce(new.email, v_meta->>'contact_email'))), '');
  v_phone text := nullif(trim(coalesce(new.phone, v_meta->>'contact_phone')), '');
  v_nic text := nullif(upper(trim(v_meta->>'nic_number')), '');
  v_name text := nullif(trim(v_meta->>'display_name'), '');
  v_language text := lower(coalesce(v_meta->>'preferred_language', 'si'));
  v_channel text := case when new.phone is not null then 'phone' else 'email' end;
begin
  if v_language not in ('si', 'en', 'ta') then
    v_language := 'si';
  end if;

  if v_village_name is not null then
    select v.id into v_village_id
    from public.villages v
    where v.is_simulated = false
      and lower(trim(v.name)) = lower(v_village_name)
      and (v_district is null or lower(coalesce(v.district, '')) = lower(v_district))
    order by v.created_at
    limit 1;
  end if;

  -- Never derive a privileged role from user-editable signup metadata.
  -- Public self-registration always creates an active resident account.
  insert into public.profiles
    (id, email, display_name, role, is_active, requested_portal,
     requested_village_name, requested_district, village_id, preferred_language)
  values
    (new.id, v_email,
     coalesce(v_name, split_part(coalesce(v_email, new.phone, 'Resident'), '@', 1)),
     'villager', true, 'villager',
     v_village_name, v_district, v_village_id, v_language)
  on conflict (id) do nothing;

  insert into private.profile_contact_data
    (user_id, mobile_number, nic_number, signup_channel)
  values
    (new.id, v_phone, v_nic, v_channel)
  on conflict (user_id) do update
    set mobile_number = excluded.mobile_number,
        nic_number = excluded.nic_number,
        signup_channel = excluded.signup_channel;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
    - 'contact_email' - 'contact_phone' - 'nic_number' - 'signup_channel'
  where id = new.id;

  return new;
end;
$function$;

alter function public.handle_new_auth_user() owner to postgres;
