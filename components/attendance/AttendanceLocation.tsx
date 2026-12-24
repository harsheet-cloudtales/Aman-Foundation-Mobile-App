import { reverseGeocode } from "@/lib/geocode";
import {
  formatCoordinates,
  hasAccuracy,
  isApproximateAccuracy,
} from "@/lib/geolocation";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export function AttendanceLocation({
  lat,
  lng,
  accuracy,
  loadingLabel = "Loading location...",
}: {
  lat?: number | string | null;
  lng?: number | string | null;
  accuracy?: number | string | null;
  loadingLabel?: string;
}) {
  const hasCoordinates =
    lat !== null && lat !== undefined && lng !== null && lng !== undefined;
  const [address, setAddress] = useState<string | null>(null);
  const [loading, setLoading] = useState(hasCoordinates);

  useEffect(() => {
    if (!hasCoordinates) {
      setAddress(null);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    reverseGeocode(lat, lng)
      .then((value) => {
        if (!cancelled) setAddress(value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasCoordinates, lat, lng]);

  if (!hasCoordinates) {
    return <Text style={styles.muted}>Location not recorded</Text>;
  }

  const approximate = isApproximateAccuracy(accuracy);
  const coordinates = formatCoordinates(lat, lng, accuracy);

  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.muted}>
        {loading ? loadingLabel : address || "Address unavailable"}
      </Text>
      {coordinates ? <Text style={styles.coords}>{coordinates}</Text> : null}
      {approximate ? (
        <View style={styles.approximateBadge}>
          <Text style={styles.approximateText}>Approximate location</Text>
        </View>
      ) : null}
      {!hasAccuracy(accuracy) ? (
        <Text style={styles.noAccuracy}>Accuracy not recorded</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { fontSize: 10, color: "#64748b", lineHeight: 14 },
  coords: { fontSize: 10, color: "#94a3b8", fontWeight: "500" },
  approximateBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#fef3c7",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  approximateText: {
    fontSize: 8,
    fontWeight: "800",
    color: "#92400e",
    textTransform: "uppercase",
  },
  noAccuracy: {
    fontSize: 8,
    fontWeight: "600",
    color: "#94a3b8",
    textTransform: "uppercase",
  },
});
