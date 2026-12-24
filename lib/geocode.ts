// Small reverse-geocoding helper, ported from the web app (Nominatim + cache).

const cache = new Map<string, string | null>();

const cacheKey = (lat: number, lng: number) =>
  `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;

/**
 * Resolves a coordinate pair to a display address.
 * Returns `null` when the lookup fails so callers can show coordinates only.
 */
export async function reverseGeocode(
  lat?: number | string | null,
  lng?: number | string | null,
): Promise<string | null> {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const key = cacheKey(latitude, longitude);
  if (cache.has(key)) return cache.get(key) ?? null;

  try {
    const params = new URLSearchParams({
      format: "json",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "18",
      addressdetails: "1",
      "accept-language": "en",
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { headers: { Accept: "application/json" } },
    );

    if (!response.ok) throw new Error(`Reverse geocode failed (${response.status})`);
    const data = await response.json();
    const address: string | null = data?.display_name || null;
    cache.set(key, address);
    return address;
  } catch (error) {
    console.warn("Reverse geocode failed:", error);
    cache.set(key, null);
    return null;
  }
}
