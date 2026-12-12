create table if not exists public.booking_services (
  booking_id uuid not null references public.bookings(id) on delete cascade,
  service_id bigint not null references public.services(id) on delete restrict,
  primary key (booking_id, service_id)
);

grant select, insert, delete on public.booking_services to authenticated;

alter table public.booking_services enable row level security;

drop policy if exists booking_services_read on public.booking_services;
create policy booking_services_read on public.booking_services for select to authenticated
using (exists (
  select 1 from public.bookings b
  where b.id = booking_id
    and (b.family_id = auth.jwt() ->> 'sub' or b.caretaker_id = auth.jwt() ->> 'sub')
));

drop policy if exists booking_services_insert on public.booking_services;
create policy booking_services_insert on public.booking_services for insert to authenticated
with check (exists (
  select 1 from public.bookings b
  where b.id = booking_id and b.family_id = auth.jwt() ->> 'sub'
));

drop policy if exists booking_services_delete on public.booking_services;
create policy booking_services_delete on public.booking_services for delete to authenticated
using (exists (
  select 1 from public.bookings b
  where b.id = booking_id and b.family_id = auth.jwt() ->> 'sub'
));

notify pgrst, 'reload schema';
