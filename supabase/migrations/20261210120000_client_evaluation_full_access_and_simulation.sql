-- Supersedes the temporary Department viewer registration migration.
-- Client evaluation mode: Department self-registration receives officer workflows.
-- All sample GPS data remains explicitly simulated and resident access to telemetry
-- continues to be restricted to simulated rows only.

alter table public.safety_messages
  add column if not exists is_simulated boolean not null default false;

alter table public.resident_reports
  add column if not exists is_simulated boolean not null default false;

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
    when v_meta->>'requested_portal' = 'officer' then 'officer'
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

  if v_phone is null or left(v_phone,3) <> '+94'
     or substring(v_phone from 4) !~ '^7[0-9]{8}$' then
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
    where lower(trim(v.name)) = lower(v_village_name)
      and lower(coalesce(v.district, '')) = lower(v_district)
    order by v.is_simulated, v.created_at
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

create or replace function private.can_read_safety_message(p_target_village_id uuid, p_radius_km integer)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.profiles p
    join public.villages home on home.id = p.village_id
    join public.villages target on target.id = p_target_village_id
    where p.id = (select auth.uid())
      and p.role = 'villager'
      and p.is_active = true
      and home.centroid_latitude is not null
      and home.centroid_longitude is not null
      and target.centroid_latitude is not null
      and target.centroid_longitude is not null
      and extensions.st_dwithin(
        extensions.st_setsrid(extensions.st_makepoint(home.centroid_longitude,home.centroid_latitude),4326)::extensions.geography,
        extensions.st_setsrid(extensions.st_makepoint(target.centroid_longitude,target.centroid_latitude),4326)::extensions.geography,
        least(greatest(coalesce(p_radius_km,1),1),50)*1000
      )
  );
$function$;

create or replace function private.report_to_alert()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_village text;
begin
  if new.report_type in ('conflict_incident','elephant_in_village','injured_wildlife','road_safety') then
    select name into v_village from public.villages where id = new.village_id;
    insert into public.alerts (alert_type,severity,title,description,status,latitude,longitude,is_simulated)
    values (
      'conflict_report',
      case when new.report_type in ('conflict_incident','elephant_in_village') then 'high' else 'medium' end,
      '[AUTO] Resident report: ' || replace(new.report_type,'_',' ') || coalesce(' (' || v_village || ')',''),
      'A resident submitted a ' || replace(new.report_type,'_',' ') || ' report. Unverified until reviewed by an officer. Open Reports to review.' ||
        case when new.is_simulated then ' [SIMULATION]' else '' end,
      'open',new.latitude,new.longitude,new.is_simulated
    );
  end if;
  return new;
end;
$function$;

update public.profiles
set role = 'officer', updated_at = now()
where requested_portal = 'officer' and role = 'viewer';

drop policy if exists geofences_select_authorized on public.geofences;
create policy geofences_select_authorized on public.geofences for select to authenticated
using (is_simulated = true or has_any_role(array['admin','officer','researcher']));

drop policy if exists resident_reports_select_samples on public.resident_reports;
create policy resident_reports_select_samples on public.resident_reports for select to authenticated
using (is_simulated = true and has_any_role(array['villager']));

drop policy if exists safety_messages_insert_staff on public.safety_messages;
create policy safety_messages_insert_staff on public.safety_messages for insert to authenticated
with check (
  has_any_role(array['admin','officer'])
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.villages v
    where v.id = safety_messages.target_village_id
      and v.is_simulated = safety_messages.is_simulated
  )
);

drop policy if exists safety_messages_update_staff on public.safety_messages;
create policy safety_messages_update_staff on public.safety_messages for update to authenticated
using (has_any_role(array['admin','officer']))
with check (
  has_any_role(array['admin','officer'])
  and exists (
    select 1 from public.villages v
    where v.id = safety_messages.target_village_id
      and v.is_simulated = safety_messages.is_simulated
  )
);

-- Five synthetic animal records, their devices and village map references.
insert into public.elephants
  (id,local_code,name,sex,estimated_age_years,identifying_features,status,is_simulated)
values
  ('10000000-0000-4000-8000-000000000001','SL-SAMPLE-001','Kiri','female',28,'Illustrative sample tracking subject.','active',true),
  ('10000000-0000-4000-8000-000000000002','SL-SAMPLE-002','Raja','male',32,'Illustrative sample tracking subject.','active',true),
  ('10000000-0000-4000-8000-000000000003','SL-SAMPLE-003','Nila','female',19,'Illustrative sample tracking subject.','active',true),
  ('10000000-0000-4000-8000-000000000004','SL-SAMPLE-004','Dala','male',24,'Illustrative sample tracking subject.','active',true),
  ('10000000-0000-4000-8000-000000000005','SL-SAMPLE-005','Tharu','female',16,'Illustrative sample tracking subject.','active',true)
