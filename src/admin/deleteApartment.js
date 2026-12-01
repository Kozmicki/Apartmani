export async function deleteApartment(supabase, apartmentId) {
  const { data: photos, error: photosError } = await supabase.from("apartment_photos")
    .select("storage_path").eq("apartment_id", apartmentId);
  if (photosError) return { deleted: false, error: `Fotografije nisu učitane: ${photosError.message}` };

  const { data: apartment, error: deleteError } = await supabase.from("apartments")
    .delete().eq("id", apartmentId).select("id").maybeSingle();
  if (deleteError) {
    return {
      deleted: false,
      error: deleteError.code === "23503"
        ? "Apartman ima povezane rezervacije i ne može se obrisati. Isključite opciju „Objavljen” kako biste ga sakrili."
        : `Apartman nije obrisan: ${deleteError.message}`,
    };
  }
  if (!apartment) return { deleted: false, error: "Apartman nije pronađen ili nemate ovlasti za brisanje." };

  const paths = photos.map((photo) => photo.storage_path);
  if (paths.length > 0) {
    try {
      const { error: storageError } = await supabase.storage.from("apartment-photos").remove(paths);
      if (storageError) throw storageError;
    } catch (storageError) {
      return {
        deleted: true,
        error: `Apartman je obrisan, ali fotografije nisu uklonjene iz Storagea: ${storageError.message}. Putanje: ${paths.join(", ")}`,
      };
    }
  }
  return { deleted: true, error: null };
}
