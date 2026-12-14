-- In-app friend requests. Run after 012_private_care_circles.sql.
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id text not null references public.profiles(id) on delete cascade,
  recipient_id text not null references public.profiles(id) on delete cascade,
  carefamily_id uuid references public.carefamily(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> recipient_id)
);

create index if not exists friend_requests_requester_idx
  on public.friend_requests(requester_id, created_at desc);
create index if not exists friend_requests_recipient_idx
  on public.friend_requests(recipient_id, created_at desc);
create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests (
    least(requester_id, recipient_id),
    greatest(requester_id, recipient_id),
    coalesce(carefamily_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) where status = 'pending';

alter table public.friend_requests enable row level security;
-- No direct table policies: requests and profile lookup go through the
-- authenticated functions below, which return only the needed names.

create or replace function public.send_friend_request(
  p_identifier text, p_carefamily_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_identifier text := trim(coalesce(p_identifier, ''));
  v_digits text;
  v_recipient text;
  v_matches integer;
  v_request uuid;
begin
  if v_user is null or not exists (
    select 1 from public.profiles
    where id = v_user and role = 'family' and is_active and onboarding_done
  ) then
    raise exception 'Complete your user profile before adding friends';
  end if;
  if position('@' in v_identifier) > 0 then
    select count(*), min(id) into v_matches, v_recipient
    from public.profiles
    where lower(email) = lower(v_identifier) and is_active and onboarding_done;
  else
    v_digits := regexp_replace(v_identifier, '[^0-9]', '', 'g');
    if length(v_digits) < 10 or length(v_digits) > 15 then
      raise exception 'Enter a valid email or mobile number';
    end if;
    select count(*), min(id) into v_matches, v_recipient
    from public.profiles
    where is_active and onboarding_done and phone is not null
      and (
        regexp_replace(phone, '[^0-9]', '', 'g') = v_digits or
        (length(v_digits) = 10 and
          regexp_replace(phone, '[^0-9]', '', 'g') = '91' || v_digits) or
        (length(v_digits) = 12 and left(v_digits, 2) = '91' and
          regexp_replace(phone, '[^0-9]', '', 'g') = right(v_digits, 10))
      );
  end if;
  if v_matches <> 1 then
    raise exception 'No unique registered user found for that email or number';
  end if;
  if v_recipient = v_user then
    raise exception 'You cannot send a friend request to yourself';
  end if;
  if p_carefamily_id is not null then
    if not exists (
      select 1 from public.carefamily
      where id = p_carefamily_id and created_by = v_user and is_active
    ) then
      raise exception 'Only the organizer can invite friends to this care circle';
    end if;
    if exists (
      select 1 from public.carefamily_members
      where carefamily_id = p_carefamily_id and user_id = v_recipient
    ) then
      raise exception 'This person is already in the care circle';
    end if;
  elsif exists (
    select 1 from public.friend_requests
    where status = 'accepted'
      and ((requester_id = v_user and recipient_id = v_recipient)
        or (requester_id = v_recipient and recipient_id = v_user))
  ) then
    raise exception 'You are already friends';
  end if;
  insert into public.friend_requests(requester_id, recipient_id, carefamily_id)
  values (v_user, v_recipient, p_carefamily_id)
  returning id into v_request;
  return v_request;
exception when unique_violation then
  raise exception 'A request to this person is already pending';
end;
$$;

create or replace function public.respond_friend_request(
  p_request_id uuid, p_accept boolean
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_request public.friend_requests%rowtype;
begin
  select * into v_request from public.friend_requests
  where id = p_request_id and recipient_id = auth.jwt() ->> 'sub'
  for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'This request is no longer available';
  end if;
  if p_accept is null then
    raise exception 'Choose accept or decline';
  end if;
  if p_accept and v_request.carefamily_id is not null then
    if not exists (
      select 1 from public.carefamily
      where id = v_request.carefamily_id
        and created_by = v_request.requester_id and is_active
    ) then
      raise exception 'This care circle is no longer available';
    end if;
    insert into public.carefamily_members(carefamily_id, user_id, role)
    values (v_request.carefamily_id, v_request.recipient_id, 'friend')
    on conflict (carefamily_id, user_id) do nothing;
  end if;
  update public.friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.cancel_friend_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.friend_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id
    and requester_id = auth.jwt() ->> 'sub'
    and status = 'pending';
  if not found then
    raise exception 'This request is no longer available';
  end if;
end;
$$;

create or replace function public.get_friend_dashboard()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', p.full_name, 'circle_name', c.name,
        'created_at', r.created_at
      ) order by r.created_at desc)
      from public.friend_requests r
      join public.profiles p on p.id = r.requester_id
      left join public.carefamily c on c.id = r.carefamily_id
      where r.recipient_id = auth.jwt() ->> 'sub' and r.status = 'pending'
    ), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', p.full_name, 'circle_name', c.name,
        'created_at', r.created_at
      ) order by r.created_at desc)
      from public.friend_requests r
      join public.profiles p on p.id = r.recipient_id
      left join public.carefamily c on c.id = r.carefamily_id
      where r.requester_id = auth.jwt() ->> 'sub' and r.status = 'pending'
    ), '[]'::jsonb),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.friend_id, 'name', p.full_name)
        order by p.full_name)
      from (
        select distinct case when r.requester_id = auth.jwt() ->> 'sub'
          then r.recipient_id else r.requester_id end as friend_id
        from public.friend_requests r
        where r.status = 'accepted'
          and (r.requester_id = auth.jwt() ->> 'sub'
            or r.recipient_id = auth.jwt() ->> 'sub')
      ) f
      join public.profiles p on p.id = f.friend_id
    ), '[]'::jsonb)
  );
$$;

revoke all on table public.friend_requests from anon, authenticated;
revoke all on function public.send_friend_request(text, uuid) from public;
revoke all on function public.respond_friend_request(uuid, boolean) from public;
revoke all on function public.cancel_friend_request(uuid) from public;
revoke all on function public.get_friend_dashboard() from public;
grant execute on function public.send_friend_request(text, uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.get_friend_dashboard() to authenticated;
notify pgrst, 'reload schema';
