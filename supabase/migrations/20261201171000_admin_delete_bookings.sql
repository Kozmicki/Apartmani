create policy "Admins can delete bookings"
  on public.bookings for delete to authenticated
  using ((select public.is_admin()));

grant delete on public.bookings to authenticated;
