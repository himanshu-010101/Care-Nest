-- Run after 019_typed_care_family_chats.sql.
-- Bookings are the service record; the CareFamily chat reads its lifecycle from the booking.
alter table public.bookings
  add column if not exists allowed_radius_m integer not null default 150
    check (allowed_radius_m between 50 and 500),
  add column if not exists actual_start_at timestamptz,
  add column if not exists actual_end_at timestamptz,
  add column if not exists actual_duration_seconds numeric(14,3),
  add column if not exists booked_amount numeric(12,2);

update public.bookings
set booked_amount = coalesce(total_amount,
  round(hourly_rate * extract(epoch from (end_time - start_time))::numeric / 3600, 2))
where booked_amount is null;

-- Historical active/completed visits predate exact lifecycle timestamps.
update public.bookings
set actual_start_at = coalesce(checked_in_at, start_time)
where status in ('ongoing', 'completed') and actual_start_at is null;
update public.bookings
set actual_end_at = greatest(coalesce(checked_out_at, end_time), actual_start_at)
where status = 'completed' and actual_end_at is null;
update public.bookings
set actual_duration_seconds = greatest(0,
  round(extract(epoch from (actual_end_at - actual_start_at))::numeric, 3))
where status = 'completed' and actual_duration_seconds is null;

create or replace function public.initialize_booking_price()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.booked_amount is null then
    new.booked_amount := coalesce(new.total_amount,
      round(new.hourly_rate * extract(epoch from (new.end_time - new.start_time))::numeric / 3600, 2));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_initialize_booking_price on public.bookings;
create trigger trg_initialize_booking_price before insert or update on public.bookings
for each row execute function public.initialize_booking_price();

-- Direct updates cannot forge arrival, time, completion, or the final bill.
create or replace function public.protect_booking_arrival()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.status is distinct from old.status and not (
      (old.status = 'requested' and new.status in ('accepted', 'rejected', 'cancelled'))
      or (old.status = 'accepted' and new.status = 'cancelled')
    ) then
      raise exception 'Use the verified service actions to change service status';
    end if;
    if new.status = 'rejected' and old.status = 'requested'
      and auth.jwt() ->> 'sub' is distinct from old.caretaker_id then
      raise exception 'Only the caretaker can reject this request';
    end if;
    if new.status = 'cancelled' and old.status in ('requested', 'accepted')
      and auth.jwt() ->> 'sub' is distinct from old.family_id then
      raise exception 'Only the service user can cancel this request';
    end if;
    if new.checked_in_at is distinct from old.checked_in_at
      or new.checked_out_at is distinct from old.checked_out_at
      or new.actual_start_at is distinct from old.actual_start_at
      or new.actual_end_at is distinct from old.actual_end_at
      or new.actual_duration_seconds is distinct from old.actual_duration_seconds
      or new.booked_amount is distinct from old.booked_amount
      or new.total_amount is distinct from old.total_amount
      or new.hourly_rate is distinct from old.hourly_rate
      or new.allowed_radius_m is distinct from old.allowed_radius_m
      or (new.status in ('ongoing', 'completed') and new.status is distinct from old.status) then
      raise exception 'Use the verified service actions to change service time or payment';
    end if;
    if old.status <> 'requested' and (
      new.family_id is distinct from old.family_id or
      new.caretaker_id is distinct from old.caretaker_id or
      new.address_id is distinct from old.address_id or
      new.carefamily_id is distinct from old.carefamily_id or
      new.service_id is distinct from old.service_id or
      new.service_address is distinct from old.service_address or
      new.start_time is distinct from old.start_time or
      new.end_time is distinct from old.end_time or
      new.hours is distinct from old.hours or
      new.service_latitude is distinct from old.service_latitude or
      new.service_longitude is distinct from old.service_longitude or
      new.service_timezone is distinct from old.service_timezone
    ) then
      raise exception 'Accepted service details are locked';
    end if;
    if auth.jwt() ->> 'sub' = old.caretaker_id and (
      new.family_id is distinct from old.family_id or
      new.caretaker_id is distinct from old.caretaker_id or
      new.address_id is distinct from old.address_id or
      new.carefamily_id is distinct from old.carefamily_id or
      new.service_id is distinct from old.service_id or
      new.service_address is distinct from old.service_address or
      new.start_time is distinct from old.start_time or
      new.end_time is distinct from old.end_time or
      new.hours is distinct from old.hours or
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

create or replace function public.prevent_active_booking_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and old.status not in ('rejected', 'cancelled') then
    raise exception 'Active and completed services cannot be deleted';
  end if;
  return old;
end;
$$;
drop trigger if exists trg_prevent_active_booking_delete on public.bookings;
create trigger trg_prevent_active_booking_delete before delete on public.bookings
for each row execute function public.prevent_active_booking_delete();

alter table public.care_family_group_messages
  alter column sender_id drop not null,
  add column if not exists kind text not null default 'message'
    check (kind in ('message', 'system')),
  add column if not exists visible_to text[],
  add column if not exists private_to_names text[],
  add column if not exists event_data jsonb;
alter table public.care_family_group_messages
  drop constraint if exists care_family_group_message_sender_check;
alter table public.care_family_group_messages
  add constraint care_family_group_message_sender_check
  check ((kind = 'message' and sender_id is not null)
      or (kind = 'system' and sender_id is null and visible_to is null));

-- The old one-argument start endpoint must not bypass location verification.
revoke execute on function public.start_booking_service(uuid) from public, anon, authenticated;

create or replace function public.start_booking_service(
  p_booking_id uuid, p_latitude double precision,
  p_longitude double precision, p_accuracy double precision
)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_distance double precision;
  v_now timestamptz;
  v_group_id uuid;
begin
  select * into v_booking from public.bookings
  where id = p_booking_id and caretaker_id = auth.jwt() ->> 'sub'
  for update;
  if not found or v_booking.status <> 'accepted' then
    raise exception 'Only the assigned caretaker can start an accepted service';
  end if;
  v_now := clock_timestamp();
  if v_now < v_booking.start_time - interval '30 minutes' then
    raise exception 'Start Service opens 30 minutes before the scheduled start';
  end if;
  if v_booking.service_latitude is null or v_booking.service_longitude is null then
    raise exception 'The user must provide a service location before starting';
  end if;
  if p_latitude is null or p_longitude is null or p_accuracy is null
    or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
    or p_accuracy < 0 or p_accuracy > least(100, v_booking.allowed_radius_m) then
    raise exception 'A precise current GPS location is required (accuracy within % m)',
      least(100, v_booking.allowed_radius_m);
  end if;
  v_distance := 2 * 6371000 * asin(sqrt(least(1,
    power(sin(radians(p_latitude - v_booking.service_latitude) / 2), 2) +
    cos(radians(v_booking.service_latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_booking.service_longitude) / 2), 2)
  )));
  if v_distance + p_accuracy > v_booking.allowed_radius_m then
    raise exception 'Location check failed: % m from the address with ±% m GPS accuracy; move closer or improve accuracy (limit % m)',
      round(v_distance), round(p_accuracy), v_booking.allowed_radius_m;
  end if;
  update public.bookings
  set status = 'ongoing', checked_in_at = coalesce(checked_in_at, v_now),
    actual_start_at = v_now
  where id = p_booking_id;
  select id into v_group_id from public.care_family_group_chats
  where booking_id = p_booking_id;
  if v_group_id is null then
    raise exception 'The accepted CareFamily chat is missing';
  end if;
  insert into public.care_family_group_messages
    (group_id, sender_id, kind, body, event_data)
  values (v_group_id, null, 'system',
    'Service started at ' || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS') || ' UTC.',
    jsonb_build_object('event', 'service_started', 'actual_start_at', v_now));
  return v_now;
