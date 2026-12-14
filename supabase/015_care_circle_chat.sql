-- Care circle chat. Run after 014_invite_existing_friends.sql.

create table if not exists public.care_circle_messages (
  id uuid primary key default gen_random_uuid(),
  carefamily_id uuid not null references public.carefamily(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists care_circle_messages_recent_idx
  on public.care_circle_messages(carefamily_id, created_at desc, id desc);

alter table public.care_circle_messages enable row level security;
revoke all on table public.care_circle_messages from anon, authenticated;

create or replace function public.get_care_circle_messages(p_carefamily_id uuid)
returns table (
  id uuid, sender_id text, sender_name text, body text, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, p.full_name, recent.body, recent.created_at
  from (
    select m.id, m.sender_id, m.body, m.created_at
    from public.care_circle_messages m
    where m.carefamily_id = p_carefamily_id
      and exists (
        select 1 from public.carefamily_members member
        join public.carefamily c on c.id = member.carefamily_id and c.is_active
        where member.carefamily_id = p_carefamily_id
          and member.user_id = auth.jwt() ->> 'sub'
          and member.role in ('owner', 'family', 'friend', 'elder')
      )
    order by m.created_at desc, m.id desc
    limit 100
  ) recent
  join public.profiles p on p.id = recent.sender_id
  order by recent.created_at desc, recent.id desc;
$$;

create or replace function public.send_care_circle_message(
  p_carefamily_id uuid, p_body text
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender text := auth.jwt() ->> 'sub';
  v_body text := trim(coalesce(p_body, ''));
  v_message uuid;
begin
  if v_sender is null or not exists (
    select 1 from public.carefamily_members member
    join public.carefamily c on c.id = member.carefamily_id and c.is_active
    where member.carefamily_id = p_carefamily_id
      and member.user_id = v_sender
      and member.role in ('owner', 'family', 'friend', 'elder')
  ) then
    raise exception 'You are not a member of this care circle';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  insert into public.care_circle_messages(carefamily_id, sender_id, body)
  values (p_carefamily_id, v_sender, v_body)
  returning id into v_message;
  return v_message;
end;
$$;

-- New memberships, including accepted invitations, appear first.
create or replace function public.get_my_care_circles()
returns table (
  id uuid, name text, elder_id uuid, elder_name text, created_by text,
  my_role text, invite_code text, service_address text,
  latitude double precision, longitude double precision,
  members jsonb, bookings jsonb
)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.elder_id, e.full_name, c.created_by,
    mine.role,
    case when c.created_by = auth.jwt() ->> 'sub' then c.invite_code else null end,
    concat_ws(', ', c.address_line, c.city, c.state, c.pincode),
    coalesce(c.latitude, owner_profile.latitude),
    coalesce(c.longitude, owner_profile.longitude),
    coalesce(circle_members.items, '[]'::jsonb),
    coalesce(circle_bookings.items, '[]'::jsonb)
  from public.carefamily_members mine
  join public.carefamily c on c.id = mine.carefamily_id and c.is_active
  left join public.elders e on e.id = c.elder_id
  left join public.profiles owner_profile on owner_profile.id = c.created_by
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'name', p.full_name, 'role', m.role
    ) order by m.joined_at) as items
    from public.carefamily_members m
    join public.profiles p on p.id = m.user_id
    where m.carefamily_id = c.id and m.role in ('owner', 'family', 'friend', 'elder')
  ) circle_members on true
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', recent.id, 'provider_name', recent.provider_name,
      'service_name', recent.service_name, 'start_time', recent.start_time,
      'status', recent.status
    ) order by recent.start_time desc) as items
    from (
      select b.id, cp.full_name as provider_name, s.name as service_name,
        b.start_time, b.status
      from public.bookings b
      left join public.profiles cp on cp.id = b.caretaker_id
      left join public.services s on s.id = b.service_id
      where b.carefamily_id = c.id
      order by b.start_time desc
      limit 5
    ) recent
  ) circle_bookings on true
  where mine.user_id = auth.jwt() ->> 'sub'
    and mine.role in ('owner', 'family', 'friend', 'elder')
  order by mine.joined_at desc, c.created_at desc;
$$;

revoke all on function public.get_care_circle_messages(uuid) from public;
revoke all on function public.send_care_circle_message(uuid, text) from public;
grant execute on function public.get_care_circle_messages(uuid) to authenticated;
grant execute on function public.send_care_circle_message(uuid, text) to authenticated;
notify pgrst, 'reload schema';
