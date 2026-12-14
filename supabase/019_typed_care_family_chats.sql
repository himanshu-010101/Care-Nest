-- Typed chats: private friend conversations and booking-created CareFamily groups.
-- Apply after 018_code_join_friend_chats.sql.

alter table public.friend_conversations
  add column if not exists chat_type text not null default 'friend_chat';
alter table public.friend_conversations
  drop constraint if exists friend_conversations_chat_type_check;
alter table public.friend_conversations
  add constraint friend_conversations_chat_type_check check (chat_type = 'friend_chat');

create table if not exists public.friend_invite_codes (
  user_id text primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.friend_invite_codes enable row level security;
revoke all on table public.friend_invite_codes from anon, authenticated;

create or replace function public.get_my_friend_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_code text;
begin
  if v_user is null or not exists (
    select 1 from public.profiles profile
    where profile.id = v_user and profile.role = 'family'
      and profile.is_active and profile.onboarding_done
  ) then
    raise exception 'Complete your user profile before sharing a friend code';
  end if;
  insert into public.friend_invite_codes(user_id, code)
  values (v_user, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)))
  on conflict (user_id) do nothing;
  select code into v_code from public.friend_invite_codes where user_id = v_user;
  return v_code;
end;
$$;

create or replace function public.send_friend_request_by_code(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_friend text;
  v_request uuid;
begin
  if v_user is null or not exists (
    select 1 from public.profiles profile
    where profile.id = v_user and profile.role = 'family'
      and profile.is_active and profile.onboarding_done
  ) then
    raise exception 'Complete your user profile before adding friends';
  end if;
  select code_owner.user_id into v_friend
  from public.friend_invite_codes code_owner
  join public.profiles profile on profile.id = code_owner.user_id
    and profile.role = 'family' and profile.is_active and profile.onboarding_done
  where upper(code_owner.code) = upper(trim(p_code));
  if v_friend is null then raise exception 'Invalid friend code'; end if;
  if v_friend = v_user then raise exception 'You cannot add yourself'; end if;
  if exists (
    select 1 from public.friend_conversations conversation
    where conversation.chat_type = 'friend_chat'
      and conversation.user_a = least(v_user, v_friend)
      and conversation.user_b = greatest(v_user, v_friend)
  ) then
    raise exception 'You are already friends';
  end if;
  insert into public.friend_requests(requester_id, recipient_id, carefamily_id)
  values (v_user, v_friend, null)
  returning id into v_request;
  return v_request;
exception when unique_violation then
  raise exception 'A request to this friend is already pending';
end;
$$;

create table if not exists public.care_family_group_chats (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  carefamily_id uuid references public.carefamily(id) on delete set null,
  service_user_id text not null references public.profiles(id) on delete cascade,
  service_member_id text not null references public.profiles(id) on delete cascade,
  chat_type text not null default 'care_family_group' check (chat_type = 'care_family_group'),
  created_at timestamptz not null default now(),
  check (service_user_id <> service_member_id)
);

create table if not exists public.care_family_group_chat_members (
  group_id uuid not null references public.care_family_group_chats(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('service_user', 'service_member', 'invited_friend')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists care_family_group_chat_members_user_idx
  on public.care_family_group_chat_members(user_id, group_id);

create table if not exists public.care_family_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.care_family_group_chats(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists care_family_group_messages_recent_idx
  on public.care_family_group_messages(group_id, created_at desc, id desc);

alter table public.care_family_group_chats enable row level security;
alter table public.care_family_group_chat_members enable row level security;
alter table public.care_family_group_messages enable row level security;
revoke all on table public.care_family_group_chats,
  public.care_family_group_chat_members, public.care_family_group_messages
  from anon, authenticated;

-- Even a privileged insert cannot create a chat for an unaccepted request.
create or replace function public.validate_care_family_group_chat()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.bookings b
    where b.id = new.booking_id
      and b.family_id = new.service_user_id
      and b.caretaker_id = new.service_member_id
      and b.status in ('accepted', 'ongoing', 'completed')
  ) then
    raise exception 'A CareFamily chat requires an accepted service request';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_validate_care_family_group_chat on public.care_family_group_chats;
create trigger trg_validate_care_family_group_chat
before insert or update of booking_id, service_user_id, service_member_id
on public.care_family_group_chats
for each row execute function public.validate_care_family_group_chat();

-- The booking transition creates exactly one group with explicit service roles.
create or replace function public.on_booking_accepted()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_group_id uuid;
begin
  if new.status = 'accepted' and old.status = 'requested' then
    if auth.jwt() ->> 'sub' is distinct from new.caretaker_id then
      raise exception 'Only the service member can accept this care request';
    end if;
    if new.carefamily_id is not null then
      insert into public.carefamily_members(carefamily_id, user_id, role)
      values (new.carefamily_id, new.caretaker_id, 'caretaker')
      on conflict (carefamily_id, user_id) do nothing;
    end if;
    insert into public.care_family_group_chats
      (booking_id, carefamily_id, service_user_id, service_member_id)
    values (new.id, new.carefamily_id, new.family_id, new.caretaker_id)
    on conflict (booking_id) do nothing;
    select id into v_group_id from public.care_family_group_chats
    where booking_id = new.id;

    insert into public.care_family_group_chat_members(group_id, user_id, role)
    values (v_group_id, new.family_id, 'service_user'),
           (v_group_id, new.caretaker_id, 'service_member')
    on conflict (group_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

-- Backfill requests that were accepted before this migration.
insert into public.care_family_group_chats
  (booking_id, carefamily_id, service_user_id, service_member_id)
select b.id, b.carefamily_id, b.family_id, b.caretaker_id
from public.bookings b
where b.status in ('accepted', 'ongoing', 'completed')
on conflict (booking_id) do nothing;

insert into public.care_family_group_chat_members(group_id, user_id, role)
select g.id, g.service_user_id, 'service_user'
from public.care_family_group_chats g
union all
select g.id, g.service_member_id, 'service_member'
from public.care_family_group_chats g
on conflict (group_id, user_id) do nothing;

create or replace function public.get_my_care_family_group_chats()
returns table (
  id uuid, booking_id uuid, carefamily_id uuid, chat_type text,
  service_user_id text, service_member_id text,
  service_user_name text, service_member_name text,
  service_name text, my_role text, members jsonb,
  last_message text, last_message_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select g.id, g.booking_id, g.carefamily_id, g.chat_type,
    g.service_user_id, g.service_member_id,
    service_user.full_name, service_member.full_name,
    service.name, mine.role,
    coalesce(group_members.items, '[]'::jsonb),
    latest.body, latest.created_at
  from public.care_family_group_chats g
  join public.care_family_group_chat_members mine
    on mine.group_id = g.id and mine.user_id = auth.jwt() ->> 'sub'
  join public.profiles service_user on service_user.id = g.service_user_id
  join public.profiles service_member on service_member.id = g.service_member_id
  join public.bookings booking on booking.id = g.booking_id
  left join public.services service on service.id = booking.service_id
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'name', p.full_name, 'role', m.role
    ) order by m.joined_at) as items
    from public.care_family_group_chat_members m
    join public.profiles p on p.id = m.user_id
    where m.group_id = g.id
  ) group_members on true
  left join lateral (
    select message.body, message.created_at
    from public.care_family_group_messages message
    where message.group_id = g.id
    order by message.created_at desc, message.id desc
    limit 1
  ) latest on true
  where g.chat_type = 'care_family_group'
  order by coalesce(latest.created_at, g.created_at) desc;
$$;

create or replace function public.get_care_family_group_messages(p_group_id uuid)
returns table (
  id uuid, sender_id text, sender_name text, body text, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, profile.full_name, recent.body, recent.created_at
  from (
    select message.id, message.sender_id, message.body, message.created_at
    from public.care_family_group_messages message
    join public.care_family_group_chats g on g.id = message.group_id
      and g.chat_type = 'care_family_group'
    where message.group_id = p_group_id
      and exists (
        select 1 from public.care_family_group_chat_members mine
        where mine.group_id = g.id and mine.user_id = auth.jwt() ->> 'sub'
      )
    order by message.created_at desc, message.id desc
    limit 100
  ) recent
  join public.profiles profile on profile.id = recent.sender_id
  order by recent.created_at desc, recent.id desc;
$$;

create or replace function public.send_care_family_group_message(p_group_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender text := auth.jwt() ->> 'sub';
  v_body text := trim(coalesce(p_body, ''));
  v_message_id uuid;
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
  insert into public.care_family_group_messages(group_id, sender_id, body)
  values (p_group_id, v_sender, v_body)
  returning id into v_message_id;
  return v_message_id;
end;
$$;

create or replace function public.add_friend_to_care_family_group(
  p_group_id uuid, p_friend_id text
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_group public.care_family_group_chats%rowtype;
begin
  select * into v_group from public.care_family_group_chats
  where id = p_group_id and chat_type = 'care_family_group';
  if not found or v_user is null or v_group.service_user_id <> v_user then
    raise exception 'Only the service user can add friends to this group';
  end if;
  if p_friend_id is null or p_friend_id in (v_group.service_user_id, v_group.service_member_id) then
    raise exception 'Choose a friend who is not already in the group';
  end if;
  if not exists (
    select 1 from public.friend_conversations conversation
    where conversation.chat_type = 'friend_chat'
      and conversation.user_a = least(v_user, p_friend_id)
      and conversation.user_b = greatest(v_user, p_friend_id)
  ) then
    raise exception 'Connect as friends before adding this person';
  end if;
  if not exists (
    select 1 from public.profiles profile
    where profile.id = p_friend_id
      and profile.is_active and profile.onboarding_done
  ) then
    raise exception 'This friend cannot join the group';
  end if;
  insert into public.care_family_group_chat_members(group_id, user_id, role)
  values (p_group_id, p_friend_id, 'invited_friend')
  on conflict (group_id, user_id) do nothing;
end;
$$;

-- The friend dashboard only returns records explicitly stored as friend chats.
create or replace function public.get_friend_dashboard()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', request.id, 'name', profile.full_name,
        'circle_name', care_profile.name, 'carefamily_id', request.carefamily_id,
        'created_at', request.created_at
      ) order by request.created_at desc)
      from public.friend_requests request
      join public.profiles profile on profile.id = request.requester_id
      left join public.carefamily care_profile on care_profile.id = request.carefamily_id
      where request.recipient_id = auth.jwt() ->> 'sub' and request.status = 'pending'
    ), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', request.id, 'name', profile.full_name,
        'circle_name', care_profile.name, 'recipient_id', request.recipient_id,
        'carefamily_id', request.carefamily_id, 'created_at', request.created_at
      ) order by request.created_at desc)
      from public.friend_requests request
      join public.profiles profile on profile.id = request.recipient_id
      left join public.carefamily care_profile on care_profile.id = request.carefamily_id
      where request.requester_id = auth.jwt() ->> 'sub' and request.status = 'pending'
    ), '[]'::jsonb),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', profile.id, 'chat_type', conversation.chat_type,
        'name', profile.full_name, 'avatar_url', profile.avatar_url,
        'last_message', latest.body, 'last_message_at', latest.created_at
      ) order by latest.created_at desc nulls last, profile.full_name)
      from public.friend_conversations conversation
      join public.profiles profile on profile.id = case
        when conversation.user_a = auth.jwt() ->> 'sub' then conversation.user_b
        else conversation.user_a end
      left join lateral (
        select message.body, message.created_at
        from public.friend_messages message
        where message.conversation_id = conversation.id
        order by message.created_at desc, message.id desc
        limit 1
      ) latest on true
      where conversation.chat_type = 'friend_chat'
        and auth.jwt() ->> 'sub' in (conversation.user_a, conversation.user_b)
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_friend_messages(p_friend_id text)
returns table (
  id uuid, sender_id text, sender_name text, body text, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, profile.full_name, recent.body, recent.created_at
  from (
    select message.id, message.sender_id, message.body, message.created_at
    from public.friend_messages message
    join public.friend_conversations conversation
      on conversation.id = message.conversation_id
      and conversation.chat_type = 'friend_chat'
    where conversation.user_a = least(auth.jwt() ->> 'sub', p_friend_id)
      and conversation.user_b = greatest(auth.jwt() ->> 'sub', p_friend_id)
      and auth.jwt() ->> 'sub' in (conversation.user_a, conversation.user_b)
    order by message.created_at desc, message.id desc
    limit 100
  ) recent
  join public.profiles profile on profile.id = recent.sender_id
  order by recent.created_at desc, recent.id desc;
$$;

create or replace function public.send_friend_message(p_friend_id text, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender text := auth.jwt() ->> 'sub';
  v_body text := trim(coalesce(p_body, ''));
  v_conversation uuid;
  v_message uuid;
begin
  select id into v_conversation from public.friend_conversations
  where chat_type = 'friend_chat'
    and user_a = least(v_sender, p_friend_id)
    and user_b = greatest(v_sender, p_friend_id)
    and v_sender in (user_a, user_b);
  if v_conversation is null then
    raise exception 'This friend chat is not available';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  insert into public.friend_messages(conversation_id, sender_id, body)
  values (v_conversation, v_sender, v_body)
  returning id into v_message;
  return v_message;
end;
$$;

-- Legacy care-circle messages were attached to onboarding profiles, so they
-- must not remain usable as pre-acceptance group chats.
revoke execute on function public.get_care_circle_messages(uuid) from public, anon, authenticated;
revoke execute on function public.send_care_circle_message(uuid, text) from public, anon, authenticated;

revoke all on function public.get_my_care_family_group_chats() from public;
revoke all on function public.get_my_friend_invite_code() from public;
revoke all on function public.send_friend_request_by_code(text) from public;
revoke all on function public.get_care_family_group_messages(uuid) from public;
revoke all on function public.send_care_family_group_message(uuid, text) from public;
revoke all on function public.add_friend_to_care_family_group(uuid, text) from public;
revoke all on function public.get_friend_dashboard() from public;
revoke all on function public.get_friend_messages(text) from public;
revoke all on function public.send_friend_message(text, text) from public;
grant execute on function public.get_my_care_family_group_chats() to authenticated;
grant execute on function public.get_my_friend_invite_code() to authenticated;
grant execute on function public.send_friend_request_by_code(text) to authenticated;
grant execute on function public.get_care_family_group_messages(uuid) to authenticated;
grant execute on function public.send_care_family_group_message(uuid, text) to authenticated;
grant execute on function public.add_friend_to_care_family_group(uuid, text) to authenticated;
grant execute on function public.get_friend_dashboard() to authenticated;
grant execute on function public.get_friend_messages(text) to authenticated;
grant execute on function public.send_friend_message(text, text) to authenticated;
notify pgrst, 'reload schema';
