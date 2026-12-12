create or replace function public.get_caretaker_profile(p_caretaker_id text)
returns table (
  id text,
  name text,
  bio text,
  address_line text,
  city text,
  state text,
  languages text[],
  skills text[],
  service_names text[],
  experience_years integer,
  hourly_rate numeric,
  is_online boolean,
  police_verified boolean,
  verification text,
  rating_avg numeric,
  rating_count integer
)
language sql stable security definer set search_path = public
as $$
  select
    cp.id,
    p.full_name,
    cp.bio,
    cp.address_line,
    coalesce(cp.city, p.city),
    p.state,
    cp.languages,
    cp.skills,
    coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}'),
    cp.experience_years,
    cp.hourly_rate,
    cp.is_online,
    cp.police_verified,
    cp.verification,
    cp.rating_avg,
    cp.rating_count
  from public.caretaker_profiles cp
  join public.profiles p on p.id = cp.id
  left join public.caretaker_services cs on cs.caretaker_id = cp.id
  left join public.services s on s.id = cs.service_id
  where cp.id = p_caretaker_id
    and p.is_active
    and cp.verification <> 'rejected'
  group by cp.id, p.full_name, p.city, p.state;
$$;

grant execute on function public.get_caretaker_profile(text) to authenticated;

create or replace function public.get_caretaker_reviews(p_caretaker_id text)
returns table (
  id uuid,
  reviewer_name text,
  rating smallint,
  comment text,
  created_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select r.id, coalesce(p.full_name, 'CareNest user'), r.rating, r.comment, r.created_at
  from public.reviews r
  left join public.profiles p on p.id = r.reviewer_id
  where r.caretaker_id = p_caretaker_id
  order by r.created_at desc;
$$;

grant execute on function public.get_caretaker_reviews(text) to authenticated;

drop function if exists public.get_care_requests_for_caretaker(text);

create or replace function public.get_care_requests_for_caretaker(p_caretaker_id text)
returns table (
  id uuid,
  family_id text,
  family_name text,
  family_city text,
  elder_name text,
  service_address text,
  service_latitude double precision,
  service_longitude double precision,
  start_time timestamptz,
  end_time timestamptz,
  total_amount numeric,
  status text,
  service_name text
)
language sql stable security definer set search_path = public
as $$
  select b.id, b.family_id, p.full_name, p.city, e.full_name,
    b.service_address, b.service_latitude, b.service_longitude,
    b.start_time, b.end_time, b.total_amount, b.status, s.name
  from public.bookings b
  join public.profiles p on p.id = b.family_id
  left join public.elders e on e.id = b.elder_id
  left join public.services s on s.id = b.service_id
  where b.caretaker_id = p_caretaker_id
  order by b.created_at desc;
$$;

grant execute on function public.get_care_requests_for_caretaker(text) to authenticated;

create or replace function public.get_user_bookings(p_family_id text)
returns table (
  id uuid, caretaker_id text, provider_name text, service_name text,
  service_address text, start_time timestamptz, end_time timestamptz,
  hours numeric, hourly_rate numeric, total_amount numeric, status text,
  created_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select b.id, b.caretaker_id, p.full_name,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name),
    b.service_address,
    b.start_time, b.end_time, b.hours, b.hourly_rate, b.total_amount,
    b.status, b.created_at
  from public.bookings b
  join public.profiles p on p.id = b.caretaker_id
  left join public.services s on s.id = b.service_id
  where b.family_id = p_family_id
  order by b.start_time desc;
$$;

grant execute on function public.get_user_bookings(text) to authenticated;
notify pgrst, 'reload schema';
