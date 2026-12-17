-- Include caretaker avatars in provider search because profiles are only
-- directly readable by their owner under row-level security.
drop function if exists public.search_service_providers(double precision, double precision);

create function public.search_service_providers(p_latitude double precision, p_longitude double precision)
returns table (
  id text, name text, bio text, city text, skills text[], service_names text[],
  hourly_rate numeric, experience_years integer, police_verified boolean,
  verification text, rating_avg numeric, rating_count integer, is_online boolean,
  distance_km double precision, avatar_url text
)
language sql stable security definer set search_path = public
as $$
  select cp.id, p.full_name, cp.bio, coalesce(cp.city, p.city), cp.skills,
    coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}'),
    cp.hourly_rate, cp.experience_years, cp.police_verified, cp.verification,
    cp.rating_avg, cp.rating_count, cp.is_online,
    (6371 * 2 * asin(sqrt(
      power(sin(radians(cp.latitude - p_latitude) / 2), 2) +
      cos(radians(p_latitude)) * cos(radians(cp.latitude)) *
      power(sin(radians(cp.longitude - p_longitude) / 2), 2)
    ))) as distance_km,
    p.avatar_url
  from public.caretaker_profiles cp
  join public.profiles p on p.id = cp.id
  left join public.caretaker_services cs on cs.caretaker_id = cp.id
  left join public.services s on s.id = cs.service_id
  where p.is_active and cp.verification <> 'rejected'
    and cp.latitude is not null and cp.longitude is not null
    and (6371 * 2 * asin(sqrt(
      power(sin(radians(cp.latitude - p_latitude) / 2), 2) +
      cos(radians(p_latitude)) * cos(radians(cp.latitude)) *
      power(sin(radians(cp.longitude - p_longitude) / 2), 2)
    ))) <= cp.service_radius_km
  group by cp.id, p.full_name, p.city, p.avatar_url;
$$;

revoke all on function public.search_service_providers(double precision, double precision) from public, anon;
grant execute on function public.search_service_providers(double precision, double precision) to authenticated;

notify pgrst, 'reload schema';
