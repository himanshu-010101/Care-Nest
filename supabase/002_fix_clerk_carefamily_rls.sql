-- Repair the existing carefamily policies/functions for Clerk + Supabase.
-- Run after the existing schema and permissions scripts.
-- Clerk user IDs are strings, so use auth.jwt()->>'sub' consistently;
-- auth.uid() is the Supabase Auth UUID and is not the Clerk user ID.

create or replace function public.add_carefamily_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.carefamily_members (carefamily_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (carefamily_id, user_id) do nothing;
  return new;
end;
$$;

create or replace function public.is_carefamily_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.carefamily_members m
    where m.carefamily_id = gid
      and m.user_id::text = (auth.jwt() ->> 'sub')
  );
$$;

create or replace function public.join_carefamily_by_code(
  code text,
  member_type member_role default 'family'::member_role
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  gid uuid;
  clerk_user_id text := auth.jwt() ->> 'sub';
begin
  if clerk_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select c.id into gid
  from public.carefamily c
  where c.invite_code = trim(code)
    and c.is_active = true;

  if gid is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.carefamily_members (carefamily_id, user_id, role)
  values (
    gid,
    clerk_user_id,
    case when member_type in ('owner', 'caretaker')
      then 'family'::member_role
      else member_type
    end
  )
  on conflict (carefamily_id, user_id) do nothing;

  return gid;
end;
$$;

revoke all on function public.is_carefamily_member(uuid) from public;
grant execute on function public.is_carefamily_member(uuid) to authenticated;
revoke all on function public.join_carefamily_by_code(text, member_role) from public;
grant execute on function public.join_carefamily_by_code(text, member_role) to authenticated;

-- Remove overlapping policies. Permissive policies are ORed by PostgreSQL.
drop policy if exists "careFamily insert" on public.carefamily;
drop policy if exists "careFamily read" on public.carefamily;
drop policy if exists "careFamily update owner" on public.carefamily;
drop policy if exists "own rows" on public.carefamily;
drop policy if exists "carefamily_own_all" on public.carefamily;

drop policy if exists "creator manages members" on public.carefamily_members;
drop policy if exists "members owner manage" on public.carefamily_members;
drop policy if exists "members read" on public.carefamily_members;
drop policy if exists "carefamily_members_select" on public.carefamily_members;
drop policy if exists "carefamily_members_insert" on public.carefamily_members;
drop policy if exists "carefamily_members_update" on public.carefamily_members;

create policy "carefamily_select_member_or_owner"
  on public.carefamily for select to authenticated
  using (
    created_by = (auth.jwt() ->> 'sub')
    or public.is_carefamily_member(id)
  );

create policy "carefamily_insert_owner"
  on public.carefamily for insert to authenticated
  with check (created_by = (auth.jwt() ->> 'sub'));

create policy "carefamily_update_owner"
  on public.carefamily for update to authenticated
  using (created_by = (auth.jwt() ->> 'sub'))
  with check (created_by = (auth.jwt() ->> 'sub'));

create policy "carefamily_delete_owner"
  on public.carefamily for delete to authenticated
  using (created_by = (auth.jwt() ->> 'sub'));

create policy "carefamily_members_select_member_or_owner"
  on public.carefamily_members for select to authenticated
  using (
    user_id::text = (auth.jwt() ->> 'sub')
    or exists (
      select 1 from public.carefamily c
      where c.id = carefamily_id
        and c.created_by = (auth.jwt() ->> 'sub')
    )
  );

create policy "carefamily_members_insert_owner"
  on public.carefamily_members for insert to authenticated
  with check (exists (
    select 1 from public.carefamily c
    where c.id = carefamily_id
      and c.created_by = (auth.jwt() ->> 'sub')
  ));

create policy "carefamily_members_update_owner"
  on public.carefamily_members for update to authenticated
  using (exists (
    select 1 from public.carefamily c
    where c.id = carefamily_id
      and c.created_by = (auth.jwt() ->> 'sub')
  ))
  with check (exists (
    select 1 from public.carefamily c
    where c.id = carefamily_id
      and c.created_by = (auth.jwt() ->> 'sub')
  ));

create policy "carefamily_members_delete_owner"
  on public.carefamily_members for delete to authenticated
  using (exists (
    select 1 from public.carefamily c
    where c.id = carefamily_id
      and c.created_by = (auth.jwt() ->> 'sub')
  ));
