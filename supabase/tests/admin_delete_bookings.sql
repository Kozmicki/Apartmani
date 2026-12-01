begin;

do $$
declare
  v_apartment_id uuid;
  v_booking_id uuid;
begin
  insert into public.apartments (slug, name, location, capacity, base_price, active)
  values ('delete-test-' || gen_random_uuid(), '{"hr":"Test"}', '{"hr":"Test"}', 2, 100, true)
  returning id into v_apartment_id;

  insert into public.bookings (apartment_id, check_in, check_out, guest_name, guest_email, guest_count, total_price, status)
  values (v_apartment_id, current_date + 30, current_date + 32, 'Test Guest', 'test@example.com', 1, 200, 'confirmed')
  returning id into v_booking_id;

  insert into public.booking_events (booking_id, event) values (v_booking_id, 'requested');
  perform set_config('test.booking_id', v_booking_id::text, true);
  perform set_config('test.apartment_id', v_apartment_id::text, true);

  if has_table_privilege('anon', 'public.bookings', 'DELETE') then
    raise exception 'Anonymous users must not have DELETE permission';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{}}', true);
do $$
declare
  deleted_count integer;
begin
  delete from public.bookings where id = current_setting('test.booking_id')::uuid;
  get diagnostics deleted_count = row_count;
  if deleted_count <> 0 then
    raise exception 'Non-admin users must not delete bookings';
  end if;
end;
$$;

select set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{"role":"admin"}}', true);
do $$
declare
  deleted_count integer;
begin
  delete from public.bookings where id = current_setting('test.booking_id')::uuid;
  get diagnostics deleted_count = row_count;
  if deleted_count <> 1 then
    raise exception 'Admin must be able to delete a booking';
  end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.booking_events where booking_id = current_setting('test.booking_id')::uuid) then
    raise exception 'Booking history must be deleted with the booking';
  end if;
  if jsonb_array_length(public.get_apartment_availability(
    current_setting('test.apartment_id')::uuid, current_date + 30, current_date + 32
  ) -> 'bookings') <> 0 then
    raise exception 'Deleting the booking must release its dates';
  end if;
end;
$$;

rollback;
