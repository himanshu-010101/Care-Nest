-- Reviews are submitted only by the user who booked a completed service.
alter table public.services add column if not exists rating_avg numeric(3,2) not null default 0;
alter table public.services add column if not exists rating_count integer not null default 0;
create unique index if not exists reviews_one_per_booking on public.reviews (booking_id) where booking_id is not null;

alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;

create or replace function public.refresh_service_review_totals(p_booking_id uuid, p_caretaker_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.caretaker_profiles cp set
    rating_avg = coalesce((select round(avg(r.rating), 2) from public.reviews r where r.caretaker_id = p_caretaker_id), 0),
    rating_count = (select count(*) from public.reviews r where r.caretaker_id = p_caretaker_id)
  where cp.id = p_caretaker_id;

  update public.services s set
    rating_avg = coalesce((
      select round(avg(r.rating), 2) from public.reviews r
      join public.bookings b on b.id = r.booking_id
      where s.id in (
        select bs.service_id from public.booking_services bs where bs.booking_id = b.id
        union select b.service_id where b.service_id is not null
      )
    ), 0),
    rating_count = (
      select count(*) from public.reviews r
      join public.bookings b on b.id = r.booking_id
      where s.id in (
        select bs.service_id from public.booking_services bs where bs.booking_id = b.id
        union select b.service_id where b.service_id is not null
      )
    )
  where s.id in (
    select bs.service_id from public.booking_services bs where bs.booking_id = p_booking_id
    union select b.service_id from public.bookings b where b.id = p_booking_id and b.service_id is not null
  );
end;
$$;

create or replace function public.on_service_review_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    perform public.refresh_service_review_totals(old.booking_id, old.caretaker_id);
  end if;
  if tg_op <> 'DELETE' then
    perform public.refresh_service_review_totals(new.booking_id, new.caretaker_id);
  end if;
  return null;
end;
$$;
drop trigger if exists trg_service_review_totals on public.reviews;
create trigger trg_service_review_totals after insert or update or delete on public.reviews
for each row execute function public.on_service_review_changed();

create or replace function public.submit_booking_review(p_booking_id uuid, p_rating smallint, p_comment text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor text := auth.jwt() ->> 'sub';
  v_booking public.bookings%rowtype;
  v_review_id uuid;
begin
  if v_actor is null or p_rating not between 1 and 5 or length(trim(coalesce(p_comment, ''))) > 1000 then
    raise exception 'Invalid rating or review';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found or v_booking.family_id <> v_actor or v_booking.status <> 'completed' then
    raise exception 'Only the booking user can review a completed service';
  end if;
  insert into public.reviews (booking_id, reviewer_id, caretaker_id, rating, comment)
  values (p_booking_id, v_actor, v_booking.caretaker_id, p_rating, nullif(trim(p_comment), ''))
  returning id into v_review_id;
  return v_review_id;
end;
$$;

revoke all on function public.refresh_service_review_totals(uuid, text) from public, anon, authenticated;
revoke all on function public.on_service_review_changed() from public, anon, authenticated;
revoke all on function public.submit_booking_review(uuid, smallint, text) from public, anon;
grant execute on function public.submit_booking_review(uuid, smallint, text) to authenticated;

-- Initialize aggregates for reviews that predate this migration.
update public.caretaker_profiles cp set
  rating_avg = coalesce((select round(avg(r.rating), 2) from public.reviews r where r.caretaker_id = cp.id), 0),
  rating_count = (select count(*) from public.reviews r where r.caretaker_id = cp.id);
update public.services s set
  rating_avg = coalesce((select round(avg(r.rating), 2) from public.reviews r
    join public.bookings b on b.id = r.booking_id
    where s.id in (select bs.service_id from public.booking_services bs where bs.booking_id = b.id
      union select b.service_id where b.service_id is not null)), 0),
  rating_count = (select count(*) from public.reviews r
    join public.bookings b on b.id = r.booking_id
    where s.id in (select bs.service_id from public.booking_services bs where bs.booking_id = b.id
      union select b.service_id where b.service_id is not null));

drop function if exists public.get_user_bookings(text);
create function public.get_user_bookings(p_family_id text)
returns table (
  id uuid, caretaker_id text, provider_name text, service_name text,
  service_address text, special_instructions text, start_time timestamptz,
  end_time timestamptz, hours numeric, hourly_rate numeric,
  total_amount numeric, status text, created_at timestamptz,
  family_id text, booked_by text, circle_name text, elder_name text,
  approved_end_at timestamptz, actual_start_at timestamptz,
  actual_end_at timestamptz, actual_duration_seconds numeric,
  first_hour_fee numeric, additional_duration_fee numeric,
  delay_fee numeric, delay_minutes numeric, delay_multiplier numeric,
  review_rating smallint, review_comment text, review_created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.caretaker_id, provider.full_name,
    coalesce((select string_agg(bs_service.name, ', ' order by bs_service.name)
      from public.booking_services bs
      join public.services bs_service on bs_service.id = bs.service_id
      where bs.booking_id = b.id), s.name),
    b.service_address, b.special_instructions, b.start_time, b.end_time,
    b.hours, b.hourly_rate, b.total_amount, b.status, b.created_at,
    b.family_id, booker.full_name, c.name, e.full_name,
    b.approved_end_at, b.actual_start_at, b.actual_end_at,
    b.actual_duration_seconds, b.first_hour_fee,
    b.additional_duration_fee, b.delay_fee, b.delay_minutes, b.delay_multiplier,
    r.rating, r.comment, r.created_at
  from public.bookings b
  join public.profiles provider on provider.id = b.caretaker_id
  join public.profiles booker on booker.id = b.family_id
  left join public.services s on s.id = b.service_id
  left join public.carefamily c on c.id = b.carefamily_id
  left join public.elders e on e.id = b.elder_id
  left join public.reviews r on r.booking_id = b.id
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
revoke all on function public.get_user_bookings(text) from public, anon;
grant execute on function public.get_user_bookings(text) to authenticated;

drop function if exists public.get_caretaker_reviews(text);
create function public.get_caretaker_reviews(p_caretaker_id text)
returns table (
  id uuid, reviewer_name text, rating smallint, comment text,
  created_at timestamptz, service_names text[]
)
language sql stable security definer set search_path = '' as $$
  select r.id, coalesce(p.full_name, 'CareNest user'), r.rating, r.comment, r.created_at,
    coalesce((select array_agg(distinct s.name order by s.name)
      from public.bookings b
      join public.booking_services bs on bs.booking_id = b.id
      join public.services s on s.id = bs.service_id
      where b.id = r.booking_id),
      (select array_agg(s.name) from public.bookings b
        join public.services s on s.id = b.service_id where b.id = r.booking_id),
      array[]::text[])
  from public.reviews r
  left join public.profiles p on p.id = r.reviewer_id
  where r.caretaker_id = p_caretaker_id
  order by r.created_at desc;
$$;
revoke all on function public.get_caretaker_reviews(text) from public, anon;
grant execute on function public.get_caretaker_reviews(text) to authenticated;
notify pgrst, 'reload schema';
