-- Neljakohaline kood nii juhusliku kui ka administraatori valitud koodi puhul.
-- Katsepiire ja külalisvaate võrguvälise aegumise kaitset ei muudeta.

create or replace function public.create_hunt_access_code(target_hunt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate text;
  valid_until timestamptz := now() + interval '48 hours';
  attempt integer;
begin
  if auth.uid() is null or not public.can_manage_hunt(target_hunt_id) then
    raise exception 'Jahikoodi saab luua ainult jahijuht või administraator'
      using errcode = '42501';
  end if;

  perform 1 from public.hunts where id = target_hunt_id and status <> 'finished' for update;
  if not found then raise exception 'Sellele jahile ei saa koodi luua.' using errcode = '22023'; end if;

  update public.hunt_access_codes c
  set revoked_at = now()
  where c.revoked_at is null
    and (
      c.hunt_id = target_hunt_id
      or c.expires_at <= now()
      or exists (select 1 from public.hunts h where h.id = c.hunt_id and h.status = 'finished')
    );

  for attempt in 1..40 loop
    candidate := lpad(((('x' || left(replace(gen_random_uuid()::text, '-', ''), 7))::bit(28)::integer) % 10000)::text, 4, '0');
    -- Kergesti äraarvatavad koodid jäetakse vahele.
    continue when candidate in ('0000','1111','2222','3333','4444','5555','6666','7777','8888','9999','1234','4321','0123','2580');
    begin
      insert into public.hunt_access_codes(hunt_id, code, created_by, expires_at)
      values (target_hunt_id, candidate, auth.uid(), valid_until);
      return jsonb_build_object('code', candidate, 'expires_at', valid_until);
    exception when unique_violation then
      -- Kood on teisel jahil kasutusel: proovi järgmist.
      null;
    end;
  end loop;
  raise exception 'Vaba jahikoodi ei leitud. Proovi uuesti.';
end;
$$;

-- Administraator või omanik saab valida ise. Jahijuht saab endiselt luua juhusliku koodi.
create or replace function public.set_hunt_access_code(target_hunt_id uuid, chosen_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  valid_until timestamptz := now() + interval '48 hours';
  saved public.hunt_access_codes;
begin
  if auth.uid() is null or coalesce(public.my_role(), '') not in ('owner', 'admin') then
    raise exception 'Koodi saab ise valida ainult administraator või omanik.' using errcode = '42501';
  end if;
  if chosen_code is null or chosen_code !~ '^[0-9]{4}$' then
    raise exception 'Kood peab koosnema täpselt neljast numbrist.' using errcode = '22023';
  end if;
  if chosen_code in ('0000','1111','2222','3333','4444','5555','6666','7777','8888','9999','1234','4321','0123','2580','0001','1212','1230') then
    raise exception 'Seda koodi on lihtne ära arvata. Vali teine.' using errcode = '22023';
  end if;
  perform 1 from public.hunts where id = target_hunt_id and status <> 'finished' for update;
  if not found then raise exception 'Sellele jahile ei saa koodi määrata.' using errcode = '22023'; end if;

  select c.* into saved from public.hunt_access_codes c where c.hunt_id=target_hunt_id
    and c.code=chosen_code and c.revoked_at is null and c.expires_at>now();
  if found then
    return jsonb_build_object('code', saved.code, 'expires_at', saved.expires_at);
  end if;

  -- Tõrke korral tühistatakse terve alatehing, sh vana koodi asendamine.
  begin
    update public.hunt_access_codes c set revoked_at=now() where c.revoked_at is null
      and (c.hunt_id=target_hunt_id or (c.code=chosen_code and (
        c.expires_at<=now() or exists(select 1 from public.hunts h where h.id=c.hunt_id and h.status='finished')
      )));
    insert into public.hunt_access_codes(hunt_id, code, created_by, expires_at)
      values (target_hunt_id, chosen_code, auth.uid(), valid_until);
  exception when unique_violation then
    raise exception 'See kood on juba kasutusel. Vali teine.' using errcode = '23505';
  end;

  return jsonb_build_object('code', chosen_code, 'expires_at', valid_until);
end;
$$;

revoke all on function public.create_hunt_access_code(uuid) from public, anon;
grant execute on function public.create_hunt_access_code(uuid) to authenticated;
revoke all on function public.set_hunt_access_code(uuid,text) from public, anon, authenticated;
grant execute on function public.set_hunt_access_code(uuid,text) to authenticated;
