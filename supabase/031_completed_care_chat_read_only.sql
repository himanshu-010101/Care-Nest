create or replace function public.prevent_messages_after_care_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'message' and exists (
    select 1
    from public.care_family_group_chats group_chat
    join public.bookings booking on booking.id = group_chat.booking_id
    where group_chat.id = new.group_id
      and group_chat.chat_type = 'care_family_group'
      and booking.status = 'completed'
  ) then
    raise exception 'This service is complete. The chat is read-only.';
  end if;
  return new;
end;
$$;

drop trigger if exists care_family_completed_chat_read_only
  on public.care_family_group_messages;
create trigger care_family_completed_chat_read_only
before insert on public.care_family_group_messages
for each row execute function public.prevent_messages_after_care_completion();

revoke all on function public.prevent_messages_after_care_completion()
  from public, anon, authenticated;
