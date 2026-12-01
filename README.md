# developedByNenadKezic — apartmani

React + Vite + Bootstrap aplikacija za javni prikaz i slanje upita za rezervaciju apartmana. Supabase je backend (Postgres, Auth i Storage); osjetljivi podaci gosta nisu javno čitljivi.

## Lokalno pokretanje

1. Instalirajte Node.js 20.19+ ili 22.12+.
2. Kreirajte Supabase projekt na [supabase.com/dashboard](https://supabase.com/dashboard).
3. U **Project Settings → API** kopirajte Project URL i anon/publishable key.
4. Izradite `.env.local` i unesite vrijednosti:

   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
   ```

5. Instalirajte Supabase CLI, u korijenu projekta pokrenite `supabase init`, prijavite se (`supabase login`), povežite projekt (`supabase link --project-ref <project-ref>`) i primijenite migracije (`supabase db push`).
6. Pokrenite `npm install` pa `npm run dev`.

Vite varijable s prefiksom `VITE_` ulaze u preglednik. Ovdje smiju biti samo Supabase Project URL i javni anon/publishable ključ. **Nikad ne stavljajte `service_role`/secret key, Stripe secret key ili Resend API key u `VITE_` varijablu ili frontend.**

Migracije postavljaju tablice, RLS, Storage bucket za fotografije, primjer apartmane i sezonske cijene. Migracija `20261201162000_site_settings.sql` dodaje CMS postavke za naziv brenda, kontaktni e-mail, jezike i tekstove stranice. Primjer podaci služe za razvoj i trebaju se zamijeniti stvarnim opisima, cijenama i fotografijama prije objave.

Ako ste početnu migraciju već izvršili ručno u SQL Editoru, u istom editoru pokrenite sadržaj novih datoteka `20261201161100_api_table_grants.sql` i `20261201162000_site_settings.sql`. Druga migracija potrebna je za CMS; bez nje javna stranica koristi zadane tekstove, a admin neće moći učitati postavke. Ako ste projekt povezali sa Supabase CLI-jem i migracije vodite kroz CLI, možete pokrenuti:

```sh
supabase db push
```

Ako ste početnu migraciju izvršili ručno u SQL Editoru, nemojte naslijepo pokretati `db push`: prvo primijenite samo SQL iz navedene nove migracije.

Za čekanje bez vremenskog ograničenja primijenite i migraciju `20261201170000_pending_until_decision.sql`. Novi upiti i upiti koji još nisu istekli zauzimaju termin sve dok ih administrator ne potvrdi ili odbije. Već istekli upiti ostaju istekli kako ne bi ponovno zauzeli termine koji su u međuvremenu rezervirani. Promjena vrijedi tek nakon primjene migracije u Supabaseu.

Za brisanje rezervacija u adminu primijenite i `20261201171000_admin_delete_bookings.sql`. Brisanje je trajno i uključuje povijest rezervacije. Termin se oslobađa ako nije zauzet drugim zapisom; odbijanje upita zadržava povijest.

Migracija `20261201172000_apartmanidjimbo_brand.sql` postavlja naziv brenda na `apartmaniDJIMBO`, bez izmjene kontakta ili prijevoda. Naziv se poslije može promijeniti u adminu.

Migracija `20261201180000_developed_by_nenad_kezic_brand.sql` mijenja zadani naziv na `developedByNenadKezic` i zamjenjuje postojeći naziv `apartmaniDJIMBO`. Druge nazive koje je administrator spremio ostavlja nepromijenjenima.

Za slovački, češki, poljski i francuski primijenite migraciju `20261201181000_add_languages.sql`. Ona dodaje i aktivira nove jezike, bez izmjene postojećih odabira i spremljenih prijevoda. Ako migracije primjenjujete ručno, otvorite datoteku i pokrenite njezin sadržaj u Supabase SQL Editoru nakon migracije za CMS postavke.

Za kontaktne podatke primijenite i `20261201173000_contact_details.sql`. U adminu pod **Sadržaj i jezici → Osnovne postavke** unesite e-mail, telefon, adresu te obje koordinate u decimalnom obliku, primjerice `43.5081` i `16.4402`. Koordinate su neobavezne, ali za prikaz karte treba unijeti obje. Zamijenite početni e-mail sa stvarnom adresom.

U pozadini kontakta prikazuje se dekorativna OpenStreetMap karta u boji sa spremljenim koordinatama, bez API ključa. Dijelovi karte iza kontaktnih kartica prikazuju se crno-bijelo u preglednicima koji podržavaju `backdrop-filter`. Učitavanje karte povezuje posjetiteljev preglednik s OpenStreetMapom. Za lokacije izvan područja koje karta podržava pozadinska karta se ne prikazuje.

## Objavljivanje na Netlifyju

Za ručnu objavu pokrenite `npm run build` i prenesite sadržaj mape `dist` na [Netlify Drop](https://app.netlify.com/drop). Build preuzima Supabase postavke iz `.env.local`; objavite samo javni anon/publishable ključ. Datoteka `public/_redirects` osigurava da se `/admin` može otvoriti izravno.

Za objavu povezivanjem repozitorija postavite naredbu `npm run build`, izlazni direktorij `dist` i Netlify varijable `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY`. Nakon objave provjerite javnu stranicu, prijavu na `/admin` te jesu li potrebne Supabase migracije primijenjene. Novi build potreban je nakon promjene Vite varijabli.

## Administratorski pristup

1. U Supabase **Authentication → Users** kreirajte korisnički račun s e-mailom i lozinkom.
2. U Supabase SQL Editoru, kao vlasnik projekta, dodijelite admin ulogu tom računu (zamijenite e-mail):

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'vas@email.com';
   ```

3. Otvorite `/admin` na istoj adresi aplikacije, prijavite se tim računom i po potrebi odjavite/prijavite ponovno da se osvježi token.
4. RLS provjerava samo `app_metadata.role`; korisnik ne može sam sebi dodijeliti admin ulogu iz frontend aplikacije.

Admin sučelje omogućuje pregled i potvrdu/odbijanje upita, uređivanje apartmana na hrvatskom, engleskom, njemačkom, slovačkom, češkom, poljskom i francuskom te upravljanje fotografijama, sezonskim cijenama i blokiranim terminima. Kartica **Sadržaj i jezici** uređuje naziv brenda, kontaktni e-mail, aktivne jezike i tekstove javne stranice na svih sedam jezika. Nakon spremanja promjene se dohvaćaju iz tablice `site_settings`. Prijevode naziva, lokacije, opisa i sadržaja apartmana za nove jezike unesite u kartici **Apartmani**; dok su polja prazna, prikazuje se hrvatski sadržaj.

Naziv aplikacije mijenja se u **Sadržaj i jezici → Osnovne postavke → Naziv aplikacije / brenda**, zatim klikom na **Spremi sadržaj**. Za promjenu naziva pojedinog apartmana koristite karticu **Apartmani** i uredite naziv na svakom jeziku.

Novi apartmani imaju uključenu opciju **Objavljen**; po potrebi je isključite prije spremanja. Slug se automatski stvara iz naziva i može se ručno urediti nakon promjene naziva. Promjena hrvatskog naziva također mijenja slug postojećeg apartmana; ako postoje vanjske poveznice koje ovise o slugu, provjerite ih.

Na detaljima apartmana klik na fotografiju otvara galeriju. Fotografije se mogu listati strelicama, tipkama lijevo/desno ili povlačenjem na dodirnom zaslonu; galerija se zatvara gumbom ili tipkom Escape.

U kartici **Apartmani** moguće je trajno obrisati odabrani apartman nakon potvrde. Brišu se i njegove fotografije, sezonske cijene i blokirani termini. Baza ne dopušta brisanje apartmana koji ima rezervacije, radi očuvanja njihove povijesti; takav apartman možete sakriti isključivanjem opcije **Objavljen** i spremanjem promjene. Ako uklanjanje fotografija iz Storagea ne uspije nakon brisanja apartmana, admin prikazuje pogrešku i njihove putanje za ručno uklanjanje.

JSX komponente namjerno koriste `.js` ekstenziju; `vite.config.js` uključuje React i transformaciju JSX-a za te izvorne datoteke. Nisu potrebne `.jsx` datoteke.

## Integracije koje zahtijevaju račune

- **Supabase:** baza, Auth, Storage i kasnije Edge Functions.
- **Resend:** račun i verificirana domena za slanje e-mailova; API ključ ostaje kao Edge Function secret.
- **Stripe:** Stripe račun i testni API ključevi; plaćanje mora ići kroz Edge Function, a rezervacija se potvrđuje tek nakon provjerenog Stripe webhooka.
- **Booking.com / Airbnb:** prvo treba aktivirati iCal feedove u svakom portalu. Službeni API-ji ovise o odobrenju partnerskog pristupa.

Vidi `docs/SETUP.md` za redoslijed koraka i servise koje treba pripremiti.
