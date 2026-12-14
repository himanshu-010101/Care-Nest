-- Apply after 025 if 024 was already run with the original 6 MB limit.
-- The project's global Storage limit must also be at least 20 MB.
update storage.buckets set file_size_limit = 20971520
where id = 'chat-attachments';

alter table public.friend_messages
  drop constraint if exists friend_message_attachment_complete;
alter table public.friend_messages
  add constraint friend_message_attachment_complete check (
    (file_url is null and file_name is null and file_type is null and file_size is null)
    or (file_url like 'storage://chat-attachments/%' and file_name is not null
      and file_type is not null and file_size between 1 and 20971520));

alter table public.care_family_group_messages
  drop constraint if exists group_message_attachment_complete;
alter table public.care_family_group_messages
  add constraint group_message_attachment_complete check (
    (file_url is null and file_name is null and file_type is null and file_size is null)
    or (file_url like 'storage://chat-attachments/%' and file_name is not null
      and file_type is not null and file_size between 1 and 20971520));

create or replace function public.validate_chat_attachment(
  p_file_url text, p_file_name text
)
returns table (file_type text, file_size bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_path text;
begin
  if p_file_url is null or p_file_url not like 'storage://chat-attachments/%'
    or p_file_name is null or length(btrim(p_file_name)) not between 1 and 255 then
    raise exception 'Invalid attachment metadata';
  end if;
  v_path := substring(p_file_url from length('storage://chat-attachments/') + 1);
  if split_part(v_path, '/', 1) is distinct from auth.jwt() ->> 'sub' then
    raise exception 'You can only send files you uploaded';
  end if;
  return query select o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
  from storage.objects o
  where o.bucket_id = 'chat-attachments' and o.name = v_path
    and o.metadata ->> 'mimetype' = any(array[
      'image/jpeg','image/png','image/webp','image/heic','application/pdf',
      'text/plain','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
    and (o.metadata ->> 'size')::bigint between 1 and 20971520;
  if not found then raise exception 'Attachment not found or file type/size is not allowed'; end if;
end;
$$;

revoke all on function public.validate_chat_attachment(text, text)
  from public, anon, authenticated;
notify pgrst, 'reload schema';
