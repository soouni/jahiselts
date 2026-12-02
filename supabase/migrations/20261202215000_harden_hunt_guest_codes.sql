-- Pikemad uued koodid. Olemasolevad neljakohalised koodid säilivad kuni aegumiseni.
alter table public.hunt_access_codes
  drop constraint if exists hunt_access_codes_code_check,
  add constraint hunt_access_codes_code_check check (code ~ '^([0-9]{4}|[0-9]{10})$');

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

  perform 1 from public.hunts where id = target_hunt_id for update;

  update public.hunt_access_codes c
  set revoked_at = now()
  where c.revoked_at is null
    and (
      c.hunt_id = target_hunt_id
      or c.expires_at <= now()
      or exists (select 1 from public.hunts h where h.id = c.hunt_id and h.status = 'finished')
    );

  for attempt in 1..40 loop
    -- UUID esimesed 48 bitti on juhuslikud; need ei sisalda versiooni ega varianti.
    candidate := lpad(((('x' || left(replace(gen_random_uuid()::text, '-', ''), 12))::bit(48)::bigint) % 10000000000)::text, 10, '0');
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

create or replace function public.redeem_hunt_access_code(submitted_code text, ip_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ip_bucket text;
  ip_attempts integer;
  global_attempts integer;
  found_code public.hunt_access_codes;
begin
  if submitted_code is null or submitted_code !~ '^([0-9]{4}|[0-9]{10})$'
    or ip_hash is null or ip_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  ip_bucket := case when length(submitted_code) = 4 then 'ip:' else 'ip10:' end || ip_hash;
  delete from public.hunt_code_limits where expires_at < now() - interval '1 day';

  -- Lukud võetakse alati samas järjekorras (aadress, siis üldine), et ei tekiks ummikut.
  insert into public.hunt_code_limits as limits(bucket, attempts, expires_at)
    values (ip_bucket, 1, now() + interval '15 minutes')
  on conflict (bucket) do update set
    attempts = case when limits.expires_at <= now() then 1 else limits.attempts + 1 end,
    expires_at = case when limits.expires_at <= now() then now() + interval '15 minutes' else limits.expires_at end
  returning limits.attempts into ip_attempts;
  if ip_attempts > 5 then
    return jsonb_build_object('status', 'throttled');
  end if;

  -- Neljakohalised koodid aeguvad loomulikult. Nende vana üldpiir ei mõjuta uusi koode.
  if length(submitted_code) = 4 then
    insert into public.hunt_code_limits as limits(bucket, attempts, expires_at)
      values ('global', 1, now() + interval '1 hour')
    on conflict (bucket) do update set
      attempts = case when limits.expires_at <= now() then 1 else limits.attempts + 1 end,
      expires_at = case when limits.expires_at <= now() then now() + interval '1 hour' else limits.expires_at end
    returning limits.attempts into global_attempts;
    if global_attempts > 60 then
      -- Sulgemine ei ole selle aadressi süü, seega katset sellele ei arvata.
      update public.hunt_code_limits set attempts = greatest(attempts - 1, 0)
        where bucket = ip_bucket and expires_at > now();
      return jsonb_build_object('status', 'locked');
    end if;
  end if;

  select c.* into found_code
  from public.hunt_access_codes c
  join public.hunts h on h.id = c.hunt_id
  where c.code = submitted_code
    and c.revoked_at is null
    and c.expires_at > now()
    and h.status <> 'finished';

  if found_code.id is not null then
    update public.hunt_code_limits set attempts = greatest(attempts - 1, 0)
      where (bucket = ip_bucket or (length(submitted_code) = 4 and bucket = 'global'))
        and expires_at > now();
    return jsonb_build_object('status', 'ok', 'code_id', found_code.id, 'expires_at', found_code.expires_at);
  end if;
  return jsonb_build_object('status', 'invalid');
end;
$$;

revoke all on function public.redeem_hunt_access_code(text, text) from public, anon, authenticated;
grant execute on function public.redeem_hunt_access_code(text, text) to service_role;
