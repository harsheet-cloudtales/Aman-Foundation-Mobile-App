import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  INSTITUTION_CONFIG,
  formatPincodeLabel,
  institutionLead,
  institutionPrograms,
  type InstitutionKind,
  type InstitutionRecord,
} from "@/lib/education/institutions";
import { resolveMediaUrl } from "@/lib/media";
import { EDU } from "./educationTheme";

/**
 * The web app's `table.mobile-card-table` row below 768px: identity spans the
 * full card, details sit in a two-column grid, and the View action gets its
 * own footer row separated by a hairline.
 */
export function InstitutionListCard({
  item,
  kind,
  onOpen,
}: {
  item: InstitutionRecord;
  kind: InstitutionKind;
  onOpen: (item: InstitutionRecord) => void;
}) {
  const config = INSTITUTION_CONFIG[kind];
  const isSchool = kind === "school";
  const lead = institutionLead(item, kind);
  const programs = institutionPrograms(item);
  const imageUri = resolveMediaUrl(item.img);

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={() => onOpen(item)}
      style={styles.card}
    >
      <View style={styles.identityRow}>
        <View style={styles.iconTile}>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={styles.image}
              resizeMode="cover"
              accessibilityLabel={item.name}
            />
          ) : (
            <MaterialIcons
              name={config.rowIcon as never}
              size={18}
              color={EDU.onSurfaceVariant}
            />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name}>{item.name}</Text>
          {item.email ? (
            <Text style={styles.email} numberOfLines={1}>
              {item.email}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.cell}>
          <Text style={styles.cellLabel}>{config.leadLabel}</Text>
          <Text style={styles.cellValue}>{lead || "—"}</Text>
        </View>
        {isSchool ? (
          <View style={styles.cell}>
            <Text style={styles.cellLabel}>UDISE</Text>
            <Text style={styles.cellValue}>{item.udiseCode || "—"}</Text>
          </View>
        ) : null}
        <View style={styles.cell}>
          <Text style={styles.cellLabel}>Location</Text>
          <Text style={styles.cellValue}>{item.location || "—"}</Text>
          {isSchool && item.pincode ? (
            <Text style={styles.pincode}>{formatPincodeLabel(item.pincode)}</Text>
          ) : null}
        </View>
        <View style={styles.cell}>
          <Text style={styles.cellLabel}>Students</Text>
          <Text style={styles.cellValue}>
            <Text style={styles.studentsEnrolled}>{item.enrolled ?? 0}</Text>
            <Text style={styles.studentsTotal}>
              {" "}
              / {item.totalStudents ?? "—"}
            </Text>
          </Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.cellLabel}>Programs</Text>
          <Text style={styles.cellValue}>{programs}</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <View style={styles.viewLink}>
          <Text style={styles.viewLinkText}>View</Text>
          <MaterialIcons name="arrow-forward" size={14} color={EDU.primary} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    marginBottom: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 14,
    backgroundColor: EDU.surfaceContainerLowest,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainer,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  image: { width: "100%", height: "100%" },
  name: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  email: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 8,
    marginTop: 8,
  },
  cell: { width: "47.5%", minWidth: 0 },
  cellLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 1,
  },
  cellValue: {
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurface,
  },
  pincode: {
    marginTop: 1,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  studentsEnrolled: { fontWeight: "600" },
  studentsTotal: { fontSize: 11, color: EDU.onSurfaceVariant },
  actionsRow: {
    marginTop: 9,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHighest,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  viewLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  viewLinkText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.primary,
  },
});
