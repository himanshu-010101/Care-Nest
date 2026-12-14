-- Run after 027_service_catalog.sql. Each offered catalog service has its own rate.
update public.services set icon = case name
  when 'Caretaking' then 'heart' when 'Grooming' then 'hand-holding-heart'
  when 'Cleaning' then 'broom' when 'Physiotherapy' then 'walking'
  when 'Nursing' then 'briefcase-medical' when 'Companionship' then 'user-friends'
  when 'Classic Manicure' then 'hand-paper' when 'Spa Manicure' then 'spa'
  when 'Classic Pedicure' then 'shoe-prints' when 'Spa Pedicure' then 'bath'
  when 'Gel Polish & Nail Extensions' then 'paint-brush'
  when 'Men''s Hand & Foot Detailing' then 'hands'
  when 'Eyebrow Threading & Waxing' then 'eye'
  when 'Facials & Skin Cleanup' then 'smile' when 'De-Tan & Glow Packs' then 'sun'
  when 'Hair Wash/Blow-Dry & Styling' then 'wind' when 'Hair Spa' then 'tint'
  when 'Event/Party Makeup & Draping' then 'palette'
  when 'Haircut & Styling' then 'cut' when 'Beard Trim & Shaping' then 'user-tie'
  when 'Hot-Towel Shave' then 'shower' when 'Grooming Combos' then 'layer-group'
  when 'Head/Neck/Shoulder Massage' then 'leaf'
  when 'Gentle Assisted Senior Grooming' then 'hands-helping'
  else icon end;

alter table public.caretaker_services
  add column if not exists hourly_rate numeric(10,2);

update public.caretaker_services cs
set hourly_rate = greatest(1, coalesce(
  (select cp.hourly_rate from public.caretaker_profiles cp where cp.id = cs.caretaker_id),
  s.base_hourly_rate,
  1
))
from public.services s
where s.id = cs.service_id and cs.hourly_rate is null;

-- Cover any rows without a usable catalog or profile rate before enforcing NOT NULL.
update public.caretaker_services
set hourly_rate = 1
where hourly_rate is null or hourly_rate <= 0;

alter table public.caretaker_services
  alter column hourly_rate set not null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'caretaker_service_positive_rate') then
    alter table public.caretaker_services add constraint caretaker_service_positive_rate check (hourly_rate > 0);
  end if;
end $$;

create or replace function public.apply_catalog_service_price()
returns trigger language plpgsql set search_path = public as $$
declare
  v_rate numeric(10,2);
  v_hours numeric;
begin
  if new.service_id is null then return new; end if;
  -- Preserve the agreed rate after a booking becomes ongoing.
  if tg_op = 'UPDATE' then
    if old.status in ('ongoing', 'completed', 'cancelled') then
      return new;
    end if;
  end if;
  if new.start_time is null or new.end_time is null or new.end_time <= new.start_time then
    raise exception 'Booking end_time must be after start_time';
  end if;
  select cs.hourly_rate into v_rate from public.caretaker_services cs
  where cs.caretaker_id = new.caretaker_id and cs.service_id = new.service_id;
  if v_rate is null or v_rate <= 0 then
    raise exception 'Selected service is not offered or has no provider price';
  end if;
  -- Fixed first hour, then exact pro-rata time at the selected service's rate.
  v_hours := greatest(1, extract(epoch from (new.end_time - new.start_time))::numeric / 3600);
  new.hourly_rate := v_rate;
  new.total_amount := round(v_rate * v_hours, 2);
  new.booked_amount := new.total_amount;
  return new;
end $$;
drop trigger if exists trg_apply_catalog_service_price on public.bookings;
create trigger trg_apply_catalog_service_price
before insert or update of service_id, caretaker_id, start_time, end_time on public.bookings
for each row execute function public.apply_catalog_service_price();
