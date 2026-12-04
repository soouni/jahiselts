alter table public.memberships add column contact_email text;

create function public.owner_edit_member(
  current_email text, expected_user_id uuid, new_name text, new_email text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.memberships;
  member_name text := btrim(new_name);
  email_address text := lower(btrim(new_email));
begin
  if auth.uid() is null or public.my_role() is distinct from 'owner' then
    raise exception 'Liikme andmeid saab muuta ainult omanik.' using errcode = '42501';
  end if;
  if member_name is null or length(member_name) not between 1 and 150 then
    raise exception 'Sisesta liikme nimi (1–150 tähemärki).' using errcode = '22023';
  end if;
  if email_address is null or length(email_address) > 254
    or email_address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Sisesta korrektne e-posti aadress.' using errcode = '22023';
  end if;

  select m.* into target from public.memberships m where m.email = current_email for update;
  if not found or target.user_id is distinct from expected_user_id then
    raise exception 'Liikme andmed on muutunud. Ava haldus uuesti.' using errcode = '22023';
  end if;
  if target.role = 'owner' then
    raise exception 'Omanikukontot ei saa siin muuta.' using errcode = '42501';
  end if;

  -- Seotud konto e-post jääb autentimise ja taastamise jaoks muutmata.
  update public.memberships
    set display_name = member_name,
        email = case when target.user_id is null then email_address else target.email end,
        contact_email = case when target.user_id is not null then nullif(email_address, target.email) end
    where email = target.email;

  insert into public.audit_events(kind, entry_id, action, actor, actor_name, before_data, after_data)
  values ('membership', target.user_id, 'Liikme andmed muudetud', auth.uid(),
    (select m.display_name from public.memberships m where m.user_id = auth.uid()),
    jsonb_build_object('display_name', target.display_name),
    jsonb_build_object('display_name', member_name, 'email_changed',
      email_address is distinct from coalesce(target.contact_email, target.email)));
exception when unique_violation then
  raise exception 'Selle aadressiga liige on juba olemas.' using errcode = '23505';
end;
$$;
revoke all on function public.owner_edit_member(text, uuid, text, text) from public, anon;
grant execute on function public.owner_edit_member(text, uuid, text, text) to authenticated;
