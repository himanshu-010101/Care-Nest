-- Run after 010_booking_instructions.sql.
alter table public.bookings
  add column if not exists service_timezone text not null default 'Asia/Kolkata';

-- A caretaker cannot move the visit, forge a check-in, or start it with a
-- direct table update. The security-definer functions below own those writes.
create or replace function public.protect_booking_arrival()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.checked_in_at is distinct from old.checked_in_at
       or new.checked_out_at is distinct from old.checked_out_at
       or (new.status = 'ongoing' and old.status is distinct from 'ongoing') then
      raise exception 'Use the booking arrival and start actions';
    end if;
    if auth.jwt() ->> 'sub' = old.caretaker_id and (
      new.family_id is distinct from old.family_id or
      new.caretaker_id is distinct from old.caretaker_id or
      new.address_id is distinct from old.address_id or
      new.carefamily_id is distinct from old.carefamily_id or
      new.service_address is distinct from old.service_address or
      new.start_time is distinct from old.start_time or
      new.end_time is distinct from old.end_time or
      new.service_latitude is distinct from old.service_latitude or
      new.service_longitude is distinct from old.service_longitude or
      new.service_timezone is distinct from old.service_timezone
    ) then
      raise exception 'Only the user can change visit details';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_booking_arrival on public.bookings;
create trigger trg_protect_booking_arrival before update on public.bookings
for each row execute function public.protect_booking_arrival();

create or replace function public.check_in_for_booking(
  p_booking_id uuid, p_latitude double precision,
  p_longitude double precision, p_accuracy double precision
)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_distance double precision;
  v_now timestamptz := now();
begin
  select * into v_booking from public.bookings
  where id = p_booking_id and caretaker_id = auth.jwt() ->> 'sub'
  for update;
  if not found or v_booking.status <> 'accepted' then
    raise exception 'This booking is not accepted for your account';
  end if;
  if v_booking.service_latitude is null or v_booking.service_longitude is null then
    raise exception 'This booking has no service coordinates';
  end if;
  if (v_now at time zone v_booking.service_timezone)::date <>
     (v_booking.start_time at time zone v_booking.service_timezone)::date
     or v_now < v_booking.start_time - interval '30 minutes'
     or v_now > v_booking.start_time + interval '30 minutes'
     or v_now >= v_booking.end_time then
    raise exception 'Check-in opens on the visit day, 30 minutes before to 30 minutes after the start time';
  end if;
  if p_latitude is null or p_longitude is null or p_accuracy is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
     or p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'A precise current location is required';
  end if;
  v_distance := 2 * 6371000 * asin(sqrt(
    power(sin(radians(p_latitude - v_booking.service_latitude) / 2), 2) +
    cos(radians(v_booking.service_latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_booking.service_longitude) / 2), 2)
  ));
  if v_distance > 100 then
    raise exception 'You must be within 100 m of the service address (currently % m away)', round(v_distance);
  end if;
  if v_booking.checked_in_at is null then
    update public.bookings set checked_in_at = v_now where id = p_booking_id;
    return v_now;
  end if;
  return v_booking.checked_in_at;
end;
$$;

create or replace function public.get_booking_arrival(p_booking_id uuid)
returns table (checked_in_at timestamptz, phone text)
language sql stable security definer set search_path = public as $$
  select
    case when b.checked_in_at is not null and b.status in ('accepted', 'ongoing')
      and (now() at time zone b.service_timezone)::date =
          (b.start_time at time zone b.service_timezone)::date
      then b.checked_in_at else null end,
    case when b.checked_in_at is not null and b.status in ('accepted', 'ongoing')
      and (now() at time zone b.service_timezone)::date =
          (b.start_time at time zone b.service_timezone)::date
      then p.phone else null end
  from public.bookings b
  join public.profiles p on p.id = b.family_id
  where b.id = p_booking_id
    and b.caretaker_id = auth.jwt() ->> 'sub'
    and b.status in ('accepted', 'ongoing');
$$;

create or replace function public.start_booking_service(p_booking_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
begin
  select * into v_booking from public.bookings
  where id = p_booking_id and caretaker_id = auth.jwt() ->> 'sub'
  for update;
  if not found or v_booking.status <> 'accepted' then
    raise exception 'Only an accepted booking can be started';
  end if;
  if v_booking.checked_in_at is null
     or (now() at time zone v_booking.service_timezone)::date <>
        (v_booking.start_time at time zone v_booking.service_timezone)::date
     or now() >= v_booking.end_time then
    raise exception 'Check in at the service address before starting';
  end if;
  update public.bookings set status = 'ongoing' where id = p_booking_id;
  return v_booking.checked_in_at;
end;
$$;

revoke all on function public.check_in_for_booking(uuid, double precision, double precision, double precision) from public;
revoke all on function public.get_booking_arrival(uuid) from public;
revoke all on function public.start_booking_service(uuid) from public;
grant execute on function public.check_in_for_booking(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.get_booking_arrival(uuid) to authenticated;
grant execute on function public.start_booking_service(uuid) to authenticated;
notify pgrst, 'reload schema';
