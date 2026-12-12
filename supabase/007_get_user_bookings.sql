create or replace function public.get_user_bookings(p_family_id text)
returns table (
  id uuid,
  caretaker_id text,
  provider_name text,
  service_name text,
  service_address text,
  start_time timestamptz,
  end_time timestamptz,
  hours numeric,
  hourly_rate numeric,
  total_amount numeric,
  status text,
  created_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select
    b.id,
    b.caretaker_id,
    p.full_name,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name),
    b.service_address,
    b.start_time,
    b.end_time,
    b.hours,
    b.hourly_rate,
    b.total_amount,
    b.status,
    b.created_at
  from public.bookings b
  join public.profiles p on p.id = b.caretaker_id
  left join public.services s on s.id = b.service_id
  where b.family_id = p_family_id
  order by b.start_time desc;
$$;

grant execute on function public.get_user_bookings(text) to authenticated;
notify pgrst, 'reload schema';
