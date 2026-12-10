-- Department portal self-registration for temporary testing.
-- Department accounts are active, least-privilege read-only viewers and can see sample rows only.

alter table private.profile_contact_data
  add column if not exists department_name text,
  add column if not exists office_name text,
  add column if not exists office_town text;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_requested_portal text := case
    when v_meta->>'requested_portal' = 'officer' then 'officer'
    else 'villager'
  end;
  v_role text := case
    when v_meta->>'requested_portal' = 'officer' then 'viewer'
    else 'villager'
  end;
  v_village_name text := nullif(trim(v_meta->>'village_name'), '');
  v_district text := nullif(trim(v_meta->>'district'), '');
  v_village_id uuid := null;
  v_email text := nullif(lower(trim(coalesce(new.email, v_meta->>'contact_email'))), '');
  v_phone text := nullif(trim(coalesce(new.phone, v_meta->>'contact_phone')), '');
  v_nic text := nullif(upper(trim(v_meta->>'nic_number')), '');
  v_name text := nullif(trim(v_meta->>'display_name'), '');
  v_department_name text := nullif(trim(v_meta->>'department_name'), '');
  v_office_name text := nullif(trim(v_meta->>'office_name'), '');
  v_office_town text := nullif(trim(v_meta->>'office_town'), '');
  v_channel text := case when new.phone is not null then 'phone' else 'email' end;
begin
  if v_email is null then
    raise exception 'A valid email address is required.' using errcode = '23514';
  end if;

  if v_phone is null or v_phone !~ '^\+947[0-9]{8}$' then
    raise exception 'Enter a valid Sri Lankan mobile number.' using errcode = '23514';
  end if;

  if v_requested_portal = 'officer' then
    if v_department_name is distinct from 'Department of Wildlife Conservation' then
      raise exception 'Choose the Department of Wildlife Conservation.' using errcode = '23514';
    end if;
    if v_nic is null or not (v_nic ~ '^[0-9]{12}$' or v_nic ~ '^[0-9]{9}[VX]$') then
      raise exception 'Enter a valid Sri Lankan NIC number.' using errcode = '23514';
    end if;
    if v_office_name is null or v_office_town is null then
      raise exception 'Office name and office town are required.' using errcode = '23514';
    end if;
    v_village_name := null;
    v_district := null;
  else
    if v_village_name is null or v_district is null then
      raise exception 'Village and district are required.' using errcode = '23514';
    end if;
  end if;

  if v_requested_portal = 'villager' then
    select v.id into v_village_id
    from public.villages v
    where v.is_simulated = false
      and lower(trim(v.name)) = lower(v_village_name)
      and lower(coalesce(v.district, '')) = lower(v_district)
    order by v.created_at
    limit 1;
  end if;

  insert into public.profiles
    (id, email, display_name, role, is_active, requested_portal,
     requested_village_name, requested_district, village_id, preferred_language)
  values
    (new.id, v_email,
     coalesce(v_name, split_part(coalesce(v_email, new.phone, 'User'), '@', 1)),
     v_role, true, v_requested_portal,
     v_village_name, v_district, v_village_id, 'en')
  on conflict (id) do nothing;

  insert into private.profile_contact_data
    (user_id, mobile_number, nic_number, signup_channel, department_name, office_name, office_town)
  values
    (new.id, v_phone, v_nic, v_channel, v_department_name, v_office_name, v_office_town)
  on conflict (user_id) do update
    set mobile_number = excluded.mobile_number,
        nic_number = excluded.nic_number,
        signup_channel = excluded.signup_channel,
        department_name = excluded.department_name,
        office_name = excluded.office_name,
        office_town = excluded.office_town;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
    - 'contact_email' - 'contact_phone' - 'nic_number' - 'signup_channel'
    - 'department_name' - 'office_name' - 'office_town'
  where id = new.id;

  return new;
end;
$function$;

-- The Department demo role must not be able to read real locations or operational records.
drop policy if exists elephants_select_access on public.elephants;
create policy elephants_select_access on public.elephants for select to authenticated
using (is_simulated = true or public.has_any_role(array['admin','officer','researcher']::text[]));

drop policy if exists devices_select_access on public.devices;
create policy devices_select_access on public.devices for select to authenticated
using (is_simulated = true or public.has_any_role(array['admin','officer','researcher']::text[]));

drop policy if exists villages_select_access on public.villages;
create policy villages_select_access on public.villages for select to authenticated
using (is_simulated = true or public.has_any_role(array['admin','officer','researcher']::text[]));

drop policy if exists geofences_select_authorized on public.geofences;
create policy geofences_select_authorized on public.geofences for select to authenticated
using (public.has_any_role(array['admin','officer','researcher']::text[]));
