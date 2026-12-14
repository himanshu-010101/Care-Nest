-- Let circle organizers invite people they are already friends with.
-- Run after 013_friend_requests.sql.

create or replace function public.invite_friend_to_care_circle(
  p_friend_id text, p_carefamily_id uuid
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_request_id uuid;
begin
  if v_user is null or p_friend_id is null or p_carefamily_id is null then
    raise exception 'Choose a friend and care circle';
  end if;
  if not exists (
    select 1 from public.carefamily
    where id = p_carefamily_id and created_by = v_user and is_active
  ) then
    raise exception 'Only the organizer can invite friends to this care circle';
  end if;
  if not exists (
    select 1 from public.friend_requests
    where status = 'accepted'
      and ((requester_id = v_user and recipient_id = p_friend_id)
        or (requester_id = p_friend_id and recipient_id = v_user))
  ) then
    raise exception 'Connect as friends before inviting this person';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_friend_id and role = 'family' and is_active and onboarding_done
  ) then
    raise exception 'This friend cannot join a care circle';
  end if;
  if exists (
    select 1 from public.carefamily_members
    where carefamily_id = p_carefamily_id and user_id = p_friend_id
  ) then
    raise exception 'This friend is already in the care circle';
  end if;

  insert into public.friend_requests(requester_id, recipient_id, carefamily_id)
  values (v_user, p_friend_id, p_carefamily_id)
  returning id into v_request_id;
  return v_request_id;
exception when unique_violation then
  raise exception 'An invitation to this friend is already pending';
end;
$$;

-- Include recipient and circle IDs so the client can mark pending invitations.
create or replace function public.get_friend_dashboard()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', p.full_name, 'circle_name', c.name,
        'carefamily_id', r.carefamily_id,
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
        'recipient_id', r.recipient_id, 'carefamily_id', r.carefamily_id,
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

revoke all on function public.invite_friend_to_care_circle(text, uuid) from public;
grant execute on function public.invite_friend_to_care_circle(text, uuid) to authenticated;
notify pgrst, 'reload schema';
