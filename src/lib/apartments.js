import { isSupabaseConfigured, supabase } from "./supabase.js";

export async function getApartments() {
  if (!isSupabaseConfigured) {
    return { data: [], error: new Error("Supabase nije konfiguriran. Dodajte VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY u .env.local.") };
  }

  const { data, error } = await supabase
    .from("apartments")
    .select("*, apartment_photos(id, storage_path, alt, sort_order, is_cover), seasonal_prices(id, start_date, end_date, nightly_price, min_nights)")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) return { data: null, error };

  const apartments = data.map((apartment) => ({
    ...apartment,
    photos: (apartment.apartment_photos ?? [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((photo) => ({
        ...photo,
        url: supabase.storage.from("apartment-photos").getPublicUrl(photo.storage_path).data.publicUrl,
      })),
  }));

  return { data: apartments, error: null };
}

export async function getApartmentAvailability(apartmentId, from, to) {
  if (!isSupabaseConfigured) throw new Error("Supabase nije konfiguriran.");

  const { data, error } = await supabase.rpc("get_apartment_availability", {
    p_apartment_id: apartmentId,
    p_from: from,
    p_to: to,
  });

  if (error) throw error;

  return {
    bookings: data?.bookings ?? [],
    blockedDates: data?.blocked_dates ?? [],
  };
}

export async function requestBooking({
  apartmentId,
  checkIn,
  checkOut,
  guestName,
  guestEmail,
  guestPhone,
  guestMessage,
  guestCount,
}) {
  if (!isSupabaseConfigured) throw new Error("Supabase nije konfiguriran.");

  const { data, error } = await supabase.rpc("create_booking_request", {
    p_apartment_id: apartmentId,
    p_check_in: checkIn,
    p_check_out: checkOut,
    p_guest_name: guestName,
    p_guest_email: guestEmail,
    p_guest_phone: guestPhone || null,
    p_guest_message: guestMessage || null,
    p_guest_count: guestCount,
  });

  if (error) throw error;
  return data;
}
