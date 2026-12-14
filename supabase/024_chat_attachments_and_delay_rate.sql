-- Run after 023_service_extensions_and_billing.sql.
-- Chat files live in a private bucket. A signed read URL can only be created
-- by the sender or a participant allowed to read the referencing message.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-attachments', 'chat-attachments', false, 20971520,
  array['image/jpeg','image/png','image/webp','image/heic','application/pdf',
    'text/plain','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']::text[])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.friend_messages
  add column if not exists file_url text,
  add column if not exists file_name text,
  add column if not exists file_type text,
  add column if not exists file_size bigint;
alter table public.care_family_group_messages
  add column if not exists file_url text,
  add column if not exists file_name text,
  add column if not exists file_type text,
  add column if not exists file_size bigint;
alter table public.friend_messages
  add constraint friend_message_attachment_complete check (
    (file_url is null and file_name is null and file_type is null and file_size is null)
    or (file_url like 'storage://chat-attachments/%' and file_name is not null
      and file_type is not null and file_size between 1 and 20971520));
alter table public.care_family_group_messages
  add constraint group_message_attachment_complete check (
    (file_url is null and file_name is null and file_type is null and file_size is null)
    or (file_url like 'storage://chat-attachments/%' and file_name is not null
      and file_type is not null and file_size between 1 and 20971520));

create or replace function public.can_read_chat_attachment(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.jwt() ->> 'sub' is not null and (
    split_part(p_path, '/', 1) = auth.jwt() ->> 'sub'
    or exists (
      select 1 from public.friend_messages m
      join public.friend_conversations c on c.id = m.conversation_id
      where m.file_url = 'storage://chat-attachments/' || p_path
        and auth.jwt() ->> 'sub' in (c.user_a, c.user_b)
    )
    or exists (
      select 1 from public.care_family_group_messages m
      join public.care_family_group_chat_members member on member.group_id = m.group_id
      where m.file_url = 'storage://chat-attachments/' || p_path
        and member.user_id = auth.jwt() ->> 'sub'
        and (m.visible_to is null or member.user_id = any(m.visible_to))
    )
  );
$$;
revoke all on function public.can_read_chat_attachment(text) from public, anon;
grant execute on function public.can_read_chat_attachment(text) to authenticated;

create or replace function public.can_delete_unattached_chat_attachment(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_path, '/', 1) = auth.jwt() ->> 'sub'
    and not exists (select 1 from public.friend_messages m
      where m.file_url = 'storage://chat-attachments/' || p_path)
    and not exists (select 1 from public.care_family_group_messages m
      where m.file_url = 'storage://chat-attachments/' || p_path);
$$;
revoke all on function public.can_delete_unattached_chat_attachment(text) from public, anon;
grant execute on function public.can_delete_unattached_chat_attachment(text) to authenticated;

drop policy if exists chat_attachments_insert_own on storage.objects;
create policy chat_attachments_insert_own on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] = auth.jwt() ->> 'sub');
drop policy if exists chat_attachments_read_visible on storage.objects;
create policy chat_attachments_read_visible on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-attachments' and public.can_read_chat_attachment(name));
drop policy if exists chat_attachments_delete_unattached on storage.objects;
create policy chat_attachments_delete_unattached on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-attachments'
    and public.can_delete_unattached_chat_attachment(name));

