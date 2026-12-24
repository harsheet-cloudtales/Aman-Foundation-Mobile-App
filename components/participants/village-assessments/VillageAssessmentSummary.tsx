import { EDU, EDU_SHADOW } from "@/components/education/educationTheme";
import { errorMessage } from "@/lib/format";
import {
  exportAssessmentCsv,
  exportAssessmentPdf,
} from "@/lib/villageAssessments/export";
import {
  buildRecommendations,
  buildSummaryGroups,
  formatDisplayDate,
} from "@/lib/villageAssessments/presentation";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type ToastTone = "success" | "error" | "info";

/**
 * Mobile port of aman_foundation/src/components/village-assessments/
 * VillageAssessmentSummary.jsx, shown both for saved records and for the
 * preview step before saving.
 */
export function VillageAssessmentSummary({
  header,
  data,
  canSave = false,
  canEdit = true,
  saving = false,
  onSave,
  onEdit,
  onBack,
  onNotify,
}: {
  header?: React.ReactNode;
  data: Record<string, any>;
  canSave?: boolean;
  canEdit?: boolean;
  saving?: boolean;
  onSave: () => void;
  onEdit: () => void;
  onBack: () => void;
  onNotify?: (message: string, tone?: ToastTone) => void;
}) {
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const recommendations = buildRecommendations(data);
  const groups = buildSummaryGroups(data);

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting("csv");
    try {
      await exportAssessmentCsv(data);
      onNotify?.("CSV report downloaded.", "success");
    } catch (err) {
      onNotify?.(errorMessage(err, "Failed to export CSV."), "error");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (exporting) return;
    setExporting("pdf");
    try {
      await exportAssessmentPdf(data);
    } catch (err) {
      onNotify?.(errorMessage(err, "Failed to generate PDF."), "error");
    } finally {
      setExporting(null);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {header}

      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow}>
              Aman Foundation • Village Assessment
            </Text>
            <Text style={styles.villageName}>
              {data.villageName || "Not Specified"}
            </Text>
            <Text style={styles.location}>
              {data.locationDetails || "Not Specified"}
            </Text>
          </View>
        </View>

        <View style={styles.metaChips}>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>
              Visit Date: {formatDisplayDate(data.visitDate)}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>
              Surveyor: {data.surveyorName || "—"}
            </Text>
          </View>
        </View>

        <View style={styles.recommendationsBox}>
          <View style={styles.recommendationsHeader}>
            <MaterialIcons name="verified" size={17} color={EDU.primary} />
            <Text style={styles.recommendationsTitle}>
              Intervention Recommendations (Aman Foundation)
            </Text>
          </View>
          {recommendations.map((recommendation, index) => (
            <View key={index} style={styles.bulletRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.recommendationText}>{recommendation}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.observationsTitle}>Observations</Text>

        <View style={styles.groupsWrap}>
          {groups.map((group) => (
            <View key={group.title} style={styles.group}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupHeaderText}>{group.title}</Text>
              </View>
              {group.rows.map(([label, value], rowIndex) => (
                <View
                  key={`${label}-${rowIndex}`}
                  style={[
                    styles.row,
                    rowIndex === group.rows.length - 1 && {
                      borderBottomWidth: 0,
                    },
                  ]}
                >
                  <Text style={styles.rowLabel}>{label}</Text>
                  <Text style={styles.rowValue}>
                    {value === null || value === undefined || value === ""
                      ? "—"
                      : String(value)}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actionsCard}>
        <View style={styles.actionsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.outlineButton}
            onPress={onBack}
          >
            <MaterialIcons name="arrow-back" size={15} color={EDU.onSurface} />
            <Text style={styles.outlineButtonText}>Back to list</Text>
          </TouchableOpacity>

          {canEdit ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.outlineButton, styles.primaryOutlineButton]}
              onPress={onEdit}
            >
              <MaterialIcons name="edit" size={15} color={EDU.primary} />
              <Text
                style={[styles.outlineButtonText, { color: EDU.primary }]}
              >
                Edit Responses
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={Boolean(exporting)}
            style={styles.outlineButton}
            onPress={() => void handleExportCsv()}
          >
            {exporting === "csv" ? (
              <ActivityIndicator size="small" color={EDU.onSurface} />
            ) : (
              <MaterialIcons
                name="download"
                size={15}
                color={EDU.onSurface}
              />
            )}
            <Text style={styles.outlineButtonText}>Export CSV</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={Boolean(exporting)}
            style={styles.outlineButton}
            onPress={() => void handleExportPdf()}
          >
            {exporting === "pdf" ? (
              <ActivityIndicator size="small" color={EDU.onSurface} />
            ) : (
              <MaterialIcons name="print" size={15} color={EDU.onSurface} />
            )}
            <Text style={styles.outlineButtonText}>Print / PDF</Text>
          </TouchableOpacity>
        </View>

        {canSave ? (
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={saving}
            style={[styles.saveButton, saving && { opacity: 0.6 }]}
            onPress={onSave}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <MaterialIcons name="save" size={17} color="#ffffff" />
            )}
            <Text style={styles.saveButtonText}>
              {saving ? "Saving..." : "Save Assessment Record"}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EDU.surface },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 48,
  },
  summaryCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    ...EDU_SHADOW,
  },
  summaryHeader: {
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
  },
  eyebrow: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  villageName: {
    marginTop: 5,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  location: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  metaChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 12,
  },
  metaChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaChipText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  recommendationsBox: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.2)",
    backgroundColor: "rgba(0,104,87,0.04)",
    padding: 12,
    gap: 6,
  },
  recommendationsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  recommendationsTitle: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingLeft: 2,
  },
  bullet: {
    fontSize: 12.5,
    lineHeight: 18,
    color: EDU.primary,
  },
  recommendationText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: EDU.onSurface,
  },
  observationsTitle: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  groupsWrap: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.4)",
    overflow: "hidden",
  },
  group: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
  },
  groupHeader: {
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
  },
  groupHeaderText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurface,
  },
  row: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
  },
  rowLabel: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "500",
    color: EDU.onSurfaceVariant,
    marginBottom: 2,
  },
  rowValue: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  actionsCard: {
    marginTop: 14,
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 12,
    gap: 10,
    ...EDU_SHADOW,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  outlineButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  primaryOutlineButton: { borderColor: "rgba(0,104,87,0.3)" },
  outlineButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  saveButton: {
    minHeight: 42,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 10,
    shadowColor: EDU.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  saveButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#ffffff",
  },
});
