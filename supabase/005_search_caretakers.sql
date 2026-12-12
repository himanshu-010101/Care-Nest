-- Public, location-aware provider search. This avoids exposing private profile
-- columns while allowing families to see the provider name and service area.
create or replace function public.search_caretakers(
  p_latitude double precision,
  p_longitude double precision,
  p_search text default null
)
returns table (
  id text,
  name text,
  city text,
  skills text[],
  experience_years integer,
  hourly_rate numeric,
  service_radius_km integer,
  latitude double precision,
  longitude double precision,
  is_online boolean,
  police_verified boolean,
  verification text,
  rating_avg numeric,
  rating_count integer,
  service_names text[],
  distance_km double precision
)
language sql stable security definer set search_path = public
as $$
  select
    cp.id,
    p.full_name,
    coalesce(cp.city, p.city),
    cp.skills,
    cp.experience_years,
    cp.hourly_rate,
    cp.service_radius_km,
    cp.latitude,
    cp.longitude,
    cp.is_online,
    cp.police_verified,
    cp.verification,
    cp.rating_avg,
    cp.rating_count,
    coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}'),
    6371 * 2 * asin(sqrt(
      sin(radians(cp.latitude - p_latitude) / 2) ^ 2 +
      cos(radians(p_latitude)) * cos(radians(cp.latitude)) *
      sin(radians(cp.longitude - p_longitude) / 2) ^ 2
    ))
  from public.caretaker_profiles cp
  join public.profiles p on p.id = cp.id
  left join public.caretaker_services cs on cs.caretaker_id = cp.id
  left join public.services s on s.id = cs.service_id
  where p.is_active
    and cp.verification <> 'rejected'
    and cp.is_online = true
    and cp.latitude is not null
    and cp.longitude is not null
    and (
      p_search is null or
      p.full_name ilike '%' || p_search || '%' or
      coalesce(cp.city, p.city) ilike '%' || p_search || '%' or
      exists (
        select 1 from unnest(cp.skills) skill
        where skill ilike '%' || p_search || '%'
      ) or
      exists (
        select 1 from public.caretaker_services cs2
        join public.services s2 on s2.id = cs2.service_id
        where cs2.caretaker_id = cp.id and s2.name ilike '%' || p_search || '%'
      )
    )
  group by cp.id, p.full_name, p.city
  having 6371 * 2 * asin(sqrt(
    sin(radians(cp.latitude - p_latitude) / 2) ^ 2 +
    cos(radians(p_latitude)) * cos(radians(cp.latitude)) *
    sin(radians(cp.longitude - p_longitude) / 2) ^ 2
  )) <= cp.service_radius_km
  order by 16 asc;
$$;

grant execute on function public.search_caretakers(double precision, double precision, text) to authenticated;

create or replace function public.get_caretaker_profile(p_caretaker_id text)
returns table (
  id text, name text, bio text, address_line text, city text, state text,
  languages text[], skills text[], service_names text[], experience_years integer,
  hourly_rate numeric, is_online boolean, police_verified boolean,
  verification text, rating_avg numeric, rating_count integer
)
language sql stable security definer set search_path = public
as $$
  select cp.id, p.full_name, cp.bio, cp.address_line, coalesce(cp.city, p.city), p.state,
    cp.languages, cp.skills,
    coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}'),
    cp.experience_years, cp.hourly_rate, cp.is_online, cp.police_verified,
    cp.verification, cp.rating_avg, cp.rating_count
  from public.caretaker_profiles cp
  join public.profiles p on p.id = cp.id
  left join public.caretaker_services cs on cs.caretaker_id = cp.id
  left join public.services s on s.id = cs.service_id
  where cp.id = p_caretaker_id and p.is_active and cp.verification <> 'rejected'
  group by cp.id, p.full_name, p.city, p.state;
$$;

grant execute on function public.get_caretaker_profile(text) to authenticated;

-- Make the new RPC visible to PostgREST immediately after migration.
notify pgrst, 'reload schema';
