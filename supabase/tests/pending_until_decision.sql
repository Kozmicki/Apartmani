begin;

do $$
declare
  apartment_id uuid;
  booking_id uuid;
  next_booking_id uuid;
  result jsonb;
  availability jsonb;
  conflict_detected boolean := false;
  start_date date := current_date + 30;
begin
  insert into public.apartments (slug, name, location, capacity, base_price, active)
  values ('pending-test-' || gen_random_uuid(), '{"hr":"Test"}', '{"hr":"Test"}', 2, 100, true)
  returning id into apartment_id;

  result := public.create_booking_request(apartment_id, start_date, start_date + 2, 'Test Guest', 'test@example.com');
  booking_id := (result ->> 'booking_id')::uuid;
  if result -> 'expires_at' <> 'null'::jsonb or not exists (
    select 1 from public.bookings where id = booking_id and status = 'pending' and expires_at is null
  ) then
    raise exception 'Pending booking must have no expiry';
  end if;

  update public.bookings set expires_at = now() - interval '1 day' where id = booking_id;
  if exists (select 1 from public.bookings where id = booking_id and expires_at is not null) then
    raise exception 'Pending booking must remain without expiry';
  end if;

  availability := public.get_apartment_availability(apartment_id, start_date, start_date + 3);
  if jsonb_array_length(availability -> 'bookings') <> 1 then
    raise exception 'Pending booking must block availability';
  end if;

  begin
    perform public.create_booking_request(apartment_id, start_date + 1, start_date + 3, 'Another Guest', 'another@example.com');
  exception when exclusion_violation then
    conflict_detected := true;
  end;
  if not conflict_detected then
    raise exception 'Overlapping pending booking must be rejected';
  end if;

  result := public.create_booking_request(apartment_id, start_date + 2, start_date + 3, 'Next Guest', 'next@example.com');
  next_booking_id := (result ->> 'booking_id')::uuid;
  update public.bookings set status = 'rejected' where id = booking_id;
  result := public.create_booking_request(apartment_id, start_date, start_date + 2, 'New Guest', 'new@example.com');
  if result ->> 'booking_id' is null or next_booking_id is null then
    raise exception 'Rejected dates and same-day turnover must remain available';
  end if;
end;
$$;

rollback;
