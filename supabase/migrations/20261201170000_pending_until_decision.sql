begin;

lock table public.bookings in share row exclusive mode;

-- Previously expired holds must not become active again and overlap newer bookings.
update public.bookings
set status = 'expired'
where status = 'pending' and (expires_at is null or expires_at <= clock_timestamp());

update public.bookings
set expires_at = null
where status = 'pending';

create or replace function public.prevent_booking_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' then
    new.expires_at := null;
  end if;

  if new.status in ('confirmed', 'pending') then
    perform pg_advisory_xact_lock(hashtextextended(new.apartment_id::text, 0));

    if exists (
      select 1
      from public.bookings b
      where b.apartment_id = new.apartment_id
        and b.id is distinct from new.id
        and b.check_in < new.check_out
        and b.check_out > new.check_in
        and b.status in ('confirmed', 'pending')
    ) then
      raise exception 'dates_unavailable' using errcode = '23P01';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.get_apartment_availability(
  p_apartment_id uuid,
  p_from date,
  p_to date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > 366 then
    raise exception 'invalid_date_range' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.apartments
    where id = p_apartment_id and active
  ) then
    raise exception 'apartment_not_available' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object('check_in', b.check_in, 'check_out', b.check_out))
      from public.bookings b
      where b.apartment_id = p_apartment_id
        and b.check_in < p_to
        and b.check_out > p_from
        and b.status in ('confirmed', 'pending')
    ), '[]'::jsonb),
    'blocked_dates', coalesce((
      select jsonb_agg(jsonb_build_object('start_date', d.start_date, 'end_date', d.end_date))
      from public.blocked_dates d
      where d.apartment_id = p_apartment_id
        and d.start_date < p_to
        and d.end_date > p_from
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.create_booking_request(
  p_apartment_id uuid,
  p_check_in date,
  p_check_out date,
  p_guest_name text,
  p_guest_email text,
  p_guest_phone text default null,
  p_guest_message text default null,
  p_guest_count integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment public.apartments%rowtype;
  v_nights integer;
  v_total numeric(10,2);
  v_booking_id uuid;
begin
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    raise exception 'invalid_dates' using errcode = '22023';
  end if;
  if p_check_in < current_date then
    raise exception 'check_in_in_past' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_guest_name, ''))) not between 2 and 120
    or length(trim(coalesce(p_guest_email, ''))) not between 3 and 254
    or trim(p_guest_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or (p_guest_phone is not null and length(p_guest_phone) > 40)
    or (p_guest_message is not null and length(p_guest_message) > 1000) then
    raise exception 'invalid_guest_details' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_apartment_id::text, 0));

  select * into v_apartment
  from public.apartments
  where id = p_apartment_id and active
  for share;

  if not found then
    raise exception 'apartment_not_available' using errcode = 'P0002';
  end if;
  if p_guest_count is null or p_guest_count < 1 or p_guest_count > v_apartment.capacity then
    raise exception 'guest_count_exceeds_capacity' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.apartment_id = p_apartment_id
      and b.check_in < p_check_out
      and b.check_out > p_check_in
      and b.status in ('confirmed', 'pending')
  ) then
    raise exception 'dates_unavailable' using errcode = '23P01';
  end if;

  if exists (
    select 1 from public.blocked_dates d
    where d.apartment_id = p_apartment_id
      and d.start_date < p_check_out
      and d.end_date > p_check_in
  ) then
    raise exception 'dates_unavailable' using errcode = '23P01';
  end if;

  v_nights := p_check_out - p_check_in;
  if exists (
    select 1 from public.seasonal_prices s
    where s.apartment_id = p_apartment_id
      and s.start_date < p_check_out
      and s.end_date > p_check_in
      and s.min_nights > v_nights
  ) then
    raise exception 'minimum_stay_not_met' using errcode = '22023';
  end if;

  select coalesce(sum(coalesce(s.nightly_price, v_apartment.base_price)), 0)
  into v_total
  from generate_series(p_check_in, p_check_out - 1, interval '1 day') as night(day)
  left join public.seasonal_prices s
    on s.apartment_id = p_apartment_id
   and night.day::date >= s.start_date
   and night.day::date < s.end_date;

  if v_total <= 0 then
    raise exception 'invalid_booking_price' using errcode = '22023';
  end if;

  insert into public.bookings (
    apartment_id, check_in, check_out, guest_name, guest_email,
    guest_phone, guest_message, guest_count, total_price, status, expires_at
  ) values (
    p_apartment_id, p_check_in, p_check_out, trim(p_guest_name), lower(trim(p_guest_email)),
    nullif(trim(coalesce(p_guest_phone, '')), ''),
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_count, v_total, 'pending', null
  )
  returning id into v_booking_id;

  insert into public.booking_events (booking_id, event)
  values (v_booking_id, 'requested');

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'total_price', v_total,
    'currency', 'EUR',
    'expires_at', null
  );
end;
$$;

commit;
