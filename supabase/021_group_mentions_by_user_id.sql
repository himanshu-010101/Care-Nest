-- Run after 020_service_lifecycle_private_mentions.sql.
-- The client sends selected participant IDs; display names can contain spaces.
create or replace function public.send_care_family_group_message(
  p_group_id uuid, p_body text, p_mentioned_user_ids text[]
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender text := auth.jwt() ->> 'sub';
  v_body text := trim(coalesce(p_body, ''));
  v_remaining text := trim(coalesce(p_body, ''));
  v_requested_count integer;
  v_member_count integer;
  v_member record;
  v_names text[] := array[]::text[];
  v_visible text[];
  v_message_id uuid;
begin
  if v_sender is null or not exists (
    select 1 from public.care_family_group_chats g
    join public.care_family_group_chat_members m on m.group_id = g.id
    where g.id = p_group_id and g.chat_type = 'care_family_group'
      and m.user_id = v_sender
  ) then
    raise exception 'You are not a member of this CareFamily group';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  if p_mentioned_user_ids is null then
    raise exception 'Mention recipients are required';
  end if;
  select count(distinct mention_id) into v_requested_count
  from unnest(p_mentioned_user_ids) as selected(mention_id);
  if v_requested_count <> cardinality(p_mentioned_user_ids)
    or v_sender = any(p_mentioned_user_ids) then
    raise exception 'Choose valid, distinct group participants for private mentions';
  end if;
  select count(*) into v_member_count
  from public.care_family_group_chat_members m
  where m.group_id = p_group_id and m.user_id = any(p_mentioned_user_ids);
  if v_member_count <> v_requested_count then
    raise exception 'One or more mentioned people are not in this group';
  end if;

  for v_member in
    select m.user_id, btrim(p.full_name) as full_name
    from public.care_family_group_chat_members m
    join public.profiles p on p.id = m.user_id
    where m.group_id = p_group_id and m.user_id = any(p_mentioned_user_ids)
    order by char_length(btrim(p.full_name)) desc, m.user_id
  loop
    if position('@' || v_member.full_name || ' ' in v_body) = 0
      and right(v_body, char_length(v_member.full_name) + 1)
        <> '@' || v_member.full_name then
      raise exception 'Select @% from the suggestion list again', v_member.full_name;
    end if;
    v_names := array_append(v_names, v_member.full_name);
    v_remaining := replace(v_remaining, '@' || v_member.full_name || ' ', ' ');
    if right(v_remaining, char_length(v_member.full_name) + 1)
      = '@' || v_member.full_name then
      v_remaining := left(v_remaining,
        char_length(v_remaining) - char_length(v_member.full_name) - 1);
    end if;
  end loop;
  if v_remaining ~ '(^|[[:space:]])@[[:alnum:]_]' then
    raise exception 'Select each @mention from the suggestion list before sending';
  end if;
  if v_requested_count > 0 then
    v_visible := array_prepend(v_sender, p_mentioned_user_ids);
  end if;
  insert into public.care_family_group_messages
    (group_id, sender_id, body, visible_to, private_to_names)
  values (p_group_id, v_sender, v_body, v_visible,
    case when v_visible is null then null else v_names end)
  returning id into v_message_id;
  return v_message_id;
end;
$$;

revoke all on function public.send_care_family_group_message(uuid, text, text[])
  from public, anon;
grant execute on function public.send_care_family_group_message(uuid, text, text[])
  to authenticated;
notify pgrst, 'reload schema';
