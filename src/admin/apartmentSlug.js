export function createApartmentSlug(name, existingSlugs) {
  const base = name
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!base) return "";

  const used = new Set(existingSlugs);
  let slug = base;
  let suffix = 2;
  while (used.has(slug)) slug = `${base}-${suffix++}`;
  return slug;
}

export function updateApartmentName(draft, language, value, apartments, selectedApartmentId) {
  const name = { ...draft.name, [language]: value };
  const updateSlug = language === "hr" || !draft.name.hr.trim();
  const slugSource = name.hr.trim() || name.en.trim() || name.de.trim()
    || Object.values(name).find((item) => item.trim())?.trim() || "";
  return {
    ...draft,
    name,
    ...(updateSlug
      ? { slug: createApartmentSlug(slugSource, apartments.filter((apartment) => apartment.id !== selectedApartmentId).map((apartment) => apartment.slug)) }
      : {}),
  };
}
