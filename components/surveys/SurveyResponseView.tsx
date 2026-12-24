import { WebModal } from "@/components/ui/WebModal";
import { formatDate } from "@/lib/format";
import { buildResponseSections } from "@/lib/surveyTemplates";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

/**
 * Survey responses viewer modal, ported from the web app's
 * `components/surveys/SurveyResponseView.jsx`.
 */
export function SurveyResponseView({
  survey,
  template,
  title,
  error,
  onClose,
}: {
  survey: any;
  template: any | null;
  title?: string;
  error?: string | null;
  onClose: () => void;
}) {
  const sections = template ? buildResponseSections(template, survey?.responses || {}) : [];

  return (
    <WebModal
      visible
      title={`${title || template?.title || "Survey"} Responses`}
      subtitle={`Submitted on ${formatDate(survey?.surveyDate)}`}
      onClose={onClose}
      maxHeightRatio={0.85}
      footer={
        <View style={{ alignItems: "flex-end" }}>
          <TouchableOpacity activeOpacity={0.8} style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      }
    >
      {!template ? (
        error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <View style={styles.loadingBox}>
            <ActivityIndicator color="#006857" />
          </View>
        )
      ) : sections.length === 0 ? (
        <Text style={styles.emptyText}>No responses were recorded for this survey.</Text>
      ) : (
        <View style={{ gap: 32 }}>
          {sections.map((section: any) => (
            <View key={section.id}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={{ gap: 16 }}>
                {section.rows.map((row: any) => (
                  <View key={row.id} style={styles.row}>
                    <Text style={styles.rowLabel}>{row.label}</Text>
                    {Array.isArray(row.description) && row.description.length > 0 ? (
                      <View style={{ paddingLeft: 8, gap: 2, marginBottom: 4 }}>
                        {row.description.map((point: string, index: number) => (
                          <Text key={index} style={styles.descriptionItem}>
                            • {point}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    <Text style={styles.rowValue}>{row.value}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
    color: "#006857",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.1)",
    paddingBottom: 8,
    marginBottom: 12,
  },
  row: {
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: "#edeeef",
  },
  rowLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: "#191c1d",
    marginBottom: 4,
  },
  descriptionItem: {
    fontSize: 12,
    lineHeight: 18,
    color: "#3d4945",
  },
  rowValue: {
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#ef4444",
    paddingVertical: 24,
  },
  loadingBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3d4945",
    paddingVertical: 24,
  },
  closeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#006857",
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
});
