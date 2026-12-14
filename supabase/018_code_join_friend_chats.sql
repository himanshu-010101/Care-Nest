-- A care circle code also connects the joining profile with the organizer.
-- Their private conversation appears in Friends; the care circle remains in CareFamily.
-- Run after 017_friend_chat_previews.sql.

create or replace function public.join_private_care_circle(p_code text, p_role text default 'family')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user text := auth.jwt() ->> 'sub';
  v_circle uuid;
  v_owner text;
begin
  if v_user is null or not exists (
    select 1 from public.profiles where id = v_user and role = 'family' and is_active
  ) then
    raise exception 'Complete your user profile before joining a care circle';
  end if;
  if p_role not in ('family', 'friend') then
    raise exception 'Choose family or friend';
  end if;
  select c.id, c.created_by into v_circle, v_owner
  from public.carefamily c
  where upper(c.invite_code) = upper(trim(p_code)) and c.is_active;
  if v_circle is null then
    raise exception 'Invalid care circle code';
  end if;

  insert into public.carefamily_members (carefamily_id, user_id, role)
  values (v_circle, v_user, p_role)
  on conflict (carefamily_id, user_id) do nothing;

  if v_owner <> v_user then
    update public.friend_requests r
    set status = 'accepted', responded_at = now()
    where r.status = 'pending' and (r.carefamily_id is null or r.carefamily_id = v_circle)
      and ((r.requester_id = v_owner and r.recipient_id = v_user)
        or (r.requester_id = v_user and r.recipient_id = v_owner));

    if not exists (
      select 1 from public.friend_requests r
      where r.status = 'accepted'
        and ((r.requester_id = v_owner and r.recipient_id = v_user)
          or (r.requester_id = v_user and r.recipient_id = v_owner))
    ) then
      insert into public.friend_requests
        (requester_id, recipient_id, carefamily_id, status, responded_at)
      values (v_owner, v_user, null, 'accepted', now());
    end if;

    insert into public.friend_conversations(user_a, user_b)
    values (least(v_owner, v_user), greatest(v_owner, v_user))
    on conflict (user_a, user_b) do nothing;
  end if;
  return v_circle;
end;
$$;

-- Existing members may have joined before private conversations were created.
with joined_profiles as (
  select distinct c.id as circle_id, c.created_by as owner_id, member.user_id as member_id
  from public.carefamily_members member
  join public.carefamily c on c.id = member.carefamily_id and c.is_active
  where member.role in ('family', 'friend') and member.user_id <> c.created_by
)
update public.friend_requests r
set status = 'accepted', responded_at = now()
from joined_profiles pair
where r.status = 'pending' and (r.carefamily_id is null or r.carefamily_id = pair.circle_id)
  and ((r.requester_id = pair.owner_id and r.recipient_id = pair.member_id)
    or (r.requester_id = pair.member_id and r.recipient_id = pair.owner_id));

insert into public.friend_requests
  (requester_id, recipient_id, carefamily_id, status, responded_at)
select pair.owner_id, pair.member_id, null, 'accepted', now()
from (
  select distinct c.created_by as owner_id, member.user_id as member_id
  from public.carefamily_members member
  join public.carefamily c on c.id = member.carefamily_id and c.is_active
  where member.role in ('family', 'friend') and member.user_id <> c.created_by
) pair
where not exists (
  select 1 from public.friend_requests r
  where r.status = 'accepted'
    and ((r.requester_id = pair.owner_id and r.recipient_id = pair.member_id)
      or (r.requester_id = pair.member_id and r.recipient_id = pair.owner_id))
);

insert into public.friend_conversations(user_a, user_b)
select distinct least(r.requester_id, r.recipient_id), greatest(r.requester_id, r.recipient_id)
from public.friend_requests r
where r.status = 'accepted'
on conflict (user_a, user_b) do nothing;

revoke all on function public.join_private_care_circle(text, text) from public;
grant execute on function public.join_private_care_circle(text, text) to authenticated;
notify pgrst, 'reload schema';
