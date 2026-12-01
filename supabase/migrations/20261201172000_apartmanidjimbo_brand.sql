alter table public.site_settings alter column brand_name set default 'apartmaniDJIMBO';

insert into public.site_settings (id, brand_name)
values (1, 'apartmaniDJIMBO')
on conflict (id) do update set brand_name = excluded.brand_name;
