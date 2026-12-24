import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import { EDU, EDU_SHADOW } from "../educationTheme";

export function PtaBackLink({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={styles.backLink}>
      <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
      <Text style={styles.backLinkText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function PtaCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PtaSectionHeader({
  icon,
  title,
  iconColor = EDU.primary,
  titleColor = EDU.onSurface,
  action,
}: {
  icon: string;
  title: string;
  iconColor?: string;
  titleColor?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeaderColumn}>
      <View style={styles.sectionTitleRow}>
        <MaterialIcons name={icon as never} size={19} color={iconColor} />
        <Text style={[styles.sectionTitle, { color: titleColor }]}>{title}</Text>
      </View>
      {action ? <View style={styles.sectionAction}>{action}</View> : null}
    </View>
  );
}

export function PtaActionPill({
  label,
  icon = "add",
  onPress,
  tone = "primary",
  disabled,
}: {
  label: string;
  icon?: string;
  onPress: () => void;
  tone?: "primary" | "tertiary" | "neutral";
  disabled?: boolean;
}) {
  const palette =
    tone === "tertiary"
      ? { bg: "rgba(86,93,95,0.1)", fg: EDU.tertiary }
      : tone === "neutral"
        ? { bg: EDU.surfaceContainer, fg: EDU.onSurface }
        : { bg: "rgba(0,104,87,0.1)", fg: EDU.primary };
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionPill,
        { backgroundColor: palette.bg },
        disabled && { opacity: 0.55 },
      ]}
    >
      <MaterialIcons name={icon as never} size={15} color={palette.fg} />
      <Text style={[styles.actionPillText, { color: palette.fg }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function PtaBadge({
  label,
  colors,
  tiny,
}: {
  label: string;
  colors: { backgroundColor: string; color: string };
  tiny?: boolean;
}) {
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: colors.backgroundColor },
        tiny && styles.badgeTiny,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          { color: colors.color },
          tiny && { fontSize: 9 },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function PtaEmpty({
  icon,
  title,
  message,
  italic,
}: {
  icon?: string;
  title?: string;
  message: string;
  italic?: boolean;
}) {
  return (
    <View style={styles.empty}>
      {icon ? <MaterialIcons name={icon as never} size={30} color={EDU.outline} /> : null}
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      <Text style={[styles.emptyMessage, italic && { fontStyle: "italic" }]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginBottom: 12,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  card: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 14,
    ...EDU_SHADOW,
  },
  sectionHeaderColumn: { gap: 8, marginBottom: 12 },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  sectionAction: { alignSelf: "flex-start" },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  actionPillText: { fontSize: 12, fontWeight: "600" },
  badge: {
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: "flex-start",
  },
  badgeTiny: { paddingHorizontal: 6, paddingVertical: 1.5 },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  empty: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 10 },
  emptyTitle: {
    marginTop: 6,
    fontSize: 14.5,
    fontWeight: "700",
    color: EDU.onSurface,
    textAlign: "center",
  },
  emptyMessage: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
    textAlign: "center",
  },
});
