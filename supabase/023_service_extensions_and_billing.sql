-- Run after 022_chat_message_rpc_permissions.sql.
-- The booking is the authoritative clock and bill for its CareFamily chat.
alter table public.bookings
  add column if not exists approved_end_at timestamptz,
  add column if not exists delay_multiplier numeric(5,2) not null default 0.50
    check (delay_multiplier between 0 and 3),
  add column if not exists first_hour_fee numeric(12,2),
  add column if not exists additional_duration_fee numeric(12,2),
  add column if not exists delay_fee numeric(12,2),
  add column if not exists delay_minutes numeric(12,3);

update public.bookings set approved_end_at = end_time where approved_end_at is null;
alter table public.bookings alter column approved_end_at set not null;
update public.bookings
set booked_amount = greatest(hourly_rate, coalesce(booked_amount, total_amount, 0)),
    total_amount = greatest(hourly_rate, coalesce(total_amount, booked_amount, 0))
where status in ('requested', 'accepted', 'ongoing')
  and (coalesce(booked_amount, 0) < hourly_rate or coalesce(total_amount, 0) < hourly_rate);

create or replace function public.initialize_booking_price()
returns trigger language plpgsql set search_path = public as $$
begin
  new.approved_end_at := coalesce(new.approved_end_at, new.end_time);
  if new.booked_amount is null then
    new.booked_amount := greatest(new.hourly_rate,
      coalesce(new.total_amount,
        round(new.hourly_rate * extract(epoch from (new.end_time - new.start_time))::numeric / 3600, 2)));
  end if;
  if new.status in ('requested', 'accepted', 'ongoing') then
    new.total_amount := greatest(new.hourly_rate, coalesce(new.total_amount, new.booked_amount));
  end if;
  return new;
end;
$$;

-- Only SECURITY DEFINER service actions may alter the approved end or bill.
create or replace function public.protect_booking_extension_and_bill()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (
    new.approved_end_at is distinct from old.approved_end_at or
    new.delay_multiplier is distinct from old.delay_multiplier or
    new.first_hour_fee is distinct from old.first_hour_fee or
    new.additional_duration_fee is distinct from old.additional_duration_fee or
    new.delay_fee is distinct from old.delay_fee or
    new.delay_minutes is distinct from old.delay_minutes
  ) then
    raise exception 'Use CareFamily service actions to change approved time or payment';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_protect_booking_extension_and_bill on public.bookings;
create trigger trg_protect_booking_extension_and_bill before update on public.bookings
for each row execute function public.protect_booking_extension_and_bill();

create table if not exists public.care_family_extension_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  group_id uuid not null references public.care_family_group_chats(id) on delete cascade,
  requested_by text not null references public.profiles(id),
  duration_minutes integer not null check (duration_minutes between 15 and 240 and duration_minutes % 15 = 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  responded_by text references public.profiles(id)
);
create unique index if not exists one_pending_care_family_extension_per_booking
  on public.care_family_extension_requests(booking_id) where status = 'pending';
create index if not exists care_family_extension_requests_group_idx
  on public.care_family_extension_requests(group_id, requested_at desc);
alter table public.care_family_extension_requests enable row level security;
revoke all on public.care_family_extension_requests from public, anon, authenticated;
grant select on public.care_family_extension_requests to authenticated;

create or replace function public.is_care_family_group_participant(p_group_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.care_family_group_chat_members m
    where m.group_id = p_group_id and m.user_id = auth.jwt() ->> 'sub'
  );
$$;
revoke all on function public.is_care_family_group_participant(uuid) from public, anon;
grant execute on function public.is_care_family_group_participant(uuid) to authenticated;
drop policy if exists care_family_extension_requests_member_read on public.care_family_extension_requests;
create policy care_family_extension_requests_member_read
  on public.care_family_extension_requests for select to authenticated
  using (public.is_care_family_group_participant(group_id));

