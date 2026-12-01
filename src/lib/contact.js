export function parseCoordinates(latitude, longitude) {
  const lat = String(latitude ?? "").trim();
  const lng = String(longitude ?? "").trim();
  if (!lat && !lng) return { latitude: null, longitude: null, error: null };
  if (!lat || !lng) return { latitude: null, longitude: null, error: "pair" };

  const latitudeValue = Number(lat);
  const longitudeValue = Number(lng);
  if (!Number.isFinite(latitudeValue) || !Number.isFinite(longitudeValue)
    || latitudeValue < -90 || latitudeValue > 90 || longitudeValue < -180 || longitudeValue > 180) {
    return { latitude: null, longitude: null, error: "range" };
  }
  return { latitude: latitudeValue, longitude: longitudeValue, error: null };
}

export function googleMapsUrl(latitude, longitude) {
  const coordinates = parseCoordinates(latitude, longitude);
  if (coordinates.error || coordinates.latitude === null) return null;
  const query = encodeURIComponent(`${coordinates.latitude},${coordinates.longitude}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function openStreetMapEmbedUrl(latitude, longitude) {
  const coordinates = parseCoordinates(latitude, longitude);
  if (coordinates.error || coordinates.latitude === null || Math.abs(coordinates.latitude) > 85.05112878) return null;

  const { latitude: lat, longitude: lng } = coordinates;
  const bounds = [
    Math.max(-180, lng - 0.05),
    Math.max(-85.05112878, lat - 0.05),
    Math.min(180, lng + 0.05),
    Math.min(85.05112878, lat + 0.05),
  ];
  const params = new URLSearchParams({
    bbox: bounds.map((value) => Number(value.toFixed(8))).join(","),
    layer: "mapnik",
    marker: `${lat},${lng}`,
  });
  return `https://www.openstreetmap.org/export/embed.html?${params}`;
}
