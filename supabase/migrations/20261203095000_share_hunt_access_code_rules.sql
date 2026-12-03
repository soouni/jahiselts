-- Mõlemad avalikud toimingud kontrollivad oma rolli enne ühise salvestaja kutsumist.
create function hunt_private.save_hunt_access_code(target_hunt_id uuid, chosen_code text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  weak_codes constant text[] := array[
    '0000','1111','2222','3333','4444','5555','6666','7777','8888','9999',
    '1234','4321','0123','2580','0001','1212','1230'
  ];
  candidate text;
  valid_until timestamptz;
  attempt integer;
begin
  if chosen_code = any(weak_codes) then
    raise exception 'Seda koodi on lihtne ära arvata. Vali teine.' using errcode = '22023';
  end if;

  perform 1 from public.hunts where id = target_hunt_id and status <> 'finished' for update;
  if not found then
    raise exception 'Sellele jahile ei saa koodi määrata.' using errcode = '22023';
  end if;

  if chosen_code is not null then
    select c.expires_at into valid_until from public.hunt_access_codes c
    where c.hunt_id = target_hunt_id and c.code = chosen_code
      and c.revoked_at is null and c.expires_at > now();
    if found then
      return jsonb_build_object('code', chosen_code, 'expires_at', valid_until);
    end if;
  end if;

  -- Kui salvestamine nurjub, võtab erind ka selle uuenduse tagasi.
  update public.hunt_access_codes c set revoked_at = now()
  where c.revoked_at is null and (
    c.hunt_id = target_hunt_id or (
      (chosen_code is null or c.code = chosen_code)
      and (c.expires_at <= now() or exists (
        select 1 from public.hunts h where h.id = c.hunt_id and h.status = 'finished'
      ))
    )
  );

  valid_until := now() + interval '48 hours';
  for attempt in 1..(case when chosen_code is null then 40 else 1 end) loop
    candidate := coalesce(chosen_code,
      lpad(((('x' || left(gen_random_uuid()::text, 7))::bit(28)::integer) % 10000)::text, 4, '0'));
    continue when candidate = any(weak_codes);

    insert into public.hunt_access_codes(hunt_id, code, created_by, expires_at)
    values (target_hunt_id, candidate, auth.uid(), valid_until)
    on conflict (code) where revoked_at is null do nothing;
    if found then
      return jsonb_build_object('code', candidate, 'expires_at', valid_until);
    end if;
  end loop;

  if chosen_code is not null then
    raise exception 'See kood on juba kasutusel. Vali teine.' using errcode = '23505';
  end if;
  raise exception 'Vaba jahikoodi ei leitud. Proovi uuesti.';
end;
$$;
revoke all on function hunt_private.save_hunt_access_code(uuid, text) from public, anon, authenticated, service_role;

create or replace function public.create_hunt_access_code(target_hunt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_manage_hunt(target_hunt_id) then
    raise exception 'Jahikoodi saab luua ainult jahijuht või administraator' using errcode = '42501';
  end if;
  return hunt_private.save_hunt_access_code(target_hunt_id, null);
end;
$$;

create or replace function public.set_hunt_access_code(target_hunt_id uuid, chosen_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.my_role(), '') not in ('owner', 'admin') then
    raise exception 'Koodi saab ise valida ainult administraator või omanik.' using errcode = '42501';
  end if;
  if chosen_code is null or chosen_code !~ '^[0-9]{4}$' then
    raise exception 'Kood peab koosnema täpselt neljast numbrist.' using errcode = '22023';
  end if;
  return hunt_private.save_hunt_access_code(target_hunt_id, chosen_code);
end;
$$;

revoke all on function public.create_hunt_access_code(uuid) from public, anon;
grant execute on function public.create_hunt_access_code(uuid) to authenticated;
revoke all on function public.set_hunt_access_code(uuid, text) from public, anon;
grant execute on function public.set_hunt_access_code(uuid, text) to authenticated;
