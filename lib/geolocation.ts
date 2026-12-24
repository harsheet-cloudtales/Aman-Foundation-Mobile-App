// Geolocation helpers for attendance, using expo-location on device.

import * as Location from "expo-location";

export const APPROXIMATE_ACCURACY_METERS = 500;
export const REQUIRED_ACCURACY_METERS = 500;

export interface AttendancePosition {
  lat: number;
  lng: number;
  accuracy: number;
}

export function hasAccuracy(value?: number | string | null): boolean {
  return (
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value))
  );
}

export function isApproximateAccuracy(accuracy?: number | string | null) {
  return hasAccuracy(accuracy) && Number(accuracy) > APPROXIMATE_ACCURACY_METERS;
}

export function isPreciseAccuracy(accuracy?: number | string | null) {
  return (
    hasAccuracy(accuracy) &&
    Number(accuracy) >= 0 &&
    Number(accuracy) <= REQUIRED_ACCURACY_METERS
  );
}

/** Human-readable coordinate label, e.g. `28.59827, 77.34032 · ±24 m`. */
export function formatCoordinates(
  lat?: number | string | null,
  lng?: number | string | null,
  accuracy?: number | string | null,
): string {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";

  const coords = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  if (!hasAccuracy(accuracy)) return coords;
  return `${coords} · ±${Math.round(Number(accuracy))} m`;
}

export type GeoError = "denied" | "timeout" | "unavailable" | "unsupported";

/**
 * Collects the most accurate position available within `timeoutMs`.
 */
export function getBestPosition({
  timeoutMs = 12000,
  desiredAccuracy = 50,
}: {
  timeoutMs?: number;
  desiredAccuracy?: number;
} = {}): Promise<{
  position: AttendancePosition | null;
  error: GeoError | null;
}> {
  return new Promise(async (resolve) => {
    let permission: Location.LocationPermissionResponse;
    try {
      permission = await Location.requestForegroundPermissionsAsync();
    } catch {
      resolve({ position: null, error: "unsupported" });
      return;
    }

    if (permission.status !== "granted") {
      resolve({ position: null, error: "denied" });
      return;
    }

    let best: AttendancePosition | null = null;
    let settled = false;
    let subscription: Location.LocationSubscription | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (error: GeoError | null = null) => {
      if (settled) return;
      settled = true;
      subscription?.remove();
      if (timer) clearTimeout(timer);
      resolve({ position: best, error: best ? null : error });
    };

    const onPosition = (location: Location.LocationObject) => {
      const candidate: AttendancePosition = {
        lat: Number(location.coords.latitude),
        lng: Number(location.coords.longitude),
        accuracy: Number(location.coords.accuracy ?? 9999),
      };
      if (!Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lng)) {
        return;
      }
      if (!best || candidate.accuracy < best.accuracy) best = candidate;
      if (candidate.accuracy <= desiredAccuracy) finish();
    };

    try {
      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 0,
        },
        onPosition,
      );
      timer = setTimeout(() => finish(best ? null : "timeout"), timeoutMs);
    } catch {
      finish("unavailable");
    }
  });
}
