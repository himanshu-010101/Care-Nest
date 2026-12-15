  drop function if exists public.get_care_requests_for_caretaker(text);

  create function public.get_care_requests_for_caretaker(p_caretaker_id text)
  returns table (
    id uuid,
    family_id text,
    family_name text,
    family_city text,
    family_age integer,
    family_gender text,
    elder_name text,
    elder_age integer,
    elder_gender text,
    elder_blood_group text,
    elder_medical_conditions text,
    elder_allergies text,
    elder_mobility text,
    elder_languages text[],
    service_address text,
    service_latitude double precision,
    service_longitude double precision,
    start_time timestamptz,
    end_time timestamptz,
    total_amount numeric,
    status text,
    service_name text,
    special_instructions text
  )
  language plpgsql stable security definer set search_path = public
  as $$
  begin
    if p_caretaker_id is distinct from auth.jwt() ->> 'sub' then
      raise exception 'You can only view requests assigned to your account';
    end if;

    return query
    select
      b.id,
      b.family_id,
      p.full_name,
      p.city,
      case when p.date_of_birth is null then null
        else extract(year from age(current_date, p.date_of_birth))::integer end,
      p.gender,
      e.full_name,
      coalesce(e.age, case when e.date_of_birth is null then null
        else extract(year from age(current_date, e.date_of_birth))::integer end),
      e.gender,
      e.blood_group,
      e.medical_conditions,
      e.allergies,
      e.mobility,
      e.languages,
      b.service_address,
      b.service_latitude,
      b.service_longitude,
      b.start_time,
      b.end_time,
      b.total_amount,
      b.status,
      coalesce(
        (select string_agg(bs_service.name, ', ' order by bs_service.name)
        from public.booking_services bs
        join public.services bs_service on bs_service.id = bs.service_id
        where bs.booking_id = b.id),
        s.name
      ),
      b.special_instructions
    from public.bookings b
    join public.profiles p on p.id = b.family_id
    left join public.elders e on e.id = b.elder_id and e.family_id = b.family_id
    left join public.services s on s.id = b.service_id
    where b.caretaker_id = p_caretaker_id;
  end;
  $$;

  revoke all on function public.get_care_requests_for_caretaker(text) from public, anon;
  grant execute on function public.get_care_requests_for_caretaker(text) to authenticated;
  notify pgrst, 'reload schema';
