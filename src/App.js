import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getApartments, getApartmentAvailability, requestBooking } from "./lib/apartments.js";
import { isArrivalUnavailable, isDepartureUnavailable } from "./lib/availability.js";
import { getSiteSettings } from "./lib/siteSettings.js";
import { openStreetMapEmbedUrl } from "./lib/contact.js";
import { animateScrollTo } from "./lib/scroll.js";
import { isSupabaseConfigured } from "./lib/supabase.js";
import { defaultSiteSettings, getTranslation, mergeSiteSettings } from "./i18n.js";
import PhotoLightbox from "./PhotoLightbox.js";

const formatMoney = (amount, language) =>
  new Intl.NumberFormat(language === "hr" ? "hr-HR" : language === "de" ? "de-DE" : "en-GB", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(amount);

const localized = (value, language) => value?.[language] || value?.hr || "";
const dateAsUtc = (date) => new Date(`${date}T00:00:00Z`);
const todayIso = () => new Date().toISOString().slice(0, 10);
const addUtcDays = (date, days) => {
  const result = dateAsUtc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
};
const monthStart = (date) => `${date.slice(0, 7)}-01`;
const moveMonth = (date, offset) => {
  const result = dateAsUtc(date);
  result.setUTCMonth(result.getUTCMonth() + offset, 1);
  return result.toISOString().slice(0, 10);
};
const formatDate = (date, language, options = { day: "numeric", month: "short", year: "numeric" }) =>
  new Intl.DateTimeFormat(language === "hr" ? "hr-HR" : language === "de" ? "de-DE" : "en-GB", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));

