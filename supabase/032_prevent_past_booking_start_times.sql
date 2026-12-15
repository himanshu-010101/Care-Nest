create or replace function public.prevent_past_booking_start_time()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.start_time <= now() then
    raise exception 'Booking start time must be in the future'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_past_booking_start_time on public.bookings;
create trigger trg_prevent_past_booking_start_time
before insert or update of start_time on public.bookings
for each row
execute function public.prevent_past_booking_start_time();
