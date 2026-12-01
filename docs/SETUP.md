# Postavljanje servisa i daljnji koraci

## 1. Supabase (obavezno)

1. Otvorite [supabase.com](https://supabase.com/), kreirajte organizaciju i novi projekt.
2. Spremite database password u svoj password manager. Nemojte ga slati kroz chat.
3. Iz **Project Settings → API** uzmite Project URL i public anon/publishable key.
4. Napravite `.env.local` iz `.env.example`. `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY` jedine su Supabase tajne/ključevi koji smiju biti u frontend konfiguraciji; tablice štite RLS pravila.
5. Instalirajte Supabase CLI prema službenim uputama, zatim u korijenu projekta:

   ```sh
   supabase init
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   Project ref nalazi se u URL-u projekta ili pod Project Settings → General.
6. U Supabase Authentication uključite željene načine prijave, postavite Site URL (lokalno `http://localhost:5173`, kasnije produkcijsku domenu) i redirect URL-ove.
7. Kreirajte admin korisnika u Authentication → Users. U SQL Editoru dodijelite ulogu ažuriranjem `auth.users.raw_app_meta_data` (primjer je u `README.md`). Nikad ne dodjeljujte admin ulogu preko `user_metadata` ili frontend forme.
8. Storage bucket `apartment-photos` stvara migracija. Fotografije su javno čitljive jer ih prikazuje javna stranica; upload, izmjenu i brisanje dopušta samo admin RLS politika.
9. Nakon lokalnog pokretanja aplikacije otvorite `http://localhost:5173/admin` i prijavite se kreiranim admin računom.
10. Zamijenite razvojne apartmane/cijene stvarnim podacima i dodajte fotografije u Storage. Početne cijene u migraciji su samo demo sadržaj, nisu tržišna preporuka.

## 2. Lokalni razvoj i objava

```sh
npm install
npm run dev
npm run build
```

Za Vercel/Netlify dodajte iste dvije `VITE_SUPABASE_*` varijable u postavke projekta. `.env.local` ne smije se committati. Build komanda je `npm run build`, izlazni direktorij `dist`.

## 3. Stripe (kad budete spremni naplaćivati)

1. Kreirajte Stripe račun i dovršite verifikaciju poslovanja/isplate.
2. Počnite u test modu. API ključeve uzmite iz Stripe Dashboarda; tajni ključ spremite u Supabase Edge Function secrets, nikad u `.env` s `VITE_` prefiksom.
3. Implementirajte Edge Function za izradu Checkout Sessiona. Iznos uzmite iz baze/RPC-a, ne iz browsera.
4. Konfigurirajte webhook prema Edge Functionu i provjerite Stripe potpis (`STRIPE_WEBHOOK_SECRET` kao secret).
5. Potvrdu rezervacije radite samo nakon provjerenog webhook događaja. Testirajte dupli webhook, neuspjelo plaćanje, povrat novca i akontaciju.

## 4. E-mailovi (Resend)

1. Kreirajte Resend račun, dodajte domenu i dovršite DNS verifikaciju.
2. Napravite API key i pohranite ga kao Supabase Edge Function secret (`RESEND_API_KEY`).
3. E-mail gostu/adminu šaljite iz Edge Functiona nakon upisa/izmjene rezervacije. Ne pozivajte Resend API iz Reacta.
4. Dodajte SPF/DKIM prema uputama Resenda i provjerite delivery logove prije produkcije.

## 5. Airbnb i Booking.com kalendari

1. U svakom kanalu pronađite izvoz iCal kalendara te kopirajte privatni feed URL.
2. Privatni URL tretirajte kao lozinku. Ne spremajte ga u javne tablice ili frontend.
3. iCal uvoz/izvoz i periodički refresh još treba izgraditi server-side; iCal nije trenutna sinkronizacija. Zadržite zaštitu od dvostrukih termina u bazi, a prije povezivanja aktivirajte službene channel-manager/API opcije ako su vam dostupne.

## Što još treba dogovoriti

- Potvrdite jezike: početno su postavljeni hrvatski, engleski i njemački.
- Pošaljite podatke za stvarne apartmane: naziv/opis na tri jezika, lokacija, kapacitet, sadržaji, pravila, osnovne i sezonske cijene te fotografije.
- Dogovorite valutu, boravišnu pristojbu, minimalni boravak, check-in/check-out sat, otkazivanje i iznos akontacije.
- Kreirajte Supabase projekt i unesite public URL/key lokalno u `.env.local`. Tajne ključeve nemojte dijeliti u razgovoru.

## Trenutačni opseg

U ovoj početnoj verziji rade javni popis i pretraga apartmana, HR/EN/DE sučelje, dohvat detalja/slika/cijena iz Supabasea, kalendarski odabir datuma, izračun sezonske cijene za prikaz i sigurno slanje zahtjeva kroz Postgres RPC. RPC ponovno provjerava kapacitet, minimalni boravak, zauzetost i cijenu unutar baze, dopušta smjenu gostiju na isti dan i radi serijalizirano po apartmanu. Rezervacije su privatne za javnost i vidljive samo administratorima.

Admin sučelje za uređivanje sadržaja i ručno potvrđivanje/odbijanje upita je implementirano. Nakon primjene migracije `20261201170000_pending_until_decision.sql`, novi upit ostaje `pending` bez vremenskog ograničenja i zauzima termin dok ga administrator ne potvrdi ili odbije. Već istekli upiti ne aktiviraju se ponovno. Gostujući e-mailovi, Stripe plaćanja i iCal sinkronizacija još su sljedeće faze.
