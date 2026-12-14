-- Private care circles for relatives and friends. Run after 011_booking_arrival.sql.

alter table public.carefamily_members
  drop constraint if exists carefamily_members_role_check;
alter table public.carefamily_members
  add constraint carefamily_members_role_check
  check (role in ('owner', 'family', 'friend', 'elder', 'caretaker'));

create or replace function public.set_care_circle_code()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.invite_code is null or trim(new.invite_code) = '' thenalso
      coalesce(c.longitude, p.longitude)
    into v_elder, v_latitude, v_longitude
    from public.carefamily c
    join public.profiles p on p.id = c.created_by
    where c.id = new.carefamily_id and c.is_active;
    if not found or new.elder_id is distinct from v_elder or not exists (
      select 1 from public.carefamily_members m
      where m.carefamily_id = new.carefamily_id
        and m.user_id = new.family_id
        and m.role in ('owner', 'family', 'friend')
    ) then
      raise exception 'Choose a care circle you belong to for this elder';
    end if;
    if v_latitude is null or v_longitude is null
      or new.service_latitude is null or new.service_longitude is null
      or abs(new.service_latitude - v_latitude) > 0.000001
      or abs(new.service_longitude - v_longitude) > 0.000001 then
      raise exception 'Use the care circle home location for this booking';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_booking_care_circle on public.bookings;
create trigger trg_validate_booking_care_circle before insert or update on public.bookings
for each row execute function public.validate_booking_care_circle();

-- A circle member can read shared visits; only the booker can change them.
drop function if exists public.get_user_bookings(text);
create function public.get_user_bookings(p_family_id text)
returns table (
  id uuid, caretaker_id text, provider_name text, service_name text,
  service_address text, special_instructions text, start_time timestamptz,
  end_time timestamptz, hours numeric, hourly_rate numeric,
  total_amount numeric, status text, created_at timestamptz,
  family_id text, booked_by text, circle_name text, elder_name text
)
language sql stable security definer set search_path = public as $$
  select b.id, b.caretaker_id, provider.full_name,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name),
    b.service_address, b.special_instructions, b.start_time, b.end_time,
    b.hours, b.hourly_rate, b.total_amount, b.status, b.created_at,
    b.family_id, booker.full_name, c.name, e.full_name
  from public.bookings b
  join public.profiles provider on provider.id = b.caretaker_id
  join public.profiles booker on booker.id = b.family_id
  left join public.services s on s.id = b.service_id
  left join public.carefamily c on c.id = b.carefamily_id
  left join public.elders e on e.id = b.elder_id
  where p_family_id = auth.jwt() ->> 'sub' and (
    b.family_id = p_family_id or exists (
      select 1 from public.carefamily_members m
      where m.carefamily_id = b.carefamily_id
        and m.user_id = p_family_id
        and m.role in ('owner', 'family', 'friend', 'elder')
    )
  )
  order by b.start_time desc;
$$;

revoke all on function public.join_private_care_circle(text, text) from public;
revoke all on function public.get_my_care_circles() from public;
grant execute on function public.join_private_care_circle(text, text) to authenticated;
grant execute on function public.get_my_care_circles() to authenticated;
grant execute on function public.get_user_bookings(text) to authenticated;
notify pgrst, 'reload schema';
