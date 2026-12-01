grant usage on schema public to anon, authenticated;

grant select on public.apartments, public.apartment_photos, public.seasonal_prices
  to anon, authenticated;
grant insert, update, delete on public.apartments, public.apartment_photos, public.seasonal_prices
  to authenticated;

grant select, insert, update, delete on public.blocked_dates to authenticated;
grant select, update on public.bookings to authenticated;
grant select on public.booking_events to authenticated;
