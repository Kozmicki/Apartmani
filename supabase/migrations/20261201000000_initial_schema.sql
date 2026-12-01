create extension if not exists btree_gist with schema extensions;

create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

create table public.apartments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name jsonb not null,
  description jsonb not null default '{}'::jsonb,
  location jsonb not null,
  capacity integer not null check (capacity > 0 and capacity <= 30),
  bedrooms integer not null default 1 check (bedrooms >= 0),
  bathrooms numeric(3,1) not null default 1 check (bathrooms > 0),
  base_price numeric(10,2) not null check (base_price >= 0),
  amenities jsonb not null default '{}'::jsonb,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.apartment_photos (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references public.apartments(id) on delete cascade,
  storage_path text not null unique,
  alt jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index apartment_one_cover_photo
  on public.apartment_photos (apartment_id)
  where is_cover;

create table public.seasonal_prices (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references public.apartments(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  nightly_price numeric(10,2) not null check (nightly_price >= 0),
  min_nights integer not null default 1 check (min_nights > 0),
  created_at timestamptz not null default now(),
  constraint seasonal_price_dates_valid check (end_date > start_date),
  constraint seasonal_prices_no_overlap
    exclude using gist (
      apartment_id with =,
      daterange(start_date, end_date, '[)') with &&
    )
);

create table public.blocked_dates (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references public.apartments(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint blocked_dates_valid check (end_date > start_date),
  constraint blocked_dates_no_overlap
    exclude using gist (
      apartment_id with =,
      daterange(start_date, end_date, '[)') with &&
    )
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references public.apartments(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  guest_name text not null check (length(trim(guest_name)) between 2 and 120),
  guest_email text not null check (length(guest_email) between 3 and 254),
  guest_phone text check (guest_phone is null or length(guest_phone) <= 40),
  guest_message text check (guest_message is null or length(guest_message) <= 1000),
  guest_count integer not null check (guest_count > 0),
  total_price numeric(10,2) not null check (total_price >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_dates_valid check (check_out > check_in)
);

create index bookings_apartment_dates_idx on public.bookings (apartment_id, check_in, check_out);
create index bookings_status_expiry_idx on public.bookings (status, expires_at);

create table public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event text not null check (event in ('requested', 'confirmed', 'rejected', 'cancelled', 'rescheduled', 'expired', 'payment_received')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.prevent_booking_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'confirmed'
    or (new.status = 'pending' and new.expires_at > now()) then
    perform pg_advisory_xact_lock(hashtextextended(new.apartment_id::text, 0));

    if exists (
      select 1
      from public.bookings b
      where b.apartment_id = new.apartment_id
        and b.id is distinct from new.id
        and b.check_in < new.check_out
        and b.check_out > new.check_in
        and (
          b.status = 'confirmed'
          or (b.status = 'pending' and b.expires_at > now())
        )
    ) then
      raise exception 'dates_unavailable' using errcode = '23P01';
    end if;
  end if;

  return new;
end;
$$;

create trigger bookings_prevent_overlap
  before insert or update on public.bookings
  for each row execute function public.prevent_booking_overlap();

create or replace function public.record_booking_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
begin
  if tg_op = 'UPDATE' then
    if old.check_in is distinct from new.check_in or old.check_out is distinct from new.check_out then
      v_event := 'rescheduled';
    elsif old.status is distinct from new.status then
      v_event := case new.status
        when 'confirmed' then 'confirmed'
        when 'rejected' then 'rejected'
        when 'cancelled' then 'cancelled'
        when 'expired' then 'expired'
        else null
      end;
    end if;

    if v_event is not null then
      insert into public.booking_events (booking_id, actor_id, event, details)
      values (
        new.id,
        auth.uid(),
        v_event,
        jsonb_build_object(
          'from_status', old.status,
          'to_status', new.status,
          'from_check_in', old.check_in,
          'from_check_out', old.check_out,
          'to_check_in', new.check_in,
          'to_check_out', new.check_out
        )
      );
    end if;
  end if;

  return new;
end;
$$;

create trigger bookings_history_on_update
  after update on public.bookings
  for each row execute function public.record_booking_history();

alter table public.apartments enable row level security;
alter table public.apartment_photos enable row level security;
alter table public.seasonal_prices enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_events enable row level security;

create policy "Public can read active apartments"
  on public.apartments for select
  using (active or (select public.is_admin()));
create policy "Admins can insert apartments"
  on public.apartments for insert to authenticated
  with check ((select public.is_admin()));
create policy "Admins can update apartments"
  on public.apartments for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "Admins can delete apartments"
  on public.apartments for delete to authenticated
  using ((select public.is_admin()));

create policy "Public can read photos of active apartments"
  on public.apartment_photos for select
  using (
    exists (
      select 1 from public.apartments
      where apartments.id = apartment_photos.apartment_id and apartments.active
    )
    or (select public.is_admin())
  );
create policy "Admins can manage apartment photos"
  on public.apartment_photos for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Public can read seasonal prices of active apartments"
  on public.seasonal_prices for select
  using (
    exists (
      select 1 from public.apartments
      where apartments.id = seasonal_prices.apartment_id and apartments.active
    )
    or (select public.is_admin())
  );
create policy "Admins can manage seasonal prices"
  on public.seasonal_prices for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins can read blocked dates"
  on public.blocked_dates for select to authenticated
  using ((select public.is_admin()));
create policy "Admins can manage blocked dates"
  on public.blocked_dates for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins can read bookings"
  on public.bookings for select to authenticated
  using ((select public.is_admin()));
create policy "Admins can update bookings"
  on public.bookings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "Admins can read booking events"
  on public.booking_events for select to authenticated
  using ((select public.is_admin()));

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
        and (
          b.status = 'confirmed'
          or (b.status = 'pending' and b.expires_at > now())
        )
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

revoke all on function public.get_apartment_availability(uuid, date, date) from public;
grant execute on function public.get_apartment_availability(uuid, date, date) to anon, authenticated;

create policy "Public can view apartment photographs"
  on storage.objects for select
  using (bucket_id = 'apartment-photos');
create policy "Admins can upload apartment photographs"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'apartment-photos' and (select public.is_admin()));
create policy "Admins can update apartment photographs"
  on storage.objects for update to authenticated
  using (bucket_id = 'apartment-photos' and (select public.is_admin()))
  with check (bucket_id = 'apartment-photos' and (select public.is_admin()));
create policy "Admins can delete apartment photographs"
  on storage.objects for delete to authenticated
  using (bucket_id = 'apartment-photos' and (select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('apartment-photos', 'apartment-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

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
      and (
        b.status = 'confirmed'
        or (b.status = 'pending' and b.expires_at > now())
      )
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
    p_guest_count, v_total, 'pending', now() + interval '30 minutes'
  )
  returning id into v_booking_id;

  insert into public.booking_events (booking_id, event)
  values (v_booking_id, 'requested');

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'total_price', v_total,
    'currency', 'EUR',
    'expires_at', now() + interval '30 minutes'
  );
end;
$$;

revoke all on function public.create_booking_request(uuid, date, date, text, text, text, text, integer) from public;
grant execute on function public.create_booking_request(uuid, date, date, text, text, text, text, integer) to anon, authenticated;

insert into public.apartments (slug, name, description, location, capacity, bedrooms, bathrooms, base_price, amenities, active)
values
(
  'villa-mare',
  '{"hr":"Villa Mare","en":"Villa Mare","de":"Villa Mare"}',
  '{"hr":"Svijetao apartman s pogledom na more, nekoliko koraka od šetnice i lokalnih restorana.","en":"A bright apartment with sea views, just steps from the promenade and local restaurants.","de":"Ein helles Apartment mit Meerblick, nur wenige Schritte von der Promenade und lokalen Restaurants entfernt."}',
  '{"hr":"Split, Hrvatska","en":"Split, Croatia","de":"Split, Kroatien"}', 4, 2, 1, 120,
  '{"hr":["Pogled na more","Wi-Fi","Klima uređaj","Balkon"],"en":["Sea view","Wi-Fi","Air conditioning","Balcony"],"de":["Meerblick","WLAN","Klimaanlage","Balkon"]}', true
),
(
  'maslina-house',
  '{"hr":"Kuća Maslina","en":"Olive House","de":"Olivenhaus"}',
  '{"hr":"Mirno utočište među maslinama s privatnom terasom i laganim pristupom plaži.","en":"A peaceful retreat among olive trees with a private terrace and easy beach access.","de":"Ein ruhiger Rückzugsort zwischen Olivenbäumen mit privater Terrasse und einfachem Zugang zum Strand."}',
  '{"hr":"Brač, Hrvatska","en":"Brač, Croatia","de":"Brač, Kroatien"}', 6, 3, 2, 165,
  '{"hr":["Terasa","Wi-Fi","Klima uređaj","Besplatan parking"],"en":["Terrace","Wi-Fi","Air conditioning","Free parking"],"de":["Terrasse","WLAN","Klimaanlage","Kostenloser Parkplatz"]}', true
),
(
  'casa-sole',
  '{"hr":"Casa Sole","en":"Casa Sole","de":"Casa Sole"}',
  '{"hr":"Udoban apartman u staroj gradskoj jezgri, savršen za istraživanje obale i otoka.","en":"A cosy apartment in the historic centre, perfect for exploring the coast and nearby islands.","de":"Ein gemütliches Apartment in der Altstadt, ideal zur Erkundung der Küste und nahegelegener Inseln."}',
  '{"hr":"Zadar, Hrvatska","en":"Zadar, Croatia","de":"Zadar, Kroatien"}', 3, 1, 1, 95,
  '{"hr":["U staroj jezgri","Wi-Fi","Klima uređaj"],"en":["Historic centre","Wi-Fi","Air conditioning"],"de":["Altstadt","WLAN","Klimaanlage"]}', true
)
on conflict (slug) do nothing;

insert into public.seasonal_prices (apartment_id, start_date, end_date, nightly_price, min_nights)
select a.id, season.start_date, season.end_date, season.nightly_price, season.min_nights
from public.apartments a
cross join (
  values
    ('2027-06-01'::date, '2027-09-01'::date, 180::numeric, 5),
    ('2027-12-20'::date, '2028-01-05'::date, 145::numeric, 3)
) as season(start_date, end_date, nightly_price, min_nights)
where a.slug = 'villa-mare'
on conflict do nothing;

insert into public.seasonal_prices (apartment_id, start_date, end_date, nightly_price, min_nights)
select a.id, season.start_date, season.end_date, season.nightly_price, season.min_nights
from public.apartments a
cross join (
  values
    ('2027-06-01'::date, '2027-09-01'::date, 230::numeric, 5),
    ('2027-12-20'::date, '2028-01-05'::date, 190::numeric, 3)
) as season(start_date, end_date, nightly_price, min_nights)
where a.slug = 'maslina-house'
on conflict do nothing;

insert into public.seasonal_prices (apartment_id, start_date, end_date, nightly_price, min_nights)
select a.id, season.start_date, season.end_date, season.nightly_price, season.min_nights
from public.apartments a
cross join (
  values
    ('2027-06-01'::date, '2027-09-01'::date, 145::numeric, 4),
    ('2027-12-20'::date, '2028-01-05'::date, 115::numeric, 2)
) as season(start_date, end_date, nightly_price, min_nights)
where a.slug = 'casa-sole'
on conflict do nothing;

grant usage on schema public to anon, authenticated;

grant select on public.apartments, public.apartment_photos, public.seasonal_prices
  to anon, authenticated;
grant insert, update, delete on public.apartments, public.apartment_photos, public.seasonal_prices
  to authenticated;

grant select, insert, update, delete on public.blocked_dates to authenticated;
grant select, update on public.bookings to authenticated;
grant select on public.booking_events to authenticated;
