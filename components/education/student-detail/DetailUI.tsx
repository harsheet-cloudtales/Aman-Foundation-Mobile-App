import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { EDU, EDU_SHADOW } from "../educationTheme";

export interface DetailField {
  label: string;
  value?: string | number | null;
  fullWidth?: boolean;
}

/** White card with the web detail page's section title + Material icon. */
export function DetailCard({
  title,
  icon,
  right,
  children,
  style,
  titleStyle,
}: {
  title?: string;
  icon?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            {icon ? (
              <MaterialIcons name={icon as never} size={20} color={EDU.primary} />
            ) : null}
            <Text style={[styles.cardTitle, titleStyle]}>{title}</Text>
          </View>
          {right ? <View style={styles.cardHeaderRight}>{right}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/**
 * Two-column responsive field grid. On a phone each row contains two fields,
 * keeping long info cards compact without the web version's one-item-per-row
 * whitespace; an odd final item spans the full width.
 */
export function DetailFieldGrid({
  fields,
  columns = 2,
  capitalizeValues = false,
}: {
  fields: DetailField[];
  columns?: 2 | 3;
  capitalizeValues?: boolean;
}) {
  const rows: DetailField[][] = [];
  if (columns === 3) {
    for (let index = 0; index < fields.length; index += 3) {
      rows.push(fields.slice(index, index + 3));
    }
  } else {
    for (let index = 0; index < fields.length; index += 2) {
      rows.push(fields.slice(index, index + 2));
    }
  }

  return (
    <View style={{ gap: 12 }}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.fieldRow}>
          {row.map((field) => (
            <View
              key={field.label}
              style={[
                styles.fieldCell,
                field.fullWidth || row.length === 1 ? styles.fieldCellFull : null,
              ]}
            >
              <Text style={styles.fieldLabel}>{field.label}</Text>
              <Text
                style={[
                  styles.fieldValue,
                  capitalizeValues ? { textTransform: "capitalize" } : null,
                ]}
              >
                {field.value === null ||
                field.value === undefined ||
                field.value === ""
                  ? "—"
                  : field.value}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Pill({
  label,
  backgroundColor,
  color,
  style,
  textStyle,
}: {
  label: string;
  backgroundColor: string;
  color: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[styles.pill, { backgroundColor }, style]}>
      <Text style={[styles.pillText, { color }, textStyle]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function DetailActionButton({
  title,
  icon,
  onPress,
  variant = "surface",
  disabled = false,
  flex = true,
}: {
  title: string;
  icon?: string;
  onPress: () => void;
  variant?: "surface" | "primary" | "danger" | "softPrimary";
  disabled?: boolean;
  flex?: boolean;
}) {
  const palette =
    variant === "primary"
      ? { bg: EDU.primary, fg: "#ffffff", border: EDU.primary }
      : variant === "danger"
        ? {
            bg: EDU.errorContainer,
            fg: EDU.onErrorContainer,
            border: "rgba(186,26,26,0.2)",
          }
        : variant === "softPrimary"
          ? {
              bg: "rgba(0,104,87,0.08)",
              fg: EDU.primary,
              border: "rgba(0,104,87,0.12)",
            }
          : {
              bg: EDU.surfaceContainer,
              fg: EDU.onSurface,
              border: "rgba(188,202,196,0.25)",
            };

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionButton,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          flex: flex ? 1 : 0,
        },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon ? <MaterialIcons name={icon as never} size={16} color={palette.fg} /> : null}
      <Text style={[styles.actionButtonText, { color: palette.fg }]} numberOfLines={1}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export const detailStyles = StyleSheet.create({
  muted: { color: EDU.onSurfaceVariant },
  emptyText: {
    textAlign: "center",
    paddingVertical: 16,
    paddingHorizontal: 8,
    fontSize: 12,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 24,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    ...EDU_SHADOW,
  },
  cardHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
    minWidth: 140,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: EDU.onSurface,
    flexShrink: 1,
  },
  cardHeaderRight: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  fieldRow: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  fieldCell: { flex: 1, minWidth: 0 },
  fieldCellFull: { flexBasis: "100%" },
  fieldLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  fieldValue: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  pillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  actionButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    flexShrink: 1,
  },
});