on conflict (local_code) do nothing;

insert into public.devices
  (id,device_code,hardware_version,firmware_version,communication_mode,status,assigned_elephant_id,battery_pct,battery_voltage,network_type,last_seen_at,is_simulated)
values
  ('20000000-0000-4000-8000-000000000001','TAG-SAMPLE-001','Prototype A','0.1.0','hybrid','active','10000000-0000-4000-8000-000000000001',86,4.02,'Cellular',now(),true),
  ('20000000-0000-4000-8000-000000000002','TAG-SAMPLE-002','Prototype A','0.1.0','hybrid','active','10000000-0000-4000-8000-000000000002',63,3.88,'LoRaWAN',now(),true),
  ('20000000-0000-4000-8000-000000000003','TAG-SAMPLE-003','Prototype A','0.1.0','hybrid','active','10000000-0000-4000-8000-000000000003',24,3.55,'Cellular',now(),true),
  ('20000000-0000-4000-8000-000000000004','TAG-SAMPLE-004','Prototype A','0.1.0','hybrid','active','10000000-0000-4000-8000-000000000004',78,3.91,'Cellular',now(),true),
  ('20000000-0000-4000-8000-000000000005','TAG-SAMPLE-005','Prototype A','0.1.0','hybrid','active','10000000-0000-4000-8000-000000000005',92,4.02,'LoRaWAN',now(),true)
on conflict (device_code) do nothing;

insert into public.villages (id,name,district,centroid_latitude,centroid_longitude,is_simulated)
values
  ('93370236-b18c-4d1d-8f5b-878e55112d46','Minneriya','Polonnaruwa',8.039,80.900,true),
  ('86a2233f-57d1-46af-aab3-fe1d62c6d4f4','Giritale','Polonnaruwa',8.005,80.945,true),
  ('4204f70b-0740-497d-84f3-d17de9ec03d0','Habarana','Anuradhapura',8.0362,80.751,true),
  ('30000000-0000-4000-8000-000000000004','Kaudulla','Polonnaruwa',8.145,80.975,true),
  ('30000000-0000-4000-8000-000000000005','Hingurakgoda','Polonnaruwa',8.036,80.950,true)
on conflict (id) do nothing;

-- Rebuild the 30-day simulated movement history at four-hour intervals.
delete from public.location_snapshots_3h where is_simulated = true;
delete from public.telemetry where is_simulated = true;

with subjects as (
  select * from (values
    ('10000000-0000-4000-8000-000000000001'::uuid,'20000000-0000-4000-8000-000000000001'::uuid,8.0390::double precision,80.9000::double precision,0.20::double precision),
    ('10000000-0000-4000-8000-000000000002'::uuid,'20000000-0000-4000-8000-000000000002'::uuid,8.0050::double precision,80.9450::double precision,1.15::double precision),
    ('10000000-0000-4000-8000-000000000003'::uuid,'20000000-0000-4000-8000-000000000003'::uuid,8.0362::double precision,80.7510::double precision,2.30::double precision),
    ('10000000-0000-4000-8000-000000000004'::uuid,'20000000-0000-4000-8000-000000000004'::uuid,8.1450::double precision,80.9750::double precision,3.45::double precision),
    ('10000000-0000-4000-8000-000000000005'::uuid,'20000000-0000-4000-8000-000000000005'::uuid,8.0360::double precision,80.9500::double precision,4.60::double precision)
  ) as s(elephant_id,device_id,base_lat,base_lon,phase)
),
ticks as (
  select generate_series(date_trunc('hour',now()-interval '30 days'),date_trunc('hour',now()),interval '4 hours') as recorded_at
),
points as (
  select s.*,t.recorded_at,
    row_number() over(partition by s.elephant_id order by t.recorded_at) as seq,
    extract(epoch from (t.recorded_at-date_trunc('hour',now()-interval '30 days')))/14400.0 as step_n
  from subjects s cross join ticks t
),
coords as (
  select *,
    base_lat+0.024*sin(step_n*0.105+phase)+0.006*sin(step_n*0.037+phase*1.8) as lat,
    base_lon+0.031*cos(step_n*0.105+phase)+0.008*cos(step_n*0.031+phase*1.3) as lon
  from points
)
insert into public.telemetry
  (elephant_id,device_id,recorded_at,received_at,latitude,longitude,geo_point,accuracy_m,speed_kmh,heading_deg,battery_pct,ear_motion_metric,tamper_state,network_type,sequence_number,is_simulated)
