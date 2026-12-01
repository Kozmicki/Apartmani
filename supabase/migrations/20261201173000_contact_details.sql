alter table public.site_settings
  add column contact_phone text not null default '' check (length(contact_phone) <= 40),
  add column contact_address text not null default '' check (length(contact_address) <= 250),
  add column contact_latitude numeric,
  add column contact_longitude numeric,
  add constraint site_settings_contact_coordinates check (
    (contact_latitude is null and contact_longitude is null)
    or (contact_latitude is not null and contact_longitude is not null
      and contact_latitude between -90 and 90
      and contact_longitude between -180 and 180)
  );
