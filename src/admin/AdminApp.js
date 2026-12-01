import { useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabase.js";
import { getSiteSettings } from "../lib/siteSettings.js";
import { parseCoordinates } from "../lib/contact.js";
import { defaultSiteSettings, mergeSiteSettings, supportedLanguages } from "../i18n.js";
import { contentSections } from "./contentSections.js";
import { deleteApartment } from "./deleteApartment.js";
import { updateApartmentName } from "./apartmentSlug.js";

const languages = supportedLanguages;
const languageNames = { hr: "Hrvatski", en: "English", de: "Deutsch", sk: "Slovenčina", cs: "Čeština", pl: "Polski", fr: "Français" };
const localizedDraft = (value) => Object.fromEntries(languages.map((language) => [language, value?.[language] ?? ""]));
const emptyDraft = () => ({
  slug: "",
  name: localizedDraft(),
  description: localizedDraft(),
  location: localizedDraft(),
  amenities: localizedDraft(),
  capacity: "2",
  bedrooms: "1",
  bathrooms: "1",
  base_price: "",
  active: true,
});

function draftFromApartment(apartment) {
  return {
    slug: apartment.slug,
    name: localizedDraft(apartment.name),
    description: localizedDraft(apartment.description),
    location: localizedDraft(apartment.location),
    amenities: Object.fromEntries(languages.map((language) => [
      language,
      (apartment.amenities?.[language] ?? []).join(", "),
    ])),
    capacity: String(apartment.capacity),
    bedrooms: String(apartment.bedrooms),
    bathrooms: String(apartment.bathrooms),
    base_price: String(apartment.base_price),
    active: apartment.active,
  };
}

function apartmentPayload(draft) {
  return {
    slug: draft.slug.trim().toLowerCase(),
    name: Object.fromEntries(languages.map((language) => [language, draft.name[language].trim()])),
    description: Object.fromEntries(languages.map((language) => [language, draft.description[language].trim()])),
    location: Object.fromEntries(languages.map((language) => [language, draft.location[language].trim()])),
    amenities: Object.fromEntries(languages.map((language) => [
      language,
      draft.amenities[language].split(",").map((item) => item.trim()).filter(Boolean),
    ])),
    capacity: Number(draft.capacity),
    bedrooms: Number(draft.bedrooms),
    bathrooms: Number(draft.bathrooms),
    base_price: Number(draft.base_price),
    active: draft.active,
  };
}

function contentDraftFrom(settings) {
  const merged = mergeSiteSettings(settings);
  return {
    id: 1,
    brand_name: merged.brand_name,
    contact_email: merged.contact_email,
    contact_phone: merged.contact_phone,
    contact_address: merged.contact_address,
    contact_latitude: merged.contact_latitude == null ? "" : String(merged.contact_latitude),
    contact_longitude: merged.contact_longitude == null ? "" : String(merged.contact_longitude),
    active_languages: [...merged.active_languages],
    translations: Object.fromEntries(languages.map((language) => [
      language,
      Object.fromEntries(Object.entries(merged.translations[language]).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(", ") : String(value),
      ])),
    ])),
  };
}

function contentPayload(draft) {
  const coordinates = parseCoordinates(draft.contact_latitude, draft.contact_longitude);
  return {
    id: 1,
    brand_name: draft.brand_name.trim(),
    contact_email: draft.contact_email.trim(),
    contact_phone: draft.contact_phone.trim(),
    contact_address: draft.contact_address.trim(),
    contact_latitude: coordinates.latitude,
    contact_longitude: coordinates.longitude,
    active_languages: draft.active_languages,
    translations: Object.fromEntries(languages.map((language) => [
      language,
      Object.fromEntries(Object.entries(draft.translations[language]).map(([key, value]) => [
        key,
        key === "weekdays" ? value.split(",").map((day) => day.trim()).filter(Boolean) : value.trim(),
      ])),
    ])),
  };
}

