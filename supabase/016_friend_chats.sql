-- Private chats for accepted friends. Run after 015_care_circle_chat.sql.

create table if not exists public.friend_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a text not null references public.profiles(id) on delete cascade,
  user_b text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friend_conversations_order check (user_a < user_b),
  constraint friend_conversations_pair unique (user_a, user_b)
);

create table if not exists public.friend_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.friend_conversations(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists friend_messages_recent_idx
  on public.friend_messages(conversation_id, created_at desc, id desc);

alter table public.friend_conversations enable row level security;
alter table public.friend_messages enable row level security;
revoke all on table public.friend_conversations, public.friend_messages from anon, authenticated;

-- Existing accepted connections get a conversation as well.
insert into public.friend_conversations(user_a, user_b)
select distinct least(requester_id, recipient_id), greatest(requester_id, recipient_id)
from public.friend_requests
where status = 'accepted'
on conflict (user_a, user_b) do nothing;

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
  if p_accept then
    insert into public.friend_conversations(user_a, user_b)
    values (
      least(v_request.requester_id, v_request.recipient_id),
      greatest(v_request.requester_id, v_request.recipient_id)
    )
    on conflict (user_a, user_b) do nothing;
  end if;
end;
$$;

create or replace function public.get_friend_messages(p_friend_id text)
returns table (
  id uuid, sender_id text, sender_name text, body text, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select recent.id, recent.sender_id, p.full_name, recent.body, recent.created_at
  from (
    select m.id, m.sender_id, m.body, m.created_at
    from public.friend_messages m
    join public.friend_conversations c on c.id = m.conversation_id
    where c.user_a = least(auth.jwt() ->> 'sub', p_friend_id)
      and c.user_b = greatest(auth.jwt() ->> 'sub', p_friend_id)
      and (c.user_a = auth.jwt() ->> 'sub' or c.user_b = auth.jwt() ->> 'sub')
    order by m.created_at desc, m.id desc
    limit 100
  ) recent
  join public.profiles p on p.id = recent.sender_id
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
  where user_a = least(v_sender, p_friend_id)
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

revoke all on function public.get_friend_messages(text) from public;
revoke all on function public.send_friend_message(text, text) from public;
grant execute on function public.get_friend_messages(text) to authenticated;
grant execute on function public.send_friend_message(text, text) to authenticated;
notify pgrst, 'reload schema';
