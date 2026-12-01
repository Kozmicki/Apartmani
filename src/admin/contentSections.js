export const contentSections = [
  {
    title: "Navigacija",
    description: "Poveznice u zaglavlju stranice.",
    fields: [
      ["navStay", "Smještaj"], ["navAbout", "O nama"], ["navContact", "Kontakt"],
    ],
  },
  {
    title: "Kontakt",
    description: "Oznake kontaktnih podataka i poveznice na kartu.",
    fields: [
      ["contactEmail", "E-mail"], ["contactPhone", "Telefon"], ["contactAddress", "Adresa"],
      ["contactCoordinates", "Koordinate"], ["contactMap", "Poveznica na Google Maps"],
      ["contactMapTitle", "Naziv karte"], ["contactMapUnavailable", "Karta nije dostupna"],
    ],
  },
  {
    title: "Naslovnica",
    description: "Glavni naslov, uvod i oznake na vrhu stranice.",
    fields: [
      ["label", "Natpis iznad naslova"], ["titleBefore", "Prvi dio naslova"],
      ["titleAccent", "Istaknuti dio naslova"], ["intro", "Uvodni tekst"],
      ["heroCoordinates", "Koordinate"], ["heroCaption", "Natpis uz koordinate"],
      ["guestLove", "Oznaka za goste"],
    ],
  },
  {
    title: "Pretraživanje i apartmani",
    description: "Pretraga, kartice i detalji apartmana.",
    fields: [
      ["availableStays", "Naslov popisa apartmana"], ["staysIntro", "Uvod u popis apartmana"],
      ["apartmentCount", "Oznaka broja apartmana"], ["searchPlaceholder", "Primjer pojma za pretragu"],
      ["location", "Lokacija"], ["guests", "Gosti u pretrazi"],
      ["anyGuests", "Bilo koji broj gostiju"], ["guestsPlus", "Oznaka broja gostiju u filtru"],
      ["search", "Gumb za pretraživanje"], ["searchResults", "Naslov rezultata pretrage"],
      ["clearSearch", "Poništavanje pretrage"], ["guestsLabel", "Oznaka gostiju na kartici"],
      ["bedrooms", "Spavaće sobe"], ["bathrooms", "Kupaonice"], ["amenity", "Sadržaji"],
      ["details", "Gumb za detalje"], ["back", "Povratak na popis"],
      ["from", "Cijena: od"], ["perNight", "Cijena: po noći"],
    ],
  },
  {
    title: "Galerija fotografija",
    description: "Nazivi kontrola za pregled fotografija.",
    fields: [
      ["openPhoto", "Otvaranje fotografije"], ["photoGallery", "Naslov galerije"],
      ["closeGallery", "Zatvaranje galerije"], ["previousPhoto", "Prethodna fotografija"],
      ["nextPhoto", "Sljedeća fotografija"],
    ],
  },
  {
    title: "Kalendar i dostupnost",
    description: "Odabir datuma, kalendar i poruke o dostupnosti.",
    fields: [
      ["dates", "Naslov odabira datuma"], ["checkIn", "Dolazak"], ["checkOut", "Odlazak"],
      ["selectDate", "Poziv na odabir datuma"], ["previousMonth", "Prethodni mjesec"],
      ["nextMonth", "Sljedeći mjesec"], ["weekdays", "Kratice dana u tjednu"],
      ["available", "Dostupan termin"], ["unavailable", "Nedostupan termin"],
      ["availabilityLoading", "Provjera dostupnosti"], ["availabilityError", "Pogreška dostupnosti"],
      ["noAvailability", "Odabrani datumi nisu dostupni"],
    ],
  },
  {
    title: "Obrazac i cijena rezervacije",
    description: "Podaci gosta, izračun cijene i potvrda upita.",
    fields: [
      ["guestName", "Ime gosta"], ["guestEmail", "E-mail gosta"], ["guestPhone", "Telefon gosta"],
      ["guestCount", "Broj gostiju"], ["message", "Poruka domaćinu"],
      ["requestBooking", "Gumb za slanje upita"], ["guestNote", "Napomena o potvrdi rezervacije"],
      ["total", "Ukupna cijena"], ["nights", "Broj noćenja"],
      ["nightPriceNote", "Napomena o sezonskim cijenama"], ["chooseDates", "Uputa za izračun cijene"],
      ["bookingSuccess", "Uspješno poslan upit"], ["bookingError", "Pogreška pri slanju upita"],
    ],
  },
  {
    title: "O nama i podnožje",
    description: "Tekst o domaćinu i tekstovi u podnožju stranice.",
    fields: [
      ["aboutKicker", "Natpis iznad teksta"], ["aboutLine1", "Prvi redak"],
      ["aboutLine2", "Istaknuti redak"], ["footer", "Kratki tekst u podnožju"],
      ["footerRights", "Prava pridržana"],
    ],
  },
  {
    title: "Poruke o učitavanju",
    description: "Poruke koje se prikazuju dok se apartmani učitavaju ili nisu dostupni.",
    fields: [
      ["loading", "Učitavanje apartmana"], ["noStays", "Nema dostupnih apartmana"],
      ["loadError", "Pogreška pri učitavanju"], ["configuration", "Supabase nije povezan"],
    ],
  },
];
