-- Classification only: do not infer club membership or change existing access.
alter table public.memberships add column hunt_category text
  check (hunt_category in ('member', 'guest'));
alter table public.hunt_roster add column hunt_category text
  check (hunt_category in ('member', 'guest'));

-- Ordinary members retain their existing ability to edit the roster, but cannot
-- set this new shared classification, including through the table API.
create function public.check_hunt_roster_category()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (case when tg_op = 'INSERT' then new.hunt_category is not null
      else new.hunt_category is distinct from old.hunt_category end)
    and auth.uid() is not null and coalesce(public.my_role(), '') not in ('owner', 'admin') then
    raise exception 'Kuuluvust saab muuta ainult omanik või admin.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.check_hunt_roster_category() from public, anon, authenticated;
create trigger hunt_roster_category_manager_only
  before insert or update of hunt_category on public.hunt_roster
  for each row execute function public.check_hunt_roster_category();

create function public.set_hunt_person_category(
  target_roster_id uuid, target_email text, expected_user_id uuid, new_category text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.my_role(), '') not in ('owner', 'admin') then
    raise exception 'Kuuluvust saab muuta ainult omanik või admin.' using errcode = '42501';
  end if;
  if new_category is null or new_category not in ('member', 'guest')
    or (target_roster_id is null) = (target_email is null) then
    raise exception 'Vali täpselt üks inimene ja sobiv kuuluvus.' using errcode = '22023';
  end if;

  if target_roster_id is not null then
    update public.hunt_roster set hunt_category = new_category where id = target_roster_id;
  else
    update public.memberships set hunt_category = new_category
    where email = target_email and user_id is not distinct from expected_user_id;
  end if;
  if not found then
    raise exception 'Kirje on muutunud. Ava nimekiri uuesti.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_hunt_person_category(uuid, text, uuid, text) from public, anon;
grant execute on function public.set_hunt_person_category(uuid, text, uuid, text) to authenticated;

-- Same authorised active accounts as hunt_member_choices(); no email or access data.
create function public.hunt_member_choices_with_category()
returns table(user_id uuid, display_name text, hunt_category text)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.display_name, m.hunt_category
  from public.hunt_member_choices() c
  join public.memberships m on m.user_id = c.user_id
  order by c.display_name
$$;
revoke all on function public.hunt_member_choices_with_category() from public, anon;
grant execute on function public.hunt_member_choices_with_category() to authenticated;
