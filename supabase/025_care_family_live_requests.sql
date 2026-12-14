-- Run after 024_chat_attachments_and_delay_rate.sql.
create table if not exists public.care_family_live_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.care_family_group_chats(id) on delete cascade,
  requested_by text not null references public.profiles(id),
  host_id text not null references public.profiles(id),
  status text not null default 'pending'
    check (status in ('pending', 'declined', 'expired', 'live', 'ended')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  responded_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds numeric(14,3),
  check (requested_by <> host_id)
);
create unique index if not exists one_pending_or_live_request_per_group
  on public.care_family_live_requests(group_id) where status in ('pending', 'live');
create index if not exists care_family_live_requests_recent_idx
  on public.care_family_live_requests(group_id, requested_at desc);
alter table public.care_family_live_requests enable row level security;
revoke all on public.care_family_live_requests from public, anon, authenticated;
grant select on public.care_family_live_requests to authenticated;
drop policy if exists care_family_live_group_read on public.care_family_live_requests;
create policy care_family_live_group_read on public.care_family_live_requests
  for select to authenticated using (public.is_care_family_group_participant(group_id));

create or replace function public.expire_care_family_live_requests(p_group_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_request public.care_family_live_requests%rowtype;
begin
  for v_request in
    update public.care_family_live_requests
    set status = 'expired', responded_at = clock_timestamp()
    where group_id = p_group_id and status = 'pending'
      and expires_at <= clock_timestamp()
    returning *
  loop
    insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
    values (p_group_id, null, 'system',
      'Live request expired without a response.',
      jsonb_build_object('event', 'live_expired', 'request_id', v_request.id));
  end loop;
end;
$$;
revoke all on function public.expire_care_family_live_requests(uuid)
  from public, anon, authenticated;

create or replace function public.request_care_family_live(p_group_id uuid, p_host_id text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_requester text := auth.jwt() ->> 'sub';
  v_requester_role text;
  v_host_role text;
  v_host_name text;
  v_request_id uuid;
begin
  select role into v_requester_role from public.care_family_group_chat_members
  where group_id = p_group_id and user_id = v_requester;
  select m.role, p.full_name into v_host_role, v_host_name
  from public.care_family_group_chat_members m
  join public.profiles p on p.id = m.user_id
  where m.group_id = p_group_id and m.user_id = p_host_id;
  if v_requester_role is distinct from 'invited_friend'
    or v_host_role is null
    or v_host_role not in ('service_user', 'service_member') then
    raise exception 'Only an invited friend can request live from the user or caretaker';
  end if;
  perform public.expire_care_family_live_requests(p_group_id);
  if exists (select 1 from public.care_family_live_requests
    where group_id = p_group_id and status in ('pending', 'live')) then
    raise exception 'A live request or session is already active in this group';
  end if;
  insert into public.care_family_live_requests(group_id, requested_by, host_id)
  values (p_group_id, v_requester, p_host_id) returning id into v_request_id;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (p_group_id, null, 'system',
    format('Live video requested from %s. The host has 2 minutes to respond.', v_host_name),
    jsonb_build_object('event', 'live_requested', 'request_id', v_request_id));
  return v_request_id;
end;
$$;

create or replace function public.respond_care_family_live(p_request_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_request public.care_family_live_requests%rowtype;
begin
  select * into v_request from public.care_family_live_requests
  where id = p_request_id for update;
  if not found or v_request.host_id is distinct from auth.jwt() ->> 'sub' then
    raise exception 'Only the targeted host can respond to this live request';
  end if;
  if v_request.status <> 'pending' then return; end if;
  if clock_timestamp() >= v_request.expires_at then
    perform public.expire_care_family_live_requests(v_request.group_id);
    return;
  end if;
  if p_accept is null then raise exception 'Choose Accept or Decline'; end if;
  update public.care_family_live_requests
  set status = case when p_accept then 'live' else 'declined' end,
      responded_at = clock_timestamp(),
      started_at = case when p_accept then clock_timestamp() else null end
  where id = p_request_id;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (v_request.group_id, null, 'system',
    case when p_accept then 'Live session started.' else 'Live request declined.' end,
    jsonb_build_object('event', case when p_accept then 'live_started' else 'live_declined' end,
      'request_id', p_request_id));
end;
$$;

create or replace function public.end_care_family_live(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_request public.care_family_live_requests%rowtype;
  v_now timestamptz;
  v_seconds numeric(14,3);
begin
  select * into v_request from public.care_family_live_requests
  where id = p_request_id for update;
  if not found or v_request.host_id is distinct from auth.jwt() ->> 'sub' then
    raise exception 'Only the live host can end this session';
  end if;
  if v_request.status <> 'live' or v_request.started_at is null then return; end if;
  v_now := clock_timestamp();
  v_seconds := greatest(0, round(extract(epoch from (v_now - v_request.started_at))::numeric, 3));
  update public.care_family_live_requests
  set status = 'ended', ended_at = v_now, duration_seconds = v_seconds
  where id = p_request_id;
  insert into public.care_family_group_messages(group_id, sender_id, kind, body, event_data)
  values (v_request.group_id, null, 'system',
    format('Live session ended after %s minutes.', round(v_seconds / 60, 1)),
    jsonb_build_object('event', 'live_ended', 'request_id', p_request_id,
      'started_at', v_request.started_at, 'ended_at', v_now,
      'duration_seconds', v_seconds));
end;
$$;

create or replace function public.get_care_family_live_requests(p_group_id uuid)
returns table (id uuid, group_id uuid, requested_by text, requester_name text,
  host_id text, host_name text, status text, requested_at timestamptz,
  expires_at timestamptz, started_at timestamptz, ended_at timestamptz,
  duration_seconds numeric)
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_care_family_group_participant(p_group_id) then
    raise exception 'You are not a member of this CareFamily chat';
  end if;
  perform public.expire_care_family_live_requests(p_group_id);
  return query select r.id, r.group_id, r.requested_by, requester.full_name,
    r.host_id, host.full_name, r.status, r.requested_at,
    r.expires_at, r.started_at, r.ended_at, r.duration_seconds
  from public.care_family_live_requests r
  join public.profiles requester on requester.id = r.requested_by
  join public.profiles host on host.id = r.host_id
  where r.group_id = p_group_id order by r.requested_at desc limit 30;
end;
$$;

-- Signaling is visible only to the host and requesting friend. SDP and ICE
-- candidates never appear in group messages or to other group members.
create table if not exists public.care_family_live_signals (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.care_family_live_requests(id) on delete cascade,
  sender_id text not null references public.profiles(id),
  recipient_id text not null references public.profiles(id),
  kind text not null check (kind in ('join', 'offer', 'answer', 'candidate')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  check (octet_length(payload::text) <= 16384)
);
create index if not exists care_family_live_signals_request_idx
  on public.care_family_live_signals(request_id, id);
alter table public.care_family_live_signals enable row level security;
revoke all on public.care_family_live_signals from public, anon, authenticated;
grant select on public.care_family_live_signals to authenticated;
drop policy if exists care_family_live_signal_read on public.care_family_live_signals;
create policy care_family_live_signal_read on public.care_family_live_signals
  for select to authenticated using (
    (sender_id = auth.jwt() ->> 'sub' or recipient_id = auth.jwt() ->> 'sub')
    and exists (select 1 from public.care_family_live_requests r
      where r.id = request_id and r.status = 'live'
        and auth.jwt() ->> 'sub' in (r.host_id, r.requested_by))
  );

create or replace function public.send_care_family_live_signal(
  p_request_id uuid, p_recipient_id text, p_kind text, p_payload jsonb
) returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_request public.care_family_live_requests%rowtype;
  v_sender text := auth.jwt() ->> 'sub';
  v_id bigint;
begin
  select * into v_request from public.care_family_live_requests
  where id = p_request_id;
  if not found or v_request.status <> 'live'
    or v_sender not in (v_request.host_id, v_request.requested_by)
    or (v_sender = v_request.host_id and p_recipient_id is distinct from v_request.requested_by)
    or (v_sender = v_request.requested_by and p_recipient_id is distinct from v_request.host_id) then
    raise exception 'You are not a participant in this live session';
  end if;
  if p_kind not in ('join', 'offer', 'answer', 'candidate') or p_payload is null
    or octet_length(p_payload::text) > 16384 then
    raise exception 'Invalid live signal';
  end if;
  insert into public.care_family_live_signals(request_id, sender_id, recipient_id, kind, payload)
  values (p_request_id, v_sender, p_recipient_id, p_kind, p_payload)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.get_care_family_live_signals(p_request_id uuid, p_after_id bigint default 0)
returns table (id bigint, sender_id text, recipient_id text, kind text, payload jsonb)
language plpgsql security definer set search_path = public as $$
declare v_request public.care_family_live_requests%rowtype;
begin
  select * into v_request from public.care_family_live_requests where id = p_request_id;
  if not found or v_request.status <> 'live'
    or auth.jwt() ->> 'sub' not in (v_request.host_id, v_request.requested_by) then
    raise exception 'You are not a participant in this live session';
  end if;
  return query select s.id, s.sender_id, s.recipient_id, s.kind, s.payload
  from public.care_family_live_signals s
  where s.request_id = p_request_id and s.id > p_after_id
    and s.recipient_id = auth.jwt() ->> 'sub'
  order by s.id asc limit 100;
end;
$$;

revoke all on function public.request_care_family_live(uuid, text) from public, anon;
revoke all on function public.respond_care_family_live(uuid, boolean) from public, anon;
revoke all on function public.end_care_family_live(uuid) from public, anon;
revoke all on function public.get_care_family_live_requests(uuid) from public, anon;
grant execute on function public.request_care_family_live(uuid, text) to authenticated;
grant execute on function public.respond_care_family_live(uuid, boolean) to authenticated;
grant execute on function public.end_care_family_live(uuid) to authenticated;
grant execute on function public.get_care_family_live_requests(uuid) to authenticated;
revoke all on function public.send_care_family_live_signal(uuid, text, text, jsonb) from public, anon;
revoke all on function public.get_care_family_live_signals(uuid, bigint) from public, anon;
grant execute on function public.send_care_family_live_signal(uuid, text, text, jsonb) to authenticated;
grant execute on function public.get_care_family_live_signals(uuid, bigint) to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public'
        and tablename = 'care_family_live_requests') then
    alter publication supabase_realtime add table public.care_family_live_requests;
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public'
        and tablename = 'care_family_live_signals') then
    alter publication supabase_realtime add table public.care_family_live_signals;
  end if;
end $$;
notify pgrst, 'reload schema';
