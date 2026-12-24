import { getInitials, resolveMediaUrl } from "@/lib/media";
import React, { useState } from "react";
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";

export function Avatar({
  src,
  name,
  fallback,
  size = 34,
  backgroundColor = "#d1fae5",
  color = "#1a7a5e",
  fontSize,
  style,
}: {
  src?: string | null;
  name?: string | null;
  /** Optional initials override matching the web Avatar's `fallback` prop. */
  fallback?: string | null;
  size?: number;
  backgroundColor?: string;
  color?: string;
  /** Optional initials size override; defaults to a size-relative value. */
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const resolved = resolveMediaUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(resolved) && failedSrc === resolved;

  const containerStyle = [
    styles.base,
    {
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor,
    },
    style,
  ];

  if (!resolved || failed) {
    return (
      <View style={containerStyle}>
        <Text
          style={[
            styles.initials,
            { fontSize: fontSize ?? Math.max(10, Math.round(size * 0.36)), color },
          ]}
        >
          {fallback || getInitials(name)}
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: resolved }}
      style={containerStyle as StyleProp<ImageStyle>}
      onError={() => setFailedSrc(resolved)}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  initials: { fontWeight: "800" },
});
