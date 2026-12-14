alter table if exists public.bookings
  add column if not exists special_instructions text;

drop function if exists public.get_care_requests_for_caretaker(text);
create or replace function public.get_care_requests_for_caretaker(p_caretaker_id text)
returns table (
  id uuid, family_id text, family_name text, family_city text, elder_name text,
  service_address text, service_latitude double precision,
  service_longitude double precision, start_time timestamptz,
  end_time timestamptz, total_amount numeric, status text,
  service_name text, special_instructions text
)
language sql stable security definer set search_path = public
as $$
  select b.id, b.family_id, p.full_name, p.city, e.full_name,
    b.service_address, b.service_latitude, b.service_longitude,
    b.start_time, b.end_time, b.total_amount, b.status,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name), b.special_instructions
  from public.bookings b
  join public.profiles p on p.id = b.family_id
  left join public.elders e on e.id = b.elder_id
  left join public.services s on s.id = b.service_id
  where b.caretaker_id = p_caretaker_id;
$$;

drop function if exists public.get_user_bookings(text);
create or replace function public.get_user_bookings(p_family_id text)
returns table (
  id uuid, caretaker_id text, provider_name text, service_name text,
  service_address text, special_instructions text, start_time timestamptz,
  end_time timestamptz, hours numeric, hourly_rate numeric,
  total_amount numeric, status text, created_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select b.id, b.caretaker_id, p.full_name,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name), b.service_address,
    b.special_instructions, b.start_time, b.end_time, b.hours,
    b.hourly_rate, b.total_amount, b.status, b.created_at
  from public.bookings b
  join public.profiles p on p.id = b.caretaker_id
  left join public.services s on s.id = b.service_id
  where b.family_id = p_family_id
  order by b.start_time desc;
$$;

grant execute on function public.get_care_requests_for_caretaker(text) to authenticated;
grant execute on function public.get_user_bookings(text) to authenticated;
notify pgrst, 'reload schema';
