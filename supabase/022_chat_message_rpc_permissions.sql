-- Run after 021_group_mentions_by_user_id.sql.
-- Only typed message endpoints are available to signed-in chat participants.
-- The functions themselves check friend pairs or CareFamily group membership.
revoke execute on function public.get_friend_messages(text)
  from public, anon;
revoke execute on function public.get_care_family_group_messages(uuid)
  from public, anon;
revoke execute on function public.get_my_care_family_group_chats()
  from public, anon;
revoke execute on function public.get_friend_dashboard()
  from public, anon;
grant execute on function public.get_friend_messages(text)
  to authenticated, service_role;
grant execute on function public.get_care_family_group_messages(uuid)
  to authenticated, service_role;
grant execute on function public.get_my_care_family_group_chats()
  to authenticated, service_role;
grant execute on function public.get_friend_dashboard()
  to authenticated, service_role;

-- Pre-acceptance care-profile chat is not a typed CareFamily group chat.
revoke execute on function public.get_care_circle_messages(uuid)
  from public, anon, authenticated;
notify pgrst, 'reload schema';