create or replace function public.validate_chat_attachment(
  p_file_url text, p_file_name text
)
returns table (file_type text, file_size bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_path text;
begin
  if p_file_url is null or p_file_url not like 'storage://chat-attachments/%'
    or p_file_name is null or length(btrim(p_file_name)) not between 1 and 255 then
    raise exception 'Invalid attachment metadata';
  end if;
  v_path := substring(p_file_url from length('storage://chat-attachments/') + 1);
  if split_part(v_path, '/', 1) is distinct from auth.jwt() ->> 'sub' then
    raise exception 'You can only send files you uploaded';
  end if;
  return query select o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
  from storage.objects o
  where o.bucket_id = 'chat-attachments' and o.name = v_path
    and o.metadata ->> 'mimetype' = any(array[
      'image/jpeg','image/png','image/webp','image/heic','application/pdf',
      'text/plain','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
    and (o.metadata ->> 'size')::bigint between 1 and 20971520;
  if not found then raise exception 'Attachment not found or file type/size is not allowed'; end if;
end;
$$;
revoke all on function public.validate_chat_attachment(text, text) from public, anon, authenticated;

create or replace function public.send_friend_attachment_message(
  p_friend_id text, p_body text, p_file_url text, p_file_name text
)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_type text; v_size bigint; v_message_id uuid;
begin
  select file_type, file_size into v_type, v_size
  from public.validate_chat_attachment(p_file_url, p_file_name);
  v_message_id := public.send_friend_message(p_friend_id,
    coalesce(nullif(btrim(p_body), ''), 'Attachment'));
  update public.friend_messages
  set file_url = p_file_url, file_name = btrim(p_file_name),
    file_type = v_type, file_size = v_size
  where id = v_message_id;
  return v_message_id;
end;
$$;

create or replace function public.send_care_family_group_attachment_message(
  p_group_id uuid, p_body text, p_file_url text, p_file_name text,
  p_mentioned_user_ids text[]
)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_type text; v_size bigint; v_message_id uuid;
begin
  select file_type, file_size into v_type, v_size
  from public.validate_chat_attachment(p_file_url, p_file_name);
  -- The existing message function validates mentions and creates visible_to.
  v_message_id := public.send_care_family_group_message(p_group_id,
    coalesce(nullif(btrim(p_body), ''), 'Attachment'), p_mentioned_user_ids);
  update public.care_family_group_messages
  set file_url = p_file_url, file_name = btrim(p_file_name),
    file_type = v_type, file_size = v_size
  where id = v_message_id;
  return v_message_id;
end;
$$;

drop function if exists public.get_friend_messages(text);
create function public.get_friend_messages(p_friend_id text)
returns table (id uuid, sender_id text, sender_name text, body text,
  created_at timestamptz, file_url text, file_name text, file_type text, file_size bigint)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, profile.full_name, recent.body,
    recent.created_at, recent.file_url, recent.file_name, recent.file_type, recent.file_size
  from (
    select message.id, message.sender_id, message.body, message.created_at,
      message.file_url, message.file_name, message.file_type, message.file_size
    from public.friend_messages message
    join public.friend_conversations conversation
      on conversation.id = message.conversation_id and conversation.chat_type = 'friend_chat'
    where conversation.user_a = least(auth.jwt() ->> 'sub', p_friend_id)
      and conversation.user_b = greatest(auth.jwt() ->> 'sub', p_friend_id)
      and auth.jwt() ->> 'sub' in (conversation.user_a, conversation.user_b)
    order by message.created_at desc, message.id desc limit 100
  ) recent
  join public.profiles profile on profile.id = recent.sender_id
  order by recent.created_at desc, recent.id desc;
$$;

drop function if exists public.get_care_family_group_messages(uuid);
create function public.get_care_family_group_messages(p_group_id uuid)
returns table (id uuid, sender_id text, sender_name text, body text,
  created_at timestamptz, kind text, visible_to text[], private_to_names text[],
  event_data jsonb, file_url text, file_name text, file_type text, file_size bigint)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, coalesce(profile.full_name, 'CareFamily'),
    recent.body, recent.created_at, recent.kind, recent.visible_to,
    recent.private_to_names, recent.event_data,
    recent.file_url, recent.file_name, recent.file_type, recent.file_size
  from (
    select message.id, message.sender_id, message.body, message.created_at,
      message.kind, message.visible_to, message.private_to_names, message.event_data,
      message.file_url, message.file_name, message.file_type, message.file_size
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

revoke all on function public.send_friend_attachment_message(text, text, text, text)
  from public, anon;
revoke all on function public.send_care_family_group_attachment_message(uuid, text, text, text, text[])
  from public, anon;
revoke all on function public.get_friend_messages(text) from public, anon;
revoke all on function public.get_care_family_group_messages(uuid) from public, anon;
grant execute on function public.send_friend_attachment_message(text, text, text, text)
  to authenticated;
grant execute on function public.send_care_family_group_attachment_message(uuid, text, text, text, text[])
  to authenticated;
grant execute on function public.get_friend_messages(text) to authenticated;
grant execute on function public.get_care_family_group_messages(uuid) to authenticated;
notify pgrst, 'reload schema';

-- A 1.15 multiplier means 15% above the standard late-minute rate.
alter table public.bookings alter column delay_multiplier set default 1.15;
update public.bookings set delay_multiplier = 1.15
where status <> 'completed' and delay_multiplier not between 1.15 and 1.20;
alter table public.bookings add constraint active_booking_delay_multiplier_range
  check (status = 'completed' or delay_multiplier between 1.15 and 1.20);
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
  v_delay := round(v_booking.hourly_rate * greatest(0, v_booking.delay_multiplier - 1) * v_delay_seconds / 3600, 2);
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
      format('Delay / Overtime Charge (%s minutes, +%s%% delay fee): INR %s',
        v_delay_minutes, round((v_booking.delay_multiplier - 1) * 100), v_delay) || chr(10)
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


notify pgrst, 'reload schema';