function App() {
  const [language, setLanguage] = useState("hr");
  const [apartments, setApartments] = useState([]);
  const [siteSettings, setSiteSettings] = useState(defaultSiteSettings);
  const [siteSettingsError, setSiteSettingsError] = useState("");
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");
  const [guestFilter, setGuestFilter] = useState("");
  const [selectedApartment, setSelectedApartment] = useState(null);
  const [photoIndex, setPhotoIndex] = useState(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [datePickerOpen, setDatePickerOpen] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(monthStart(todayIso()));
  const [guestCount, setGuestCount] = useState(2);
  const [bookingStatus, setBookingStatus] = useState("idle");
  const [availability, setAvailability] = useState({ bookings: [], blockedDates: [] });
  const [availabilityStatus, setAvailabilityStatus] = useState("idle");
  const headerRef = useRef(null);
  const pendingSectionRef = useRef(null);
  const cancelScrollRef = useRef(null);
  const t = getTranslation(language, siteSettings.translations);
  const brandName = siteSettings.brand_name.replace(/\.$/, "");
  const mapEmbedUrl = openStreetMapEmbedUrl(siteSettings.contact_latitude, siteSettings.contact_longitude);
  const phoneLink = siteSettings.contact_phone.replace(/[^\d+]/g, "");

  const updateScrollProgress = () => {
    const header = headerRef.current;
    if (!header) return;
    const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollableHeight > 0 ? Math.max(0, Math.min(1, window.scrollY / scrollableHeight)) : 0;
    header.style.setProperty("--scroll-progress", String(progress));
  };

  const animateTo = (top) => {
    cancelScrollRef.current?.();
    cancelScrollRef.current = animateScrollTo(top, updateScrollProgress);
  };

  const scrollToSection = (section) => {
    const headerHeight = headerRef.current?.offsetHeight ?? 0;
    animateTo(window.scrollY + section.getBoundingClientRect().top - headerHeight - 12);
  };

  useEffect(() => {
    let active = true;
    getApartments().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setErrorMessage(error.message);
        setStatus(isSupabaseConfigured ? "error" : "configuration");
      } else {
        setApartments(data ?? []);
        setStatus("ready");
      }
    }).catch((error) => {
      if (!active) return;
      setErrorMessage(error.message);
      setStatus("error");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getSiteSettings().then(({ data, error }) => {
      if (!active) return;
      if (error) setSiteSettingsError(error.message);
      else if (data) setSiteSettings(mergeSiteSettings(data));
    }).catch((error) => {
      if (active) setSiteSettingsError(error.message);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!siteSettings.active_languages.includes(language)) {
      setLanguage(siteSettings.active_languages[0] ?? "hr");
    }
  }, [language, siteSettings.active_languages]);

  useEffect(() => {
    document.title = `${brandName} — ${t.navStay}`;
    document.documentElement.lang = language;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t.intro);
  }, [brandName, language, t.intro, t.navStay]);

  useLayoutEffect(() => {
    if (!selectedApartment && pendingSectionRef.current) {
      const section = document.getElementById(pendingSectionRef.current);
      if (section) scrollToSection(section);
      pendingSectionRef.current = null;
    }
  }, [selectedApartment]);

  useEffect(() => {
    let frame = null;
    const updateHeader = () => {
      frame = null;
      updateScrollProgress();
    };
    const scheduleUpdate = () => {
      if (frame === null) frame = requestAnimationFrame(updateHeader);
    };
    updateHeader();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [selectedApartment, status]);

  useEffect(() => {
    const cancelAnimation = () => cancelScrollRef.current?.();
    const cancelOnKey = (event) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) cancelAnimation();
    };
    window.addEventListener("wheel", cancelAnimation, { passive: true });
    window.addEventListener("touchstart", cancelAnimation, { passive: true });
    window.addEventListener("keydown", cancelOnKey);
    return () => {
      cancelAnimation();
      window.removeEventListener("wheel", cancelAnimation);
      window.removeEventListener("touchstart", cancelAnimation);
      window.removeEventListener("keydown", cancelOnKey);
    };
  }, []);

  useEffect(() => {
    if (!selectedApartment) {
      setAvailability({ bookings: [], blockedDates: [] });
      setAvailabilityStatus("idle");
      return;
    }

    let active = true;
    const from = todayIso();
    const to = addUtcDays(from, 366);
    setAvailabilityStatus("loading");
    setAvailability({ bookings: [], blockedDates: [] });
    getApartmentAvailability(selectedApartment.id, from, to)
      .then((result) => {
        if (active) {
          setAvailability(result);
          setAvailabilityStatus("ready");
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(error.message);
          setAvailabilityStatus("error");
        }
      });
    return () => { active = false; };
  }, [selectedApartment]);

  const visibleApartments = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase(language);
    return apartments.filter((apartment) => {
      const searchable = [
        apartment.name?.[language],
        apartment.name?.hr,
        localized(apartment.location, language),
        apartment.description?.[language],
      ].filter(Boolean).join(" ").toLocaleLowerCase(language);
      return searchable.includes(normalized) && (!guestFilter || apartment.capacity >= Number(guestFilter));
    });
  }, [apartments, guestFilter, language, search]);

  const selectedPhoto = selectedApartment?.photos?.find((photo) => photo.is_cover) ?? selectedApartment?.photos?.[0];
  const numberOfNights = checkIn && checkOut && checkOut > checkIn
    ? Math.round((dateAsUtc(checkOut) - dateAsUtc(checkIn)) / 86400000)
    : 0;

  const isStayAvailable = numberOfNights > 0
    && availabilityStatus === "ready"
    && !isDepartureUnavailable(checkIn, checkOut, availability);

  const stayPrice = useMemo(() => {
    if (!selectedApartment || !numberOfNights || !isStayAvailable || availabilityStatus !== "ready") return null;
    let total = 0;
    for (let index = 0; index < numberOfNights; index += 1) {
      const day = addUtcDays(checkIn, index);
      const seasonal = selectedApartment.seasonal_prices?.find((price) => price.start_date <= day && price.end_date > day);
      total += Number(seasonal?.nightly_price ?? selectedApartment.base_price);
    }
    return total;
  }, [availabilityStatus, checkIn, checkOut, isStayAvailable, numberOfNights, selectedApartment]);

  const today = todayIso();
  const maxCalendarDate = addUtcDays(today, 365);
  const firstAllowedMonth = monthStart(today);
  const lastAllowedMonth = monthStart(maxCalendarDate);
  const monthDate = dateAsUtc(calendarMonth);
  const monthYear = monthDate.getUTCFullYear();
  const monthIndex = monthDate.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(monthYear, monthIndex + 1, 0)).getUTCDate();
  const weekdayOffset = (new Date(Date.UTC(monthYear, monthIndex, 1)).getUTCDay() + 6) % 7;
  const calendarCellCount = Math.ceil((weekdayOffset + daysInMonth) / 7) * 7;
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) =>
    addUtcDays(calendarMonth, index - weekdayOffset),
  );
  const monthLabel = new Intl.DateTimeFormat(
    language === "hr" ? "hr-HR" : language === "de" ? "de-DE" : "en-GB",
    { month: "long", year: "numeric", timeZone: "UTC" },
  ).format(monthDate);
  const canGoToPreviousMonth = calendarMonth > firstAllowedMonth;
  const canGoToNextMonth = calendarMonth < lastAllowedMonth;

  const isCalendarDateDisabled = (date) => {
    if (availabilityStatus !== "ready" || date < today || date > maxCalendarDate) return true;
    if (datePickerOpen === "checkin") return isArrivalUnavailable(date, availability);
    return isDepartureUnavailable(checkIn, date, availability);
  };

  const openDatePicker = (kind) => {
    const picker = kind === "checkout" && !checkIn ? "checkin" : kind;
    if (datePickerOpen === picker) {
      setDatePickerOpen(null);
      return;
    }
    const selectedDate = picker === "checkout" ? checkIn || checkOut : checkIn;
    setCalendarMonth(monthStart(selectedDate || today));
    setDatePickerOpen(picker);
  };

  const chooseCalendarDate = (date) => {
    setBookingStatus("idle");
    setErrorMessage("");
    if (datePickerOpen === "checkin") {
      setCheckIn(date);
      setCheckOut("");
      setCalendarMonth(monthStart(date));
      setDatePickerOpen("checkout");
    } else {
      setCheckOut(date);
      setDatePickerOpen(null);
    }
  };

  const openApartment = (apartment) => {
    setSelectedApartment(apartment);
    setCheckIn("");
    setCheckOut("");
    setDatePickerOpen(null);
    setCalendarMonth(monthStart(todayIso()));
    setBookingStatus("idle");
    setAvailability({ bookings: [], blockedDates: [] });
    setAvailabilityStatus("loading");
    setGuestCount(Math.min(2, apartment.capacity));
    animateTo(0);
  };

  const submitBooking = async (event) => {
    event.preventDefault();
    setBookingStatus("submitting");
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      await requestBooking({
        apartmentId: selectedApartment.id,
        checkIn,
        checkOut,
        guestName: formData.get("guestName").trim(),
        guestEmail: formData.get("guestEmail").trim(),
        guestPhone: formData.get("guestPhone").trim(),
        guestMessage: formData.get("guestMessage").trim(),
        guestCount: Number(guestCount),
      });
      setBookingStatus("success");
      form.reset();
    } catch (error) {
      setErrorMessage(error.message);
      setBookingStatus("error");
    }
  };

  const returnToListing = () => {
    pendingSectionRef.current = null;
    setPhotoIndex(null);
    setSelectedApartment(null);
    setDatePickerOpen(null);
    setBookingStatus("idle");
    animateTo(0);
  };

  const navigateToSection = (event, id) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (window.location.hash !== `#${id}`) window.history.pushState(null, "", `#${id}`);
    const section = document.getElementById(id);
    if (section) {
      scrollToSection(section);
    } else if (selectedApartment) {
      pendingSectionRef.current = id;
      setPhotoIndex(null);
      setSelectedApartment(null);
      setDatePickerOpen(null);
      setBookingStatus("idle");
    }
  };

  return (
    <div className="site-shell container-fluid px-0">
      <header ref={headerRef} className="site-header navbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); returnToListing(); }}>
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>{brandName}<span className="brand-dot">.</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#apartmani" onClick={(event) => navigateToSection(event, "apartmani")}>{t.navStay}</a>
          <a href="#o-nama" onClick={(event) => navigateToSection(event, "o-nama")}>{t.navAbout}</a>
          <a href="#kontakt" onClick={(event) => navigateToSection(event, "kontakt")}>{t.navContact}</a>
        </nav>
        <div className="header-actions">
          <label className="language-picker" aria-label="Odabir jezika">
            <span>◎</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              {siteSettings.active_languages.map((activeLanguage) => (
                <option key={activeLanguage} value={activeLanguage}>{activeLanguage.toUpperCase()}</option>
              ))}
            </select>
            <span className="language-chevron">⌄</span>
          </label>
        </div>
      </header>
      {siteSettingsError && <div className="alert alert-warning site-settings-warning" role="status">Postavke sadržaja nisu učitane: {siteSettingsError}</div>}

      {selectedApartment ? (
        <main className="detail-page">
          <button className="back-link" onClick={returnToListing}>← {t.back}</button>
          <div className="detail-layout">
            <section className="detail-main">
              <div className={`detail-photo ${!selectedPhoto ? "photo-placeholder" : ""}`}>
                {selectedPhoto
                  ? <button type="button" className="detail-photo-button" onClick={() => setPhotoIndex(selectedApartment.photos.indexOf(selectedPhoto))} aria-label={`${t.openPhoto}: ${localized(selectedPhoto.alt, language) || localized(selectedApartment.name, language)}`}><img src={selectedPhoto.url} alt={localized(selectedPhoto.alt, language) || localized(selectedApartment.name, language)} /></button>
                  : <span>✳</span>}
                <span className="photo-tag">✦ &nbsp; {t.guestLove}</span>
              </div>
              <div className="detail-heading">
                <div><p className="eyebrow">{localized(selectedApartment.location, language)}</p><h1>{localized(selectedApartment.name, language)}</h1></div>
                <div className="detail-price">{t.from} <strong>{formatMoney(selectedApartment.base_price, language)}</strong>{t.perNight}</div>
              </div>
              <div className="detail-facts">
                <span>⌂ &nbsp;{selectedApartment.capacity} {t.guestsLabel}</span>
                <span>▤ &nbsp;{selectedApartment.bedrooms} {t.bedrooms}</span>
                <span>◷ &nbsp;{selectedApartment.bathrooms} {t.bathrooms}</span>
              </div>
              <p className="detail-description">{localized(selectedApartment.description, language)}</p>
              <div className="amenities">
                <h2>{t.amenity}</h2>
                <div>{(selectedApartment.amenities?.[language] ?? selectedApartment.amenities?.hr ?? []).map((amenity) => <span key={amenity}>{amenity}</span>)}</div>
              </div>
              {selectedApartment.photos?.length > 1 && (
                <div className="photo-gallery">
                  {selectedApartment.photos.map((photo, index) => photo.id !== selectedPhoto?.id && (
                    <button type="button" className="gallery-photo-button" key={photo.id} onClick={() => setPhotoIndex(index)} aria-label={`${t.openPhoto}: ${localized(photo.alt, language) || localized(selectedApartment.name, language)}`}>
                      <img src={photo.url} alt={localized(photo.alt, language) || localized(selectedApartment.name, language)} />
                    </button>
                  ))}
                </div>
              )}
            </section>
            <aside className="booking-card card shadow-sm">
              <p className="eyebrow">{t.dates}</p>
              <div className="date-picker-wrap">
                <div className="date-fields">
                  <button type="button" className={`date-choice form-control ${datePickerOpen === "checkin" ? "is-open" : ""}`} onClick={() => openDatePicker("checkin")} aria-expanded={datePickerOpen === "checkin"}>
                    <span>{t.checkIn}</span><strong>{checkIn ? formatDate(checkIn, language) : t.selectDate}</strong><i>▦</i>
                  </button>
                  <button type="button" className={`date-choice form-control ${datePickerOpen === "checkout" ? "is-open" : ""}`} onClick={() => openDatePicker("checkout")} aria-expanded={datePickerOpen === "checkout"}>
                    <span>{t.checkOut}</span><strong>{checkOut ? formatDate(checkOut, language) : t.selectDate}</strong><i>▦</i>
                  </button>
                </div>
                {datePickerOpen && (
                  <div className="availability-calendar card shadow-lg">
                    <div className="calendar-heading">
                      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!canGoToPreviousMonth} onClick={() => setCalendarMonth(moveMonth(calendarMonth, -1))} aria-label={t.previousMonth}>‹</button>
                      <strong>{monthLabel}</strong>
                      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!canGoToNextMonth} onClick={() => setCalendarMonth(moveMonth(calendarMonth, 1))} aria-label={t.nextMonth}>›</button>
                    </div>
                    {availabilityStatus === "loading" && <p className="calendar-status">{t.availabilityLoading}</p>}
                    {availabilityStatus === "error" && <p className="calendar-status calendar-error">{t.availabilityError} {errorMessage}</p>}
                    <div className="calendar-grid calendar-weekdays">
                      {t.weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
                    </div>
                    <div className="calendar-grid calendar-days">
                      {calendarDays.map((date) => {
                        const inMonth = date.slice(0, 7) === calendarMonth.slice(0, 7);
                        const disabled = !inMonth || isCalendarDateDisabled(date);
                        const occupied = disabled && availabilityStatus === "ready"
                          && date >= today && date <= maxCalendarDate
                          && (datePickerOpen === "checkin"
                            ? isArrivalUnavailable(date, availability)
                            : isDepartureUnavailable(checkIn, date, availability));
                        const selected = date === checkIn || date === checkOut;
                        const inStay = checkIn && checkOut && date > checkIn && date < checkOut;
                        return (
                          <button
                            type="button"
                            key={date}
                            className={`calendar-day btn ${selected ? "selected" : ""} ${occupied ? "occupied" : ""} ${inStay ? "in-stay" : ""} ${!inMonth ? "outside-month" : ""}`}
                            disabled={disabled}
                            aria-label={`${formatDate(date, language)}${disabled ? ` — ${t.unavailable}` : ` — ${t.available}`}`}
                            aria-pressed={selected}
                            onClick={() => chooseCalendarDate(date)}
                          >
                            {Number(date.slice(-2))}
                          </button>
                        );
                      })}
                    </div>
                    <div className="calendar-legend"><span><i className="legend-open" />{t.available}</span><span><i className="legend-occupied" />{t.unavailable}</span></div>
                  </div>
                )}
              </div>
              <label className="guest-count-label">{t.guestCount}
                <select className="form-select" value={guestCount} onChange={(event) => setGuestCount(event.target.value)}>
                  {Array.from({ length: selectedApartment.capacity }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
              </label>
              {availabilityStatus === "error" && <p className="form-error">{t.availabilityError} {errorMessage}</p>}
              {availabilityStatus === "ready" && numberOfNights > 0 && !isStayAvailable && <p className="form-error">{t.noAvailability}</p>}
              {stayPrice !== null ? (
                <div className="price-summary">
                  <span>{numberOfNights} {t.nights} · {t.nightPriceNote}</span>
                  <strong>{t.total} <b>{formatMoney(stayPrice, language)}</b></strong>
                </div>
              ) : <p className="price-hint">{t.chooseDates}</p>}
              {bookingStatus === "success" ? (
                <div className="success-message" role="status">✓ {t.bookingSuccess}</div>
              ) : (
                <form className="booking-form" onSubmit={submitBooking}>
                  <label>{t.guestName}<input className="form-control" name="guestName" autoComplete="name" required maxLength="120" /></label>
                  <label>{t.guestEmail}<input className="form-control" name="guestEmail" type="email" autoComplete="email" required maxLength="254" /></label>
                  <label>{t.guestPhone}<input className="form-control" name="guestPhone" type="tel" autoComplete="tel" maxLength="40" /></label>
                  <label>{t.message}<textarea className="form-control" name="guestMessage" rows="2" maxLength="1000" /></label>
                  {bookingStatus === "error" && <p className="form-error" role="alert">{t.bookingError} {errorMessage}</p>}
                  <button className="submit-button btn btn-success" type="submit" disabled={!isStayAvailable || stayPrice === null || bookingStatus === "submitting"}>
                    {bookingStatus === "submitting" ? "…" : t.requestBooking} <span>→</span>
                  </button>
                  <small>{t.guestNote}</small>
                </form>
              )}
            </aside>
          </div>
        </main>
      ) : (
        <main>
          <section className="hero">
            <div className="hero-photo" aria-hidden="true" />
            <div className="hero-content">
              <span className="eyebrow hero-eyebrow"><span /> {t.label}</span>
              <h1>{t.titleBefore}<br /><em>{t.titleAccent}</em></h1>
              <p>{t.intro}</p>
              <a className="hero-link" href="#apartmani" onClick={(event) => navigateToSection(event, "apartmani")}>{t.search} <span>↓</span></a>
            </div>
            <div className="hero-caption"><span>{t.heroCoordinates}</span><i /> {t.heroCaption}</div>
            <span className="hero-index">01 <i /> 03</span>
          </section>

          <section className="listing-section" id="apartmani">
            <div className="listing-topline">
              <div><span className="eyebrow">01 — {t.navStay.toUpperCase()}</span><h2>{t.availableStays}<span>.</span></h2><p>{t.staysIntro}</p></div>
              <span className="listing-count">{String(visibleApartments.length).padStart(2, "0")} &nbsp; {t.apartmentCount}</span>
            </div>
            <form className="search-bar" onSubmit={(event) => event.preventDefault()}>
              <label className="search-destination"><span className="field-icon">⌖</span><span>{t.location}<input className="form-control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.searchPlaceholder} /></span></label>
              <span className="search-divider" />
              <label className="search-guests"><span className="field-icon">♙</span><span>{t.guests}<select className="form-select" value={guestFilter} onChange={(event) => setGuestFilter(event.target.value)}><option value="">{t.anyGuests}</option><option value="2">2+ {t.guestsPlus}</option><option value="4">4+ {t.guestsPlus}</option><option value="6">6+ {t.guestsPlus}</option></select></span></label>
              <button type="submit" className="search-button btn btn-success">{t.search} <span>↗</span></button>
            </form>

            {status === "loading" && <div className="state-message">{t.loading}</div>}
            {status === "configuration" && <div className="state-message setup-message"><strong>{t.configuration}</strong><span>Upute za povezivanje nalaze se u README-u. {errorMessage}</span></div>}
            {status === "error" && <div className="state-message error-message">{t.loadError} {errorMessage}</div>}
            {status === "ready" && visibleApartments.length === 0 && <div className="state-message">{t.noStays}</div>}
            {status === "ready" && visibleApartments.length > 0 && (
              <>
                <div className="apartment-grid">
                  {visibleApartments.map((apartment, index) => {
                    const cover = apartment.photos.find((photo) => photo.is_cover) ?? apartment.photos[0];
                    return (
                      <article className="apartment-card card" key={apartment.id}>
                        <button className={`apartment-image ${!cover ? `apartment-image-fallback fallback-${index % 3}` : ""}`} onClick={() => openApartment(apartment)} aria-label={`${t.details}: ${localized(apartment.name, language)}`}>
                          {cover ? <img src={cover.url} alt={localized(cover.alt, language) || localized(apartment.name, language)} loading="lazy" /> : <span className="fallback-sun" />}
                          <span className="image-number">0{index + 1} <i /> 0{visibleApartments.length}</span>
                        </button>
                        <div className="apartment-card-content">
                          <div className="card-location"><span>⌖</span> {localized(apartment.location, language)}</div>
                          <div className="card-title-row"><h3>{localized(apartment.name, language)}</h3></div>
                          <p className="card-description">{localized(apartment.description, language)}</p>
                          <div className="card-meta"><span>{apartment.capacity} {t.guestsLabel}</span><i /> <span>{apartment.bedrooms} {t.bedrooms}</span><a href="#detalji" onClick={(event) => { event.preventDefault(); openApartment(apartment); }}>{t.details} <span>↗</span></a></div>
                          <div className="card-price"><span>{t.from} <strong>{formatMoney(apartment.base_price, language)}</strong> {t.perNight}</span><button aria-label={`${t.details}: ${localized(apartment.name, language)}`} onClick={() => openApartment(apartment)}>→</button></div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {search && <button className="clear-search" onClick={() => { setSearch(""); setGuestFilter(""); }}>{t.clearSearch}</button>}
              </>
            )}
          </section>

          <section className="about-strip" id="o-nama">
            <span className="eyebrow">{t.aboutKicker}</span>
            <p>{t.aboutLine1}<br /><em>{t.aboutLine2}</em></p>
          </section>
        </main>
      )}

      <section className={`contact-section ${mapEmbedUrl ? "has-map" : ""}`} id="kontakt" aria-labelledby="contact-title">
        <div className="contact-heading">
          <span className="eyebrow">{brandName}</span>
          <h2 id="contact-title">{t.navContact}</h2>
        </div>
        <div className="contact-details">
          <div className="contact-item">
            <span>{t.contactEmail}</span>
            <a href={`mailto:${siteSettings.contact_email}`}>{siteSettings.contact_email}</a>
          </div>
          {siteSettings.contact_phone && (
            <div className="contact-item">
              <span>{t.contactPhone}</span>
              {/\d/.test(phoneLink) ? <a href={`tel:${phoneLink}`}>{siteSettings.contact_phone}</a> : <strong>{siteSettings.contact_phone}</strong>}
            </div>
          )}
          {siteSettings.contact_address && (
            <div className="contact-item">
              <span>{t.contactAddress}</span>
              <strong className="contact-address">{siteSettings.contact_address}</strong>
            </div>
          )}
        </div>
        {mapEmbedUrl ? (
          <div className="contact-map">
            <iframe src={mapEmbedUrl} title={t.contactMapTitle} loading="lazy" referrerPolicy="no-referrer" aria-hidden="true" tabIndex="-1" />
            <div className="contact-map-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></div>
          </div>
        ) : null}
      </section>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#" onClick={(event) => { event.preventDefault(); returnToListing(); }}><span className="brand-mark"><span /></span><span>{brandName}<span className="brand-dot">.</span></span></a>
        <span>{t.footer}</span>
        <span>© {new Date().getFullYear()} {brandName}. {t.footerRights} · Developed by Nenad Kežić</span>
      </footer>
      {selectedApartment && photoIndex !== null && (
        <PhotoLightbox photos={selectedApartment.photos} index={photoIndex} onIndexChange={setPhotoIndex} onClose={() => setPhotoIndex(null)} language={language} apartmentName={localized(selectedApartment.name, language)} t={t} />
      )}
    </div>
  );
}

export default App;
