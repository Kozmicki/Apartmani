import { isSupabaseConfigured, supabase } from "./supabase.js";

export async function getSiteSettings() {
  if (!isSupabaseConfigured) return { data: null, error: null };

  const { data, error } = await supabase
    .from("site_settings")
    .select("id, brand_name, contact_email, contact_phone, contact_address, contact_latitude, contact_longitude, active_languages, translations")
    .eq("id", 1)
    .maybeSingle();

  return { data, error };
}
