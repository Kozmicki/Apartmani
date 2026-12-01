alter table public.site_settings
  drop constraint if exists site_settings_supported_languages;

alter table public.site_settings
  add constraint site_settings_supported_languages
  check (active_languages <@ array['hr', 'en', 'de', 'sk', 'cs', 'pl', 'fr']);

alter table public.site_settings
  alter column active_languages set default array['hr', 'en', 'de', 'sk', 'cs', 'pl', 'fr'];

update public.site_settings
set active_languages = active_languages || array(
  select language
  from unnest(array['sk', 'cs', 'pl', 'fr']) as language
  where not (language = any(active_languages))
);
