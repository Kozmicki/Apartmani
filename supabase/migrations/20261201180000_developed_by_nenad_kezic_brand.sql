alter table public.site_settings alter column brand_name set default 'developedByNenadKezic';

insert into public.site_settings (id, brand_name)
values (1, 'developedByNenadKezic')
on conflict (id) do update set brand_name = excluded.brand_name
where public.site_settings.brand_name = 'apartmaniDJIMBO';
