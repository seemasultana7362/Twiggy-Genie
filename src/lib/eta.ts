export const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  "new delhi": { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCenter(city: string): { lat: number; lng: number } {
  const key = (city || "bengaluru").trim().toLowerCase();
  return CITY_CENTERS[key] ?? CITY_CENTERS.bengaluru;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateEtaMinutes(params: {
  prepMins: number;
  restaurantLat: number;
  restaurantLng: number;
  userLat?: number | null;
  userLng?: number | null;
  city: string;
}): number {
  const fallback = getCityCenter(params.city);
  const uLat =
    typeof params.userLat === "number" && Number.isFinite(params.userLat)
      ? params.userLat
      : fallback.lat;
  const uLng =
    typeof params.userLng === "number" && Number.isFinite(params.userLng)
      ? params.userLng
      : fallback.lng;

  const distKm = haversineKm(
    params.restaurantLat,
    params.restaurantLng,
    uLat,
    uLng
  );
  // Clamp unreasonable cross-city distance if user coords are stale
  const effectiveDistKm = Math.min(distKm, 25);
  const travelMins = (effectiveDistKm / 18) * 60;
  const eta = Math.round((params.prepMins || 20) + travelMins + 5);
  return Math.max(15, eta);
}
