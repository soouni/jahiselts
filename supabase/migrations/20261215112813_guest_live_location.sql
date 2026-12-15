-- Opt-in, hunt-scoped latest positions only. No guest gets database credentials.
create schema if not exists hunt_gps_private;
revoke all on schema hunt_gps_private from public, anon, authenticated;
grant usage on schema hunt_gps_private to service_role, authenticated;

create table hunt_gps_private.guest_fix(
 code_id uuid not null references public.hunt_access_codes(id) on delete cascade,
 device_id uuid not null,
 lon numeric not null check(lon between -180 and 180),
 lat numeric not null check(lat between -90 and 90),
 measured_at timestamptz not null,
 saved_at timestamptz not null default now(),
 primary key(code_id,device_id)
);
alter table hunt_gps_private.guest_fix enable row level security;
revoke all on hunt_gps_private.guest_fix from public,anon,authenticated;
grant select,insert,update,delete on hunt_gps_private.guest_fix to service_role;
create index guest_fix_expiry on hunt_gps_private.guest_fix(measured_at);

create table hunt_gps_private.member_consent(
 participant_id uuid primary key references public.hunt_locations(participant_id) on delete cascade,
 recorded_at timestamptz not null
);
alter table hunt_gps_private.member_consent enable row level security;
revoke all on hunt_gps_private.member_consent from public,anon,authenticated;
grant select on hunt_gps_private.member_consent to service_role;

create function public.write_hunt_guest_gps(target_code uuid,target_device uuid,x numeric,y numeric,measured timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if x is null or y is null or measured is null or not (x between -180 and 180 and y between -90 and 90)
    or measured < now()-interval '25 seconds' or measured > now()+interval '5 seconds' then return false; end if;
 perform 1 from public.hunt_access_codes c join public.hunts h on h.id=c.hunt_id
    where c.id=target_code and c.revoked_at is null and c.expires_at>now() and h.status='active' for share of h,c;
 if not found then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_code::text,0));
 if not exists(select 1 from hunt_gps_private.guest_fix where code_id=target_code and device_id=target_device)
   and (select count(*) from hunt_gps_private.guest_fix where code_id=target_code and measured_at>=now()-interval '30 seconds')>=60
   then return false; end if;
 insert into hunt_gps_private.guest_fix(code_id,device_id,lon,lat,measured_at)
 values(target_code,target_device,x,y,measured)
 on conflict(code_id,device_id) do update set lon=excluded.lon,lat=excluded.lat,measured_at=excluded.measured_at,saved_at=now()
 where guest_fix.saved_at<now()-interval '3 seconds' and guest_fix.measured_at<=excluded.measured_at;
 delete from hunt_gps_private.guest_fix where measured_at<now()-interval '60 seconds';
 return true;
end;
$$;
create function public.stop_hunt_guest_gps(target_code uuid,target_device uuid)
returns void language sql security invoker set search_path='' as $$
 delete from hunt_gps_private.guest_fix where code_id=target_code and device_id=target_device;
$$;