-- A pending request expires at the approved end. The next chat refresh records
-- one expiry notice even if the caretaker never opened the chat.
create or replace function public.expire_care_family_extensions(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_request public.care_family_extension_requests%rowtype;
begin
  for v_request in
    update public.care_family_extension_requests
    set status = 'expired', responded_at = clock_timestamp()
    where booking_id = p_booking_id and status = 'pending'
      and expires_at <= clock_timestamp()
    returning *
  loop
    insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
    values (v_request.group_id, null, 'system',
      format('Extra time request for %s minutes was not approved before its deadline. The approved end is unchanged; continuing past it incurs delay charges.', v_request.duration_minutes),
      jsonb_build_object('event', 'extension_expired', 'request_id', v_request.id));
  end loop;
end;
$$;
revoke all on function public.expire_care_family_extensions(uuid)
  from public, anon, authenticated;

create or replace function public.request_booking_extension(p_booking_id uuid, p_minutes integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_group_id uuid;
  v_request_id uuid;
  v_expires_at timestamptz;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.family_id is distinct from auth.jwt() ->> 'sub'
    or v_booking.status <> 'ongoing' then
    raise exception 'Only the service user can request extra time during an active service';
  end if;
  if p_minutes is null or p_minutes < 15 or p_minutes > 240 or p_minutes % 15 <> 0 then
    raise exception 'Choose 15 to 240 minutes in 15-minute increments';
  end if;
  perform public.expire_care_family_extensions(p_booking_id);
  if exists (select 1 from public.care_family_extension_requests
    where booking_id = p_booking_id and status = 'pending') then
    raise exception 'An extra time request is already awaiting approval';
  end if;
  select id into v_group_id from public.care_family_group_chats
  where booking_id = p_booking_id and chat_type = 'care_family_group';
  if v_group_id is null then raise exception 'The CareFamily chat is missing'; end if;
  v_expires_at := greatest(v_booking.approved_end_at, clock_timestamp() + interval '5 minutes');
  insert into public.care_family_extension_requests
    (booking_id, group_id, requested_by, duration_minutes, expires_at)
  values (p_booking_id, v_group_id, v_booking.family_id, p_minutes, v_expires_at)
  returning id into v_request_id;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (v_group_id, null, 'system',
    format('Extra time requested: +%s minutes. The caretaker must accept before %s UTC.',
      p_minutes, to_char(v_expires_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS')),
    jsonb_build_object('event', 'extension_requested', 'request_id', v_request_id));
  return v_request_id;
end;
$$;

create or replace function public.respond_booking_extension(p_request_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_request public.care_family_extension_requests%rowtype;
  v_booking_id uuid;
  v_new_end timestamptz;
begin
  select booking_id into v_booking_id from public.care_family_extension_requests where id = p_request_id;
  if v_booking_id is null then raise exception 'Extra time request not found'; end if;
  select * into v_booking from public.bookings where id = v_booking_id for update;
  if v_booking.caretaker_id is distinct from auth.jwt() ->> 'sub'
    or v_booking.status <> 'ongoing' then
    raise exception 'Only the assigned caretaker can respond during an active service';
  end if;
  perform public.expire_care_family_extensions(v_booking_id);
  select * into v_request from public.care_family_extension_requests
  where id = p_request_id for update;
  if v_request.status <> 'pending' then
    return;
  end if;
  if p_accept is null then raise exception 'Choose Accept or Decline'; end if;
  if p_accept then
    v_new_end := v_booking.approved_end_at
      + make_interval(mins => v_request.duration_minutes);
    update public.bookings set approved_end_at = v_new_end where id = v_booking_id;
  end if;
  update public.care_family_extension_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = clock_timestamp(), responded_by = v_booking.caretaker_id
  where id = p_request_id;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (v_request.group_id, null, 'system',
    case when p_accept then
      format('Extra time approved: +%s minutes. New approved end: %s UTC.',
        v_request.duration_minutes, to_char(v_new_end at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
    else
      format('Extra time request for %s minutes declined. Approved end stays %s UTC; continuing later incurs delay charges.',
        v_request.duration_minutes, to_char(v_booking.approved_end_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
    end,
    jsonb_build_object('event', case when p_accept then 'extension_accepted' else 'extension_declined' end,
      'request_id', p_request_id, 'approved_end_at', coalesce(v_new_end, v_booking.approved_end_at)));
end;
$$;

create or replace function public.get_booking_extension_requests(p_booking_id uuid)
returns table (id uuid, duration_minutes integer, status text,
  requested_at timestamptz, expires_at timestamptz, responded_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare v_group_id uuid;
begin
  select g.id into v_group_id from public.care_family_group_chats g
  where g.booking_id = p_booking_id and g.chat_type = 'care_family_group';
  if v_group_id is null or not public.is_care_family_group_participant(v_group_id) then
    raise exception 'You are not a member of this CareFamily chat';
  end if;
  perform public.expire_care_family_extensions(p_booking_id);
  return query select r.id, r.duration_minutes, r.status,
    r.requested_at, r.expires_at, r.responded_at
  from public.care_family_extension_requests r
  where r.booking_id = p_booking_id order by r.requested_at desc limit 30;
end;
$$;

revoke all on function public.request_booking_extension(uuid, integer) from public, anon;
revoke all on function public.respond_booking_extension(uuid, boolean) from public, anon;
revoke all on function public.get_booking_extension_requests(uuid) from public, anon;
grant execute on function public.request_booking_extension(uuid, integer) to authenticated;
grant execute on function public.respond_booking_extension(uuid, boolean) to authenticated;
grant execute on function public.get_booking_extension_requests(uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public'
        and tablename = 'care_family_extension_requests') then
    alter publication supabase_realtime add table public.care_family_extension_requests;
  end if;
end $$;

-- Server-side calculation uses exact elapsed seconds and rounds each charge
-- to paise. Overtime is already in additional duration; delay is a surcharge.
create or replace function public.stop_booking_service(p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_actor text := auth.jwt() ->> 'sub';
  v_now timestamptz;
  v_seconds numeric(14,3);
  v_delay_seconds numeric(14,3);
  v_delay_minutes numeric(12,3);
  v_first numeric(12,2);
  v_additional numeric(12,2);
  v_delay numeric(12,2);
  v_final numeric(12,2);
  v_group_id uuid;
  v_request public.care_family_extension_requests%rowtype;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_actor is null
    or v_actor not in (v_booking.family_id, v_booking.caretaker_id) then
    raise exception 'Only the service user or caretaker can stop this service';
  end if;
  if v_booking.status <> 'ongoing' or v_booking.actual_start_at is null then
    raise exception 'This service is not in progress';
  end if;
  select id into v_group_id from public.care_family_group_chats
  where booking_id = p_booking_id and chat_type = 'care_family_group';
  if v_group_id is null then raise exception 'The CareFamily chat is missing'; end if;
  v_now := clock_timestamp();
  v_seconds := greatest(0, round(extract(epoch from (v_now - v_booking.actual_start_at))::numeric, 3));
  v_delay_seconds := greatest(0, round(extract(epoch from (v_now - v_booking.approved_end_at))::numeric, 3));
  v_delay_minutes := round(v_delay_seconds / 60, 3);
  v_first := round(v_booking.hourly_rate, 2);
  v_additional := round(v_booking.hourly_rate * greatest(0, v_seconds - 3600) / 3600, 2);
  v_delay := round(v_booking.hourly_rate * v_booking.delay_multiplier * v_delay_seconds / 3600, 2);
  v_final := v_first + v_additional + v_delay;
  update public.bookings
  set status = 'completed', actual_end_at = v_now, checked_out_at = v_now,
    actual_duration_seconds = v_seconds, total_amount = v_final,
    first_hour_fee = v_first, additional_duration_fee = v_additional,
    delay_fee = v_delay, delay_minutes = v_delay_minutes
  where id = p_booking_id;
  perform public.expire_care_family_extensions(p_booking_id);
  for v_request in
    update public.care_family_extension_requests
    set status = 'declined', responded_at = v_now
    where booking_id = p_booking_id and status = 'pending'
    returning *
  loop
    insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
    values (v_group_id, null, 'system',
      format('Extra time request for %s minutes closed because the service ended before approval.', v_request.duration_minutes),
      jsonb_build_object('event', 'extension_declined', 'request_id', v_request.id));
  end loop;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (v_group_id, null, 'system',
    format('Service receipt. Start: %s UTC; end: %s UTC; actual duration: %s minutes; approved end: %s UTC.',
      to_char(v_booking.actual_start_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
      to_char(v_now at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
      round(v_seconds / 60, 2),
      to_char(v_booking.approved_end_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS')) || chr(10) ||
    format('First 1 Hour (Fixed Minimum): INR %s', v_first) || chr(10) ||
    format('Additional Duration (Pro-Rata): INR %s', v_additional) || chr(10) ||
    case when v_delay > 0 then
      format('Delay / Overtime Charge (%s minutes at %s percent surcharge): INR %s',
        v_delay_minutes, round(v_booking.delay_multiplier * 100), v_delay) || chr(10)
    else '' end ||
    format('Total Payable Amount: INR %s', v_final),
    jsonb_build_object('event', 'service_stopped',
      'actual_start_at', v_booking.actual_start_at, 'actual_end_at', v_now,
      'actual_duration_seconds', v_seconds, 'approved_end_at', v_booking.approved_end_at,
      'booked_amount', v_booking.booked_amount, 'hourly_rate', v_booking.hourly_rate,
      'first_hour_fee', v_first, 'additional_duration_fee', v_additional,
      'delay_minutes', v_delay_minutes, 'delay_multiplier', v_booking.delay_multiplier,
      'delay_fee', v_delay, 'final_amount', v_final));
  return jsonb_build_object('actual_end_at', v_now,
    'actual_duration_seconds', v_seconds, 'approved_end_at', v_booking.approved_end_at,
    'first_hour_fee', v_first, 'additional_duration_fee', v_additional,
    'delay_minutes', v_delay_minutes, 'delay_fee', v_delay, 'final_amount', v_final);
end;
$$;

-- Return the approved end and saved receipt components to every group member.
drop function if exists public.get_my_care_family_group_chats();
create function public.get_my_care_family_group_chats()
returns table (
  id uuid, booking_id uuid, carefamily_id uuid, chat_type text,
  service_user_id text, service_member_id text,
  service_user_name text, service_member_name text,
  service_name text, my_role text, members jsonb,
  last_message text, last_message_at timestamptz,
  service_status text, scheduled_start_at timestamptz,
  scheduled_end_at timestamptz, scheduled_duration_hours numeric,
  agreed_hourly_rate numeric, booked_amount numeric, final_amount numeric,
  service_address text, service_latitude double precision,
  service_longitude double precision, allowed_radius_m integer,
  actual_start_at timestamptz, actual_end_at timestamptz,
  actual_duration_seconds numeric, approved_end_at timestamptz,
  delay_multiplier numeric, first_hour_fee numeric,
  additional_duration_fee numeric, delay_fee numeric, delay_minutes numeric
)
language sql stable security definer set search_path = public as $$
  select g.id, g.booking_id, g.carefamily_id, g.chat_type,
    g.service_user_id, g.service_member_id,
    service_user.full_name, service_member.full_name,
    service.name, mine.role,
    coalesce(group_members.items, '[]'::jsonb),
    latest.body, latest.created_at,
    case booking.status
      when 'accepted' then 'scheduled'
      when 'ongoing' then 'in_progress'
      else booking.status end,
    booking.start_time, booking.end_time, booking.hours,
    booking.hourly_rate, booking.booked_amount, booking.total_amount,
    booking.service_address, booking.service_latitude, booking.service_longitude,
    booking.allowed_radius_m, booking.actual_start_at, booking.actual_end_at,
    booking.actual_duration_seconds, booking.approved_end_at,
    booking.delay_multiplier, booking.first_hour_fee,
    booking.additional_duration_fee, booking.delay_fee, booking.delay_minutes
  from public.care_family_group_chats g
  join public.care_family_group_chat_members mine
    on mine.group_id = g.id and mine.user_id = auth.jwt() ->> 'sub'
  join public.profiles service_user on service_user.id = g.service_user_id
  join public.profiles service_member on service_member.id = g.service_member_id
  join public.bookings booking on booking.id = g.booking_id
  left join public.services service on service.id = booking.service_id
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'name', p.full_name, 'role', m.role,
      'mention_handle', lower(regexp_replace(p.full_name, '[^A-Za-z0-9]', '', 'g')) || '_' || left(md5(m.user_id), 8)
    ) order by m.joined_at) as items
    from public.care_family_group_chat_members m
    join public.profiles p on p.id = m.user_id
    where m.group_id = g.id
  ) group_members on true
  left join lateral (
    select message.body, message.created_at
    from public.care_family_group_messages message
    where message.group_id = g.id
      and (message.visible_to is null or auth.jwt() ->> 'sub' = any(message.visible_to))
    order by message.created_at desc, message.id desc limit 1
  ) latest on true
  where g.chat_type = 'care_family_group'
  order by coalesce(latest.created_at, g.created_at) desc;
$$;

-- The user's booking details show the same server-calculated components.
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
  delay_fee numeric, delay_minutes numeric, delay_multiplier numeric
)
language sql stable security definer set search_path = public as $$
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
    b.additional_duration_fee, b.delay_fee, b.delay_minutes, b.delay_multiplier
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

revoke all on function public.stop_booking_service(uuid) from public, anon;
revoke all on function public.get_my_care_family_group_chats() from public, anon;
revoke all on function public.get_user_bookings(text) from public, anon;
grant execute on function public.stop_booking_service(uuid) to authenticated;
grant execute on function public.get_my_care_family_group_chats() to authenticated;
grant execute on function public.get_user_bookings(text) to authenticated;
notify pgrst, 'reload schema';
