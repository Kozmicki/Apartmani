create table public.site_settings (
  id smallint primary key default 1 check (id = 1),
  brand_name text not null default 'solmare' check (length(trim(brand_name)) between 1 and 60),
  contact_email text not null default 'hello@solmare.example' check (length(contact_email) <= 254),
  active_languages text[] not null default array['hr', 'en', 'de'],
  translations jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint site_settings_has_language check (cardinality(active_languages) > 0),
  constraint site_settings_supported_languages check (active_languages <@ array['hr', 'en', 'de'])
);

alter table public.site_settings enable row level security;

create policy "Public can read site settings"
  on public.site_settings for select
  using (true);
create policy "Admins can insert site settings"
  on public.site_settings for insert to authenticated
  with check ((select public.is_admin()));
create policy "Admins can update site settings"
  on public.site_settings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;