create function public.read_hunt_guest_gps(target_code uuid,target_device uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when h.status<>'active' then jsonb_build_object('active',false,'live',jsonb_build_array())
 else jsonb_build_object('active',true,'live',coalesce((
  select jsonb_agg(row) from (
   select jsonb_build_object('id','guest-'||g.device_id,'name','Külaline '||left(g.device_id::text,5),
      'coordinates',jsonb_build_array(g.lon,g.lat),'at',g.measured_at) as row
   from hunt_gps_private.guest_fix g where g.code_id=c.id and g.device_id<>target_device and g.measured_at>=now()-interval '30 seconds'
   union all
   select jsonb_build_object('id','member-'||m.participant_id,'name',split_part(trim(p.display_name),' ',1),
      'coordinates',m.location->'coordinates','at',m.recorded_at)
   from public.hunt_locations m join hunt_gps_private.member_consent opt on opt.participant_id=m.participant_id and opt.recorded_at=m.recorded_at
   join public.hunt_participants p on p.id=m.participant_id
   where m.hunt_id=h.id and m.recorded_at>=now()-interval '30 seconds'
  ) visible
 ),'[]'::jsonb)) end
 from public.hunt_access_codes c join public.hunts h on h.id=c.hunt_id
 where c.id=target_code and c.revoked_at is null and c.expires_at>now() and h.status<>'finished';
$$;

-- An authentic member may mark only their own exact fix shareable to code holders.
create function hunt_gps_private.allow_member_fix(target_hunt uuid,measured timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into hunt_gps_private.member_consent(participant_id,recorded_at)
 select l.participant_id,l.recorded_at from public.hunt_locations l join public.hunts h on h.id=l.hunt_id
 where l.user_id=(select auth.uid()) and l.hunt_id=target_hunt and l.recorded_at=measured
   and l.recorded_at>=now()-interval '30 seconds' and h.status='active'
 on conflict(participant_id) do update set recorded_at=excluded.recorded_at;
 return found;
end;
$$;
create function public.share_my_hunt_location_with_guests(target_hunt_id uuid,current_location jsonb,current_accuracy_m numeric,current_heading_deg numeric,measured_at timestamptz)
returns public.hunt_locations language plpgsql security invoker set search_path='' as $$
declare sent public.hunt_locations;
begin
 sent:=public.share_my_hunt_location(target_hunt_id,current_location,current_accuracy_m,current_heading_deg,measured_at);
 if not hunt_gps_private.allow_member_fix(target_hunt_id,sent.recorded_at) then raise exception 'Location is not shareable'; end if;
 return sent;
end;
$$;

create function hunt_gps_private.read_guest_fixes(target_hunt uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id','guest-'||g.device_id,'name','Külaline '||left(g.device_id::text,5),
   'coordinates',jsonb_build_array(g.lon,g.lat),'at',g.measured_at)),'[]'::jsonb)
 from hunt_gps_private.guest_fix g join public.hunt_access_codes c on c.id=g.code_id
 join public.hunts h on h.id=c.hunt_id
 where h.id=target_hunt and h.status='active' and c.revoked_at is null and c.expires_at>now()
   and g.measured_at>=now()-interval '30 seconds'
   and (select auth.uid()) is not null
   and (public.can_manage_hunt(h.id) or exists(select 1 from public.hunt_participants p
      where p.hunt_id=h.id and p.user_id=(select auth.uid())));
$$;
create function public.list_hunt_guest_positions(target_hunt uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select hunt_gps_private.read_guest_fixes(target_hunt);
$$;

-- Revoked sessions and hunts that leave active state immediately lose their guest fixes.
create function hunt_gps_private.clear_inactive_fixes()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='hunts' then
   if new.status<>'active' then
     delete from hunt_gps_private.guest_fix g using public.hunt_access_codes c where g.code_id=c.id and c.hunt_id=new.id;
     delete from hunt_gps_private.member_consent opt using public.hunt_locations l where l.participant_id=opt.participant_id and l.hunt_id=new.id;
   end if;
 elsif tg_table_name='hunt_access_codes' then
   if new.revoked_at is not null then delete from hunt_gps_private.guest_fix where code_id=new.id; end if;
 end if;
 return new;
end;
$$;
create trigger clear_guest_fixes_on_hunt_status after update of status on public.hunts for each row execute function hunt_gps_private.clear_inactive_fixes();
create trigger clear_guest_fixes_on_code_revocation after update of revoked_at on public.hunt_access_codes for each row execute function hunt_gps_private.clear_inactive_fixes();

revoke all on function hunt_gps_private.clear_inactive_fixes() from public,anon,authenticated;
revoke all on function public.write_hunt_guest_gps(uuid,uuid,numeric,numeric,timestamptz), public.stop_hunt_guest_gps(uuid,uuid),public.read_hunt_guest_gps(uuid,uuid) from public,anon,authenticated;
grant execute on function public.write_hunt_guest_gps(uuid,uuid,numeric,numeric,timestamptz),public.stop_hunt_guest_gps(uuid,uuid),public.read_hunt_guest_gps(uuid,uuid) to service_role;
revoke all on function hunt_gps_private.allow_member_fix(uuid,timestamptz),hunt_gps_private.read_guest_fixes(uuid),public.list_hunt_guest_positions(uuid),public.share_my_hunt_location_with_guests(uuid,jsonb,numeric,numeric,timestamptz) from public,anon;
grant execute on function hunt_gps_private.allow_member_fix(uuid,timestamptz),hunt_gps_private.read_guest_fixes(uuid),public.list_hunt_guest_positions(uuid),public.share_my_hunt_location_with_guests(uuid,jsonb,numeric,numeric,timestamptz) to authenticated;

-- Remove the last position even if all phones leave without pressing Stop.
-- The live read window is shorter than this physical cleanup interval.
select cron.schedule('delete-expired-hunt-guest-gps','* * * * *',
  'delete from hunt_gps_private.guest_fix where measured_at < now() - interval ''60 seconds'';');