function AdminApp() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [tab, setTab] = useState("bookings");
  const [contentLanguage, setContentLanguage] = useState("hr");
  const [apartments, setApartments] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [contentDraft, setContentDraft] = useState(() => contentDraftFrom(defaultSiteSettings));
  const [publicBrand, setPublicBrand] = useState(defaultSiteSettings.brand_name);
  const [brandError, setBrandError] = useState("");
  const publicBrandLoaded = useRef(false);
  const [selectedApartmentId, setSelectedApartmentId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [isNewApartment, setIsNewApartment] = useState(false);
  const [seasonalDraft, setSeasonalDraft] = useState({ start_date: "", end_date: "", nightly_price: "", min_nights: "1" });
  const [blockedDraft, setBlockedDraft] = useState({ start_date: "", end_date: "", reason: "" });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isAdmin = session?.user?.app_metadata?.role === "admin";
  const selectedApartment = apartments.find((apartment) => apartment.id === selectedApartmentId);
  const siteBrand = contentDraft.brand_name.trim() || defaultSiteSettings.brand_name;

  useEffect(() => {
    let active = true;
    getSiteSettings().then(({ data, error: settingsError }) => {
      if (!active || publicBrandLoaded.current) return;
      if (settingsError) setBrandError(settingsError.message);
      else if (data) setPublicBrand(data.brand_name);
    }).catch((settingsError) => {
      if (active && !publicBrandLoaded.current) setBrandError(settingsError.message);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return undefined;
    }

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      setSession(data?.session ?? null);
      setAuthLoading(false);
    }).catch((sessionError) => {
      setError(sessionError.message);
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setError("");
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadData = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [apartmentsResult, bookingsResult, settingsResult] = await Promise.all([
        supabase.from("apartments")
          .select("*, apartment_photos(id, storage_path, alt, sort_order, is_cover), seasonal_prices(id, start_date, end_date, nightly_price, min_nights), blocked_dates(id, start_date, end_date, reason)")
          .order("created_at", { ascending: false }),
        supabase.from("bookings")
          .select("*, apartments(name, slug)")
          .order("created_at", { ascending: false }),
        getSiteSettings(),
      ]);

      if (apartmentsResult.error || bookingsResult.error || settingsResult.error) {
        setError(apartmentsResult.error?.message ?? bookingsResult.error?.message ?? settingsResult.error?.message ?? "Podaci nisu učitani.");
        return;
      }

      const loadedApartments = (apartmentsResult.data ?? []).map((apartment) => ({
        ...apartment,
        apartment_photos: (apartment.apartment_photos ?? []).map((photo) => ({
          ...photo,
          url: supabase.storage.from("apartment-photos").getPublicUrl(photo.storage_path).data.publicUrl,
        })),
      }));
      setApartments(loadedApartments);
      setBookings(bookingsResult.data ?? []);
      setContentDraft(contentDraftFrom(settingsResult.data ?? defaultSiteSettings));
      setPublicBrand(mergeSiteSettings(settingsResult.data).brand_name);
      setBrandError("");
      publicBrandLoaded.current = true;
      setSelectedApartmentId((current) => current && loadedApartments.some((item) => item.id === current)
        ? current
        : loadedApartments[0]?.id ?? null);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin, loadData]);

  const signIn = async (event) => {
    event.preventDefault();
    setLoginLoading(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setLoginLoading(false);
    if (signInError) setError(signInError.message);
  };

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else {
      setSession(null);
      setNotice("");
    }
  };

  const saveApartment = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = apartmentPayload(draft);
    const result = isNewApartment
      ? await supabase.from("apartments").insert(payload).select("id").single()
      : await supabase.from("apartments").update(payload).eq("id", selectedApartmentId).select("id").single();

    if (result.error) {
      setError(result.error.message);
      setBusy(false);
      return;
    }
    await loadData();
    setSelectedApartmentId(result.data.id);
    setIsNewApartment(false);
    setNotice("Apartman je spremljen.");
    setBusy(false);
  };

  const saveContent = async (event) => {
    event.preventDefault();
    if (contentDraft.active_languages.length === 0) {
      setError("Odaberite barem jedan aktivan jezik.");
      return;
    }
    const coordinates = parseCoordinates(contentDraft.contact_latitude, contentDraft.contact_longitude);
    if (coordinates.error) {
      setError(coordinates.error === "pair"
        ? "Unesite obje koordinate ili ostavite oba polja prazna."
        : "Geografska širina mora biti između -90 i 90, a dužina između -180 i 180.");
      return;
    }

    setBusy(true);
    setError("");
    const { error: saveError } = await supabase.from("site_settings")
      .upsert(contentPayload(contentDraft), { onConflict: "id" });
    if (saveError) {
      setError(saveError.message);
      setBusy(false);
      return;
    }
    setPublicBrand(contentDraft.brand_name.trim());
    publicBrandLoaded.current = true;
    setBrandError("");
    setNotice("Sadržaj i jezici su spremljeni.");
    await loadData();
    setBusy(false);
  };

  const updateContentTranslation = (key, value) => {
    setContentDraft((current) => ({
      ...current,
      translations: {
        ...current.translations,
        [contentLanguage]: { ...current.translations[contentLanguage], [key]: value },
      },
    }));
  };

  const toggleContentLanguage = (language) => {
    setContentDraft((current) => ({
      ...current,
      active_languages: current.active_languages.includes(language)
        ? current.active_languages.filter((item) => item !== language)
        : [...current.active_languages, language],
    }));
  };

  const beginNewApartment = () => {
    setIsNewApartment(true);
    setSelectedApartmentId(null);
    setDraft(emptyDraft());
    setTab("apartments");
    setNotice("");
    setError("");
  };

  const selectApartment = (apartment) => {
    setSelectedApartmentId(apartment.id);
    setDraft(draftFromApartment(apartment));
    setIsNewApartment(false);
    setNotice("");
    setError("");
  };

  const changeLocalized = (field, language, value) => {
    setDraft((current) => field === "name"
      ? updateApartmentName(current, language, value, apartments, selectedApartmentId)
      : { ...current, [field]: { ...current[field], [language]: value } });
  };

  const updateBooking = async (booking, status) => {
    setBusy(true);
    setError("");
    const { data: updatedBooking, error: updateError } = await supabase.from("bookings")
      .update({ status, expires_at: null })
      .eq("id", booking.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (updateError) setError(updateError.message);
    else if (!updatedBooking) {
      await loadData();
      setError("Ovaj upit više nije na čekanju. Podaci su osvježeni.");
    }
    else {
      setNotice(status === "confirmed" ? "Rezervacija je potvrđena." : "Upit je odbijen.");
      await loadData();
    }
    setBusy(false);
  };

  const deleteBooking = async (booking) => {
    if (!window.confirm(`Trajno obrisati rezervaciju za ${booking.guest_name} (${booking.check_in} – ${booking.check_out})? Obrisat će se i povijest rezervacije, a termin će se osloboditi ako nije zauzet drugim zapisom. Ovu radnju nije moguće poništiti.`)) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data: deleted, error: deleteError } = await supabase.from("bookings")
        .delete()
        .eq("id", booking.id)
        .eq("status", booking.status)
        .select("id")
        .maybeSingle();
      if (deleteError) {
        setError(`Rezervacija nije obrisana: ${deleteError.message}`);
      } else if (!deleted) {
        await loadData();
        setError("Rezervacija je promijenjena, ne postoji ili nemate ovlasti za brisanje. Provjerite osvježeni popis.");
      } else {
        await loadData();
        setNotice("Rezervacija je trajno obrisana.");
      }
    } catch (deleteError) {
      setError(`Brisanje nije dovršeno: ${deleteError.message}. Osvježite popis i provjerite stanje rezervacije.`);
    } finally {
      setBusy(false);
    }
  };

  const addSeasonalPrice = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: insertError } = await supabase.from("seasonal_prices").insert({
      apartment_id: selectedApartmentId,
      ...seasonalDraft,
      nightly_price: Number(seasonalDraft.nightly_price),
      min_nights: Number(seasonalDraft.min_nights),
    });
    if (insertError) setError(insertError.message);
    else {
      setSeasonalDraft({ start_date: "", end_date: "", nightly_price: "", min_nights: "1" });
      setNotice("Sezonska cijena je dodana.");
      await loadData();
    }
    setBusy(false);
  };

  const addBlockedDates = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: insertError } = await supabase.from("blocked_dates").insert({
      apartment_id: selectedApartmentId,
      ...blockedDraft,
    });
    if (insertError) setError(insertError.message);
    else {
      setBlockedDraft({ start_date: "", end_date: "", reason: "" });
      setNotice("Termin je blokiran.");
      await loadData();
    }
    setBusy(false);
  };

  const deleteRow = async (table, id, label) => {
    if (!window.confirm(`Želite li obrisati: ${label}?`)) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await supabase.from(table).delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else {
      setNotice("Stavka je obrisana.");
      await loadData();
    }
    setBusy(false);
  };

  const removeApartment = async () => {
    if (!selectedApartment || busy) return;
    const name = selectedApartment.name?.hr ?? selectedApartment.slug;
    if (!window.confirm(`Trajno obrisati apartman "${name}"? Obrisat će se i njegove fotografije, sezonske cijene i blokirani termini. Apartmani s rezervacijama ne mogu se obrisati.`)) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await deleteApartment(supabase, selectedApartment.id);
      if (result.deleted) {
        const nextApartment = apartments.find((apartment) => apartment.id !== selectedApartment.id);
        setSelectedApartmentId(nextApartment?.id ?? null);
        setDraft(nextApartment ? draftFromApartment(nextApartment) : emptyDraft());
        await loadData();
        if (!result.error) setNotice("Apartman je obrisan.");
      }
      if (result.error) setError(result.error);
    } catch (deleteError) {
      setError(`Brisanje nije dovršeno: ${deleteError.message}. Osvježite podatke i provjerite stanje apartmana i fotografija.`);
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedApartmentId) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Odaberite JPG, PNG ili WebP fotografiju do 10 MB.");
      return;
    }

    setBusy(true);
    setError("");
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-");
    const storagePath = `${selectedApartmentId}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("apartment-photos")
      .upload(storagePath, file, { cacheControl: "3600", upsert: false });

    if (uploadError) {
      setError(uploadError.message);
      setBusy(false);
      return;
    }

    const { error: photoError } = await supabase.from("apartment_photos").insert({
      apartment_id: selectedApartmentId,
      storage_path: storagePath,
      alt: { hr: file.name, en: file.name, de: file.name },
      sort_order: selectedApartment?.apartment_photos?.length ?? 0,
      is_cover: (selectedApartment?.apartment_photos?.length ?? 0) === 0,
    });

    if (photoError) {
      const { error: cleanupError } = await supabase.storage.from("apartment-photos").remove([storagePath]);
      setError(cleanupError
        ? `${photoError.message} Fotografija je ostala u Storageu: ${cleanupError.message}`
        : photoError.message);
    } else {
      setNotice("Fotografija je dodana.");
      await loadData();
    }
    setBusy(false);
  };

  const setCoverPhoto = async (photo) => {
    setBusy(true);
    setError("");
    const { error: clearError } = await supabase.from("apartment_photos")
      .update({ is_cover: false }).eq("apartment_id", selectedApartmentId);
    if (clearError) {
      setError(clearError.message);
      setBusy(false);
      return;
    }
    const { error: coverError } = await supabase.from("apartment_photos")
      .update({ is_cover: true }).eq("id", photo.id);
    if (coverError) setError(coverError.message);
    else {
      setNotice("Naslovna fotografija je promijenjena.");
      await loadData();
    }
    setBusy(false);
  };

  const deletePhoto = async (photo) => {
    if (!window.confirm("Obrisati ovu fotografiju?")) return;
    setBusy(true);
    setError("");
    const nextCover = photo.is_cover
      ? selectedApartment?.apartment_photos.find((item) => item.id !== photo.id)
      : null;
    const { error: metadataError } = await supabase.from("apartment_photos").delete().eq("id", photo.id);
    if (metadataError) {
      setError(metadataError.message);
      setBusy(false);
      return;
    }
    let followUpError = null;
    if (nextCover) {
      const { error: coverError } = await supabase.from("apartment_photos")
        .update({ is_cover: true }).eq("id", nextCover.id);
      if (coverError) followUpError = coverError;
    }
    const { error: storageError } = await supabase.storage.from("apartment-photos").remove([photo.storage_path]);
    if (followUpError || storageError) {
      setError([
        followUpError && `Naslovna fotografija nije ažurirana: ${followUpError.message}`,
        storageError && `Datoteka nije obrisana iz Storagea: ${storageError.message}`,
      ].filter(Boolean).join(" "));
    } else setNotice("Fotografija je obrisana.");
    await loadData();
    setBusy(false);
  };

  if (!isSupabaseConfigured) {
    return <AdminShell brandName={publicBrand}><AdminMessage brandName={publicBrand} title="Povežite Supabase">Unesite Project URL i javni ključ u <code>.env.local</code>, pa ponovno pokrenite Vite.</AdminMessage></AdminShell>;
  }
  if (authLoading) return <AdminShell brandName={publicBrand}><AdminMessage brandName={publicBrand} title="Učitavanje">Provjera sesije…</AdminMessage></AdminShell>;
  if (!session) {
    return (
      <AdminShell brandName={publicBrand}>
        <form className="admin-login card" onSubmit={signIn}>
          <a className="admin-brand" href="/">{publicBrand}<span>.</span><small>ADMIN</small></a>
          <p className="admin-kicker">DOBRO DOŠLI NATRAG</p>
          <h1>Prijava u administraciju</h1>
          <p className="admin-muted">Prijavite se administratorskim računom svog Supabase projekta.</p>
          {error && <div className="admin-alert error" role="alert">{error}</div>}
          {brandError && <div className="admin-alert error" role="alert">Naziv aplikacije nije učitan: {brandError}</div>}
          <label>E-mail<input className="form-control" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Lozinka<input className="form-control" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button className="admin-primary btn btn-success" type="submit" disabled={loginLoading}>{loginLoading ? "Prijava…" : "Prijavi se"} <span>→</span></button>
          <a className="admin-back-link" href="/">← Natrag na stranicu</a>
        </form>
      </AdminShell>
    );
  }
  if (!isAdmin) {
    return (
      <AdminShell brandName={publicBrand}>
        <AdminMessage brandName={publicBrand} title="Nemate administratorske ovlasti">
          Račun <strong>{session.user.email}</strong> nema <code>app_metadata.role = "admin"</code>.
          <button className="admin-secondary btn btn-outline-success" onClick={signOut}>Odjavi se</button>
        </AdminMessage>
        {error && <div className="admin-alert error">{error}</div>}
        {brandError && <div className="admin-alert error" role="alert">Naziv aplikacije nije učitan: {brandError}</div>}
      </AdminShell>
    );
  }

  return (
    <AdminShell brandName={siteBrand}>
      <header className="admin-topbar">
        <a className="admin-brand" href="/">{siteBrand}<span>.</span><small>ADMIN</small></a>
        <div className="admin-user"><span>{session.user.email}</span><button className="admin-secondary btn btn-outline-success" onClick={signOut}>Odjava</button></div>
      </header>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="admin-kicker">RADNI PROSTOR</p>
          <button className={tab === "bookings" ? "selected" : ""} onClick={() => setTab("bookings")}><span>▤</span> Rezervacije <b>{bookings.filter((booking) => booking.status === "pending").length}</b></button>
          <button className={tab === "apartments" ? "selected" : ""} onClick={() => setTab("apartments")}><span>⌂</span> Apartmani <b>{apartments.length}</b></button>
          <button className={tab === "content" ? "selected" : ""} onClick={() => setTab("content")}><span>文</span> Sadržaj i jezici</button>
        </aside>

        <main className="admin-main">
          <div className="admin-heading">
            <div><p className="admin-kicker">{siteBrand.toUpperCase()} / ADMIN</p><h1>{tab === "bookings" ? "Rezervacije" : tab === "apartments" ? "Apartmani" : "Sadržaj i jezici"}</h1><p className="admin-muted">{tab === "bookings" ? "Pregledajte upite i upravljajte statusom rezervacija." : tab === "apartments" ? "Uređujte sadržaj, cijene, fotografije i dostupnost." : "Uredite tekstove stranice i odaberite aktivne jezike."}</p></div>
            {tab === "apartments" && <button className="admin-primary compact" onClick={beginNewApartment} disabled={busy}>＋ Novi apartman</button>}
          </div>
          {error && <div className="admin-alert error" role="alert">{error}</div>}
          {notice && <div className="admin-alert success" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {busy && <div className="admin-loading">Učitavanje ili spremanje…</div>}

          {tab === "bookings" ? (
            <section className="admin-panel card">
              <div className="admin-panel-heading"><div><h2>Upiti gostiju</h2><p>Upiti su na čekanju do potvrde ili odbijanja. Potvrda ponovno provjerava zauzetost u bazi.</p></div><button className="admin-secondary btn btn-outline-success" onClick={loadData}>Osvježi</button></div>
              {bookings.length === 0 ? <div className="admin-empty">Još nema upita za rezervaciju.</div> : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Gost</th><th>Apartman</th><th>Termin</th><th>Gosti</th><th>Iznos</th><th>Status</th><th>Akcija</th></tr></thead>
                    <tbody>{bookings.map((booking) => {
                      const expired = booking.status === "pending" && booking.expires_at && new Date(booking.expires_at) <= new Date();
                      const status = expired ? "expired" : booking.status;
                      return (
                        <tr key={booking.id}>
                          <td data-label="Gost"><strong>{booking.guest_name}</strong><a href={`mailto:${booking.guest_email}`}>{booking.guest_email}</a>{booking.guest_phone && <span>{booking.guest_phone}</span>}{booking.guest_message && <small>{booking.guest_message}</small>}</td>
                          <td data-label="Apartman">{booking.apartments?.name?.hr ?? "Apartman"}</td>
                          <td data-label="Termin">{booking.check_in}<span className="table-arrow"> → </span>{booking.check_out}</td>
                          <td data-label="Gosti">{booking.guest_count}</td>
                          <td data-label="Iznos">{new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(booking.total_price)}</td>
                          <td data-label="Status"><span className={`status-pill status-${status}`}>{status === "pending" ? "Na čekanju" : status === "confirmed" ? "Potvrđeno" : status === "rejected" ? "Odbijeno" : status === "expired" ? "Isteklo" : status}</span></td>
                          <td data-label="Akcija"><div className="row-actions">
                            {booking.status === "pending" && !expired && <><button className="approve-button" disabled={busy} onClick={() => updateBooking(booking, "confirmed")}>Potvrdi</button><button className="reject-button" disabled={busy} onClick={() => updateBooking(booking, "rejected")}>Odbij</button></>}
                            <button className="reject-button" disabled={busy} onClick={() => deleteBooking(booking)} aria-label={`Obriši rezervaciju za ${booking.guest_name}`}>Obriši</button>
                          </div></td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
              )}
            </section>
          ) : tab === "apartments" ? (
            <div className="admin-apartment-layout">
              <section className="admin-panel admin-apartment-list card">
                <div className="admin-panel-heading"><h2>Svi apartmani</h2><button className="admin-secondary btn btn-outline-success" onClick={loadData} disabled={busy}>Osvježi</button></div>
                {apartments.map((apartment) => (
                  <button key={apartment.id} className={`admin-apartment-choice ${selectedApartmentId === apartment.id && !isNewApartment ? "selected" : ""}`} onClick={() => selectApartment(apartment)} disabled={busy}>
                    <span className="choice-dot" />
                    <span><strong>{apartment.name?.hr ?? apartment.slug}</strong><small>{apartment.location?.hr} · {apartment.capacity} gostiju</small></span>
                    <i>{apartment.active ? "Aktivan" : "Skriven"}</i>
                  </button>
                ))}
                {apartments.length === 0 && <div className="admin-empty">Dodajte prvi apartman.</div>}
              </section>

              {isNewApartment || selectedApartment ? (
                <div className="admin-editor">
                  <form className="admin-panel admin-form card" onSubmit={saveApartment}>
                    <div className="admin-panel-heading"><div><h2>{isNewApartment ? "Novi apartman" : "Uredi apartman"}</h2><p>Unesite sadržaj na željenim jezicima. Za prazne prijevode prikazuje se hrvatski sadržaj.</p></div><label className="active-toggle"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft((current) => ({ ...current, active: event.target.checked }))} /> Objavljen</label></div>
                    <label className="admin-field">Slug / URL<input className="form-control" required pattern="[a-z0-9-]+" value={draft.slug} onChange={(event) => setDraft((current) => ({ ...current, slug: event.target.value }))} placeholder="apartman-uz-more" /><small>Automatski se stvara iz naziva; možete ga ručno urediti nakon promjene naziva.</small></label>
                    {languages.map((language) => (
                      <fieldset className="language-fieldset" key={language}>
                        <legend>{languageNames[language]}</legend>
                        <label className="admin-field">Naziv<input className="form-control" required={["hr", "en", "de"].includes(language)} value={draft.name[language]} onChange={(event) => changeLocalized("name", language, event.target.value)} /></label>
                        <label className="admin-field">Lokacija<input className="form-control" required={["hr", "en", "de"].includes(language)} value={draft.location[language]} onChange={(event) => changeLocalized("location", language, event.target.value)} /></label>
                        <label className="admin-field">Opis<textarea className="form-control" required={["hr", "en", "de"].includes(language)} rows="3" value={draft.description[language]} onChange={(event) => changeLocalized("description", language, event.target.value)} /></label>
                        <label className="admin-field">Sadržaji <small>Odvojite zarezima</small><input className="form-control" value={draft.amenities[language]} onChange={(event) => changeLocalized("amenities", language, event.target.value)} placeholder="Wi-Fi, balkon, klima" /></label>
                      </fieldset>
                    ))}
                    <div className="admin-form-grid">
                      <label className="admin-field">Kapacitet<input className="form-control" type="number" min="1" max="30" required value={draft.capacity} onChange={(event) => setDraft((current) => ({ ...current, capacity: event.target.value }))} /></label>
                      <label className="admin-field">Spavaće sobe<input className="form-control" type="number" min="0" required value={draft.bedrooms} onChange={(event) => setDraft((current) => ({ ...current, bedrooms: event.target.value }))} /></label>
                      <label className="admin-field">Kupaonice<input className="form-control" type="number" min="0.5" step="0.5" required value={draft.bathrooms} onChange={(event) => setDraft((current) => ({ ...current, bathrooms: event.target.value }))} /></label>
                      <label className="admin-field">Osnovna cijena / noć (€)<input className="form-control" type="number" min="0" step="0.01" required value={draft.base_price} onChange={(event) => setDraft((current) => ({ ...current, base_price: event.target.value }))} /></label>
                    </div>
                    <div className="admin-apartment-actions">
                      <button className="admin-primary btn btn-success" type="submit" disabled={busy}>Spremi apartman <span>→</span></button>
                      {!isNewApartment && <button className="admin-delete-button" type="button" onClick={removeApartment} disabled={busy}>Obriši apartman</button>}
                    </div>
                  </form>

                  {selectedApartment && <>
                    <section className="admin-panel card">
                      <div className="admin-panel-heading"><div><h2>Fotografije</h2><p>Javne fotografije, do 10 MB po datoteci.</p></div><label className="upload-button">＋ Dodaj fotografiju<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} disabled={busy} /></label></div>
                      <div className="admin-photo-grid">
                        {selectedApartment.apartment_photos.map((photo) => (
                          <div className="admin-photo" key={photo.id}><img src={photo.url} alt="" />{photo.is_cover && <span>Naslovna</span>}<div><button onClick={() => setCoverPhoto(photo)} disabled={photo.is_cover || busy}>Naslovna</button><button onClick={() => deletePhoto(photo)} disabled={busy}>Obriši</button></div></div>
                        ))}
                        {selectedApartment.apartment_photos.length === 0 && <p className="admin-empty">Još nema fotografija.</p>}
                      </div>
                    </section>
                    <section className="admin-panel card">
                      <div className="admin-panel-heading"><div><h2>Sezonske cijene</h2><p>Datumi završetka nisu uključeni u raspon.</p></div></div>
                      <form className="admin-inline-form" onSubmit={addSeasonalPrice}>
                        <label>Od<input type="date" required value={seasonalDraft.start_date} onChange={(event) => setSeasonalDraft((current) => ({ ...current, start_date: event.target.value }))} /></label>
                        <label>Do<input type="date" required value={seasonalDraft.end_date} onChange={(event) => setSeasonalDraft((current) => ({ ...current, end_date: event.target.value }))} /></label>
                        <label>€/noć<input type="number" min="0" step="0.01" required value={seasonalDraft.nightly_price} onChange={(event) => setSeasonalDraft((current) => ({ ...current, nightly_price: event.target.value }))} /></label>
                        <label>Min. noći<input type="number" min="1" required value={seasonalDraft.min_nights} onChange={(event) => setSeasonalDraft((current) => ({ ...current, min_nights: event.target.value }))} /></label>
                        <button className="admin-secondary btn btn-outline-success" disabled={busy}>Dodaj</button>
                      </form>
                      <div className="admin-row-list">{selectedApartment.seasonal_prices.map((price) => <div key={price.id}><span>{price.start_date} — {price.end_date}</span><strong>{price.nightly_price} € / noć · min. {price.min_nights}</strong><button onClick={() => deleteRow("seasonal_prices", price.id, "sezonsku cijenu")} disabled={busy}>Obriši</button></div>)}{selectedApartment.seasonal_prices.length === 0 && <p className="admin-empty">Nema sezonskih cijena.</p>}</div>
                    </section>
                    <section className="admin-panel card">
                      <div className="admin-panel-heading"><div><h2>Blokirani termini</h2><p>Datumi kada apartman nije moguće rezervirati.</p></div></div>
                      <form className="admin-inline-form" onSubmit={addBlockedDates}>
                        <label>Od<input type="date" required value={blockedDraft.start_date} onChange={(event) => setBlockedDraft((current) => ({ ...current, start_date: event.target.value }))} /></label>
                        <label>Do<input type="date" required value={blockedDraft.end_date} onChange={(event) => setBlockedDraft((current) => ({ ...current, end_date: event.target.value }))} /></label>
                        <label>Razlog<input value={blockedDraft.reason} onChange={(event) => setBlockedDraft((current) => ({ ...current, reason: event.target.value }))} /></label>
                        <button className="admin-secondary btn btn-outline-success" disabled={busy}>Blokiraj</button>
                      </form>
                      <div className="admin-row-list">{selectedApartment.blocked_dates.map((range) => <div key={range.id}><span>{range.start_date} — {range.end_date}</span><strong>{range.reason || "Blokirano"}</strong><button onClick={() => deleteRow("blocked_dates", range.id, "blokirani termin")} disabled={busy}>Ukloni</button></div>)}{selectedApartment.blocked_dates.length === 0 && <p className="admin-empty">Nema blokiranih termina.</p>}</div>
                    </section>
                  </>}
                </div>
              ) : <section className="admin-panel admin-empty">Odaberite apartman ili dodajte novi.</section>}
            </div>
          ) : (
            <SiteContentEditor
              draft={contentDraft}
              language={contentLanguage}
              onLanguageChange={setContentLanguage}
              onDraftChange={setContentDraft}
              onTranslationChange={updateContentTranslation}
              onLanguageToggle={toggleContentLanguage}
              onSubmit={saveContent}
              busy={busy}
            />
          )}
        </main>
      </div>
    </AdminShell>
  );
}

function SiteContentEditor({
  draft,
  language,
  onLanguageChange,
  onDraftChange,
  onTranslationChange,
  onLanguageToggle,
  onSubmit,
  busy,
}) {
  const longTextKeys = new Set([
    "intro", "staysIntro", "guestNote", "bookingError", "availabilityError",
    "configuration", "aboutLine1", "aboutLine2",
  ]);
  const translationsForLanguage = draft.translations[language];
  const groupedKeys = new Set(contentSections.flatMap((section) => section.fields.map(([key]) => key)));
  const otherFields = Object.keys(translationsForLanguage)
    .filter((key) => !groupedKeys.has(key))
    .map((key) => [key, key.replace(/([A-Z])/g, " $1").replace(/^./, (character) => character.toUpperCase())]);
  const sections = otherFields.length
    ? [...contentSections, { title: "Ostali tekstovi", description: "Dodatni tekstovi aplikacije.", fields: otherFields }]
    : contentSections;

  return (
    <form className="site-content-editor" onSubmit={onSubmit}>
      <section className="admin-panel card">
        <div className="admin-panel-heading">
          <div><h2>Osnovne postavke</h2><p>Naziv aplikacije i kontakt prikazuju se na javnoj stranici.</p></div>
        </div>
        <div className="content-settings-grid">
          <label className="admin-field">Naziv aplikacije / brenda
            <input className="form-control" required maxLength="60" value={draft.brand_name} onChange={(event) => onDraftChange((current) => ({ ...current, brand_name: event.target.value }))} />
            <small>Prikazuje se u zaglavlju, podnožju i naslovu stranice.</small>
          </label>
          <label className="admin-field">Kontakt e-mail
            <input className="form-control" type="email" required maxLength="254" value={draft.contact_email} onChange={(event) => onDraftChange((current) => ({ ...current, contact_email: event.target.value }))} />
          </label>
          <label className="admin-field">Kontakt telefon
            <input className="form-control" type="tel" maxLength="40" value={draft.contact_phone} onChange={(event) => onDraftChange((current) => ({ ...current, contact_phone: event.target.value }))} placeholder="+385 ..." />
          </label>
          <label className="admin-field">Adresa
            <input className="form-control" maxLength="250" value={draft.contact_address} onChange={(event) => onDraftChange((current) => ({ ...current, contact_address: event.target.value }))} />
          </label>
          <label className="admin-field">Geografska širina
            <input className="form-control" type="number" step="any" min="-90" max="90" value={draft.contact_latitude} onChange={(event) => onDraftChange((current) => ({ ...current, contact_latitude: event.target.value }))} placeholder="43.5081" />
            <small>Unesite decimalne koordinate s točkom, npr. 43.5081.</small>
          </label>
          <label className="admin-field">Geografska dužina
            <input className="form-control" type="number" step="any" min="-180" max="180" value={draft.contact_longitude} onChange={(event) => onDraftChange((current) => ({ ...current, contact_longitude: event.target.value }))} placeholder="16.4402" />
            <small>Unesite obje koordinate za prikaz karte u pozadini kontakta.</small>
          </label>
        </div>
        <div className="content-language-settings">
          <strong>Jezici vidljivi posjetiteljima</strong>
          <div className="content-language-switches">
            {languages.map((item) => (
              <label className="form-check form-switch" key={item}>
                <input className="form-check-input" type="checkbox" checked={draft.active_languages.includes(item)} onChange={() => onLanguageToggle(item)} />
                <span className="form-check-label">{languageNames[item]} <small>{item.toUpperCase()}</small></span>
              </label>
            ))}
          </div>
          <div className="content-save-row">
            <span>Ovaj gumb sprema sve promjene u sadržaju i jezicima.</span>
            <button className="admin-primary btn btn-success" type="submit" disabled={busy}>Spremi sadržaj <span>→</span></button>
          </div>
        </div>
      </section>

      <section className="admin-panel card">
        <div className="admin-panel-heading">
          <div><h2>Tekstovi aplikacije</h2><p>Odaberite jezik, otvorite željenu cjelinu i uredite tekstove.</p></div>
        </div>
        <div className="nav nav-tabs content-language-tabs" role="group" aria-label="Jezik sadržaja">
          {languages.map((item) => (
            <button type="button" className={`nav-link ${language === item ? "active" : ""}`} key={item} aria-pressed={language === item} onClick={() => onLanguageChange(item)}>
              {languageNames[item]}
            </button>
          ))}
        </div>
        <div className="content-sections">
          {sections.map((section) => (
            <details className="content-section" key={section.title}>
              <summary>
                <span><strong>{section.title}</strong><small>{section.description}</small></span>
                <span className="content-section-indicator" aria-hidden="true" />
              </summary>
              <div className="content-translation-grid">
                {section.fields.map(([key, label]) => {
                  if (!(key in translationsForLanguage)) return null;
                  const multiline = longTextKeys.has(key);
                  return (
                    <label className={`admin-field ${multiline ? "content-field-wide" : ""}`} key={key}>
                      {label}
                      {multiline
                        ? <textarea className="form-control" rows="2" value={translationsForLanguage[key]} onChange={(event) => onTranslationChange(key, event.target.value)} />
                        : <input className="form-control" value={translationsForLanguage[key]} onChange={(event) => onTranslationChange(key, event.target.value)} />}
                      {key === "weekdays" && <small>Unesite 7 kratica, odvojene zarezom, počevši od ponedjeljka.</small>}
                    </label>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
        <div className="content-save-row">
          <span>Promjene se odmah koriste na javnoj stranici nakon spremanja.</span>
          <button className="admin-primary btn btn-success" type="submit" disabled={busy}>Spremi sadržaj <span>→</span></button>
        </div>
      </section>
    </form>
  );
}

function AdminShell({ children, brandName = defaultSiteSettings.brand_name }) {
  return (
    <div className="admin-shell container-fluid px-0">
      {children}
      <footer className="admin-footer">
        © {new Date().getFullYear()} {brandName}. Sva prava pridržana. · Developed by Nenad Kežić
      </footer>
    </div>
  );
}

function AdminMessage({ title, children, brandName }) {
  return <section className="admin-message"><a className="admin-brand" href="/">{brandName}<span>.</span><small>ADMIN</small></a><h1>{title}</h1><p>{children}</p><a className="admin-back-link" href="/">← Natrag na stranicu</a></section>;
}

export default AdminApp;