end;
$$;

create or replace function public.stop_booking_service(p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings%rowtype;
  v_actor text := auth.jwt() ->> 'sub';
  v_now timestamptz;
  v_seconds numeric(14,3);
  v_final numeric(12,2);
  v_group_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_actor is null
    or v_actor not in (v_booking.family_id, v_booking.caretaker_id) then
    raise exception 'Only the service user or caretaker can stop this service';
  end if;
  if v_booking.status <> 'ongoing' or v_booking.actual_start_at is null then
    raise exception 'This service is not in progress';
  end if;
  v_now := clock_timestamp();
  v_seconds := greatest(0, round(extract(epoch from (v_now - v_booking.actual_start_at))::numeric, 3));
  v_final := round(v_booking.hourly_rate * v_seconds / 3600, 2);
  update public.bookings
  set status = 'completed', actual_end_at = v_now, checked_out_at = v_now,
    actual_duration_seconds = v_seconds, total_amount = v_final
  where id = p_booking_id;
  select id into v_group_id from public.care_family_group_chats
  where booking_id = p_booking_id;
  if v_group_id is null then
    raise exception 'The CareFamily chat is missing';
  end if;
  insert into public.care_family_group_messages
    (group_id, sender_id, kind, body, event_data)
  values (v_group_id, null, 'system',
    format('Service stopped. Start: %s UTC; end: %s UTC; actual duration: %s minutes (booked %s minutes); booked: ₹%s; final: ₹%s at ₹%s/hour; adjustment: ₹%s.',
      to_char(v_booking.actual_start_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
      to_char(v_now at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
      round(v_seconds / 60, 1),
      round(extract(epoch from (v_booking.end_time - v_booking.start_time))::numeric / 60, 1),
      v_booking.booked_amount, v_final, v_booking.hourly_rate,
      v_final - v_booking.booked_amount),
    jsonb_build_object('event', 'service_stopped',
      'actual_start_at', v_booking.actual_start_at, 'actual_end_at', v_now,
      'actual_duration_seconds', v_seconds,
      'booked_amount', v_booking.booked_amount, 'final_amount', v_final,
      'hourly_rate', v_booking.hourly_rate,
      'difference', v_final - v_booking.booked_amount));
  return jsonb_build_object('actual_end_at', v_now,
    'actual_duration_seconds', v_seconds, 'booked_amount', v_booking.booked_amount,
    'final_amount', v_final);
end;
$$;

-- Every viewer gets booking state from the same server-side record.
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
  agreed_hourly_rate numeric,
  booked_amount numeric, final_amount numeric,
  service_address text, service_latitude double precision,
  service_longitude double precision, allowed_radius_m integer,
  actual_start_at timestamptz, actual_end_at timestamptz,
  actual_duration_seconds numeric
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
    booking.actual_duration_seconds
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

drop function if exists public.get_care_family_group_messages(uuid);
create function public.get_care_family_group_messages(p_group_id uuid)
returns table (
  id uuid, sender_id text, sender_name text, body text, created_at timestamptz,
  kind text, visible_to text[], private_to_names text[], event_data jsonb
)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, coalesce(profile.full_name, 'CareFamily'),
    recent.body, recent.created_at, recent.kind, recent.visible_to,
    recent.private_to_names, recent.event_data
  from (
    select message.id, message.sender_id, message.body, message.created_at,
      message.kind, message.visible_to, message.private_to_names, message.event_data
    from public.care_family_group_messages message
    join public.care_family_group_chats g on g.id = message.group_id
      and g.chat_type = 'care_family_group'
    where message.group_id = p_group_id
      and exists (select 1 from public.care_family_group_chat_members mine
        where mine.group_id = g.id and mine.user_id = auth.jwt() ->> 'sub')
      and (message.visible_to is null or auth.jwt() ->> 'sub' = any(message.visible_to))
    order by message.created_at desc, message.id desc limit 100
  ) recent
  left join public.profiles profile on profile.id = recent.sender_id
  order by recent.created_at desc, recent.id desc;
$$;

create or replace function public.send_care_family_group_message(p_group_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender text := auth.jwt() ->> 'sub';
  v_body text := trim(coalesce(p_body, ''));
  v_message_id uuid;
  v_handle text;
  v_count integer;
  v_recipient text;
  v_name text;
  v_recipients text[] := array[]::text[];
  v_names text[] := array[]::text[];
  v_visible text[];
begin
  if v_sender is null or not exists (
    select 1 from public.care_family_group_chats g
    join public.care_family_group_chat_members mine on mine.group_id = g.id
    where g.id = p_group_id and g.chat_type = 'care_family_group'
      and mine.user_id = v_sender
  ) then
    raise exception 'You are not a member of this CareFamily group';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  for v_handle in
    select distinct handle_parts[2]
    from regexp_matches(v_body, '(^|[[:space:]])@([A-Za-z0-9_]+)', 'g') as tokens(handle_parts)
  loop
    select count(*), min(m.user_id), min(profile.full_name)
    into v_count, v_recipient, v_name
    from public.care_family_group_chat_members m
    join public.profiles profile on profile.id = m.user_id
    where m.group_id = p_group_id and m.user_id <> v_sender
      and lower(regexp_replace(profile.full_name, '[^A-Za-z0-9]', '', 'g'))
        || '_' || left(md5(m.user_id), 8) = lower(v_handle);
    if v_count <> 1 then
      raise exception 'Choose a group participant from the @mention suggestions';
    end if;
    v_recipients := array_append(v_recipients, v_recipient);
    v_names := array_append(v_names, v_name);
  end loop;
  if cardinality(v_recipients) > 0 then
    v_visible := array_prepend(v_sender, v_recipients);
  end if;
  insert into public.care_family_group_messages
    (group_id, sender_id, body, visible_to, private_to_names)
  values (p_group_id, v_sender, v_body, v_visible,
    case when v_visible is null then null else v_names end)
  returning id into v_message_id;
  return v_message_id;
end;
$$;

revoke all on function public.start_booking_service(uuid, double precision, double precision, double precision) from public, anon;
revoke all on function public.stop_booking_service(uuid) from public, anon;
revoke all on function public.get_my_care_family_group_chats() from public, anon;
revoke all on function public.get_care_family_group_messages(uuid) from public, anon;
revoke all on function public.send_care_family_group_message(uuid, text) from public, anon;
grant execute on function public.start_booking_service(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.stop_booking_service(uuid) to authenticated;
grant execute on function public.get_my_care_family_group_chats() to authenticated;
grant execute on function public.get_care_family_group_messages(uuid) to authenticated;
grant execute on function public.send_care_family_group_message(uuid, text) to authenticated;
notify pgrst, 'reload schema';
