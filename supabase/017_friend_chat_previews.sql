-- Add profile photos and latest messages to the Friends tab.
-- Run after 016_friend_chats.sql.

create or replace function public.get_friend_dashboard()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', p.full_name, 'circle_name', c.name,
        'carefamily_id', r.carefamily_id, 'created_at', r.created_at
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
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.full_name, 'avatar_url', p.avatar_url,
        'last_message', latest.body, 'last_message_at', latest.created_at
      ) order by latest.created_at desc nulls last, p.full_name)
      from public.friend_conversations conversation
      join public.profiles p on p.id = case
        when conversation.user_a = auth.jwt() ->> 'sub' then conversation.user_b
        else conversation.user_a end
      left join lateral (
        select m.body, m.created_at
        from public.friend_messages m
        where m.conversation_id = conversation.id
        order by m.created_at desc, m.id desc
        limit 1
      ) latest on true
      where auth.jwt() ->> 'sub' in (conversation.user_a, conversation.user_b)
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_friend_dashboard() from public;
grant execute on function public.get_friend_dashboard() to authenticated;
notify pgrst, 'reload schema';