select elephant_id,device_id,recorded_at,recorded_at+interval '25 seconds',
       lat,lon,extensions.st_setsrid(extensions.st_makepoint(lon,lat),4326)::extensions.geography,
       7.5+(seq%5),
       case when seq%6 in (0,1,2) then round((0.8+(seq%7)*0.32)::numeric,2) else round((0.1+(seq%4)*0.08)::numeric,2) end,
       mod((seq*17)::integer,360),greatest(18,94-(seq/8)%76),
       round((0.2+((seq%9)::numeric/30))::numeric,3),
       case when seq%211=0 then 'suspected' else 'normal' end,
       case when seq%3=0 then 'LoRaWAN' else 'Cellular' end,
       seq,true
from coords;

update public.devices d
set last_seen_at=q.last_seen,battery_pct=q.battery
from (
  select device_id,max(recorded_at) last_seen,(array_agg(battery_pct order by recorded_at desc))[1] battery
  from public.telemetry where is_simulated=true group by device_id
) q
where d.id=q.device_id;

insert into public.geofences (id,name,zone_type,boundary,trigger_distance_m,dwell_minutes,is_active,is_simulated)
values
  ('40000000-0000-4000-8000-000000000001','Minneriya Community Safety Zone','village_alert',
   extensions.st_multi(extensions.st_buffer(extensions.st_setsrid(extensions.st_makepoint(80.900,8.039),4326)::extensions.geography,1400)::extensions.geometry)::extensions.geometry(MultiPolygon,4326),1000,5,true,true),
  ('40000000-0000-4000-8000-000000000002','Giritale Road Watch Zone','village_alert',
   extensions.st_multi(extensions.st_buffer(extensions.st_setsrid(extensions.st_makepoint(80.945,8.005),4326)::extensions.geography,1100)::extensions.geometry)::extensions.geometry(MultiPolygon,4326),800,5,true,true),
  ('40000000-0000-4000-8000-000000000003','Habarana Buffer Zone','protected_area',
   extensions.st_multi(extensions.st_buffer(extensions.st_setsrid(extensions.st_makepoint(80.751,8.0362),4326)::extensions.geography,1800)::extensions.geometry)::extensions.geometry(MultiPolygon,4326),1500,10,true,true)
on conflict (id) do nothing;

insert into public.alerts
  (id,elephant_id,device_id,alert_type,severity,title,description,status,latitude,longitude,is_simulated,created_at)
values
  ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000004','village_approach','high','[SIMULATION] Dala approaching Kaudulla','Simulated proximity event for validating village approach alerts.','open',8.138,80.969,true,now()-interval '1 hour'),
  ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000005','geofence_breach','medium','[SIMULATION] Tharu crossed a test boundary','Simulated geofence event for validating the map and alert screens.','open',8.022,80.960,true,now()-interval '4 hours')
on conflict (id) do nothing;

insert into public.safety_messages
  (id,target_village_id,title,message,severity,radius_km,is_published,published_at,expires_at,is_simulated)
values
  ('60000000-0000-4000-8000-000000000001','93370236-b18c-4d1d-8f5b-878e55112d46','[SIMULATION] Minneriya movement update','Simulated community safety notification for testing resident message and acknowledgement screens.','caution',15,true,now(),now()+interval '30 days',true),
  ('60000000-0000-4000-8000-000000000002','86a2233f-57d1-46af-aab3-fe1d62c6d4f4','[SIMULATION] Giritale safety notice','Simulated community notice; this is not an active wildlife warning.','information',15,true,now(),now()+interval '30 days',true),
  ('60000000-0000-4000-8000-000000000003','4204f70b-0740-497d-84f3-d17de9ec03d0','[SIMULATION] Habarana route awareness','Sample notice for validating village-targeted communication.','information',15,true,now(),now()+interval '30 days',true)
on conflict (id) do nothing;

insert into public.resident_reports
  (id,user_id,village_id,report_type,description,latitude,longitude,accuracy_m,status,created_at,is_simulated)
values
  ('70000000-0000-4000-8000-000000000001',null,'93370236-b18c-4d1d-8f5b-878e55112d46','elephant_sighting','[SIMULATION] Resident sighting report near Minneriya.',8.040,80.903,12,'new',now()-interval '2 hours',true),
  ('70000000-0000-4000-8000-000000000002',null,'86a2233f-57d1-46af-aab3-fe1d62c6d4f4','road_safety','[SIMULATION] Road safety observation for report review testing.',8.009,80.947,15,'new',now()-interval '1 day',true),
  ('70000000-0000-4000-8000-000000000003',null,'4204f70b-0740-497d-84f3-d17de9ec03d0','damaged_fence','[SIMULATION] Damaged fence report used to validate triage workflow.',8.032,80.756,10,'new',now()-interval '3 days',true)
on conflict (id) do nothing;
