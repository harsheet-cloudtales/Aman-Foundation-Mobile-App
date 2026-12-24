import { EducationSelect } from "@/components/education/EducationSelect";
import { EDU, EDU_SHADOW } from "@/components/education/educationTheme";
import {
  computeCapacityScore,
} from "@/lib/participants/capacityDictionaries";
import { detailDate } from "@/lib/participants/detail";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";

export type CapacityType = "adaptive" | "absorptive" | "transformative";

export interface CapacitySelection {
  adaptive: string | null;
  absorptive: string | null;
  transformative: string | null;
}

const METRICS: {
  key: CapacityType;
  label: string;
}[] = [
  { key: "adaptive", label: "Adaptive" },
  { key: "absorptive", label: "Absorptive" },
  { key: "transformative", label: "Transformative" },
];

const MISSING_LABELS: Record<CapacityType, string> = {
  adaptive: "Adaptive Capacity",
  absorptive: "Absorptive Capacity",
  transformative: "Transformative Capacity",
};

const DIAL_SIZE = 176;
const DIAL_RADIUS = 40;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

function resolveSelection(list: any[], selectedId: string | null) {
  return (
    (selectedId && list.find((survey) => survey.id === selectedId)) ||
    list[0] ||
    null
  );
}

/**
 * Web-parity Resilience Index card for the participant profile header.
 * Defaults each capacity type to its latest submission and lets editors pick a
 * different submission before calculating and saving the composite score.
 */
export function ParticipantResilienceCard({
  adaptiveSurveys,
  absorptiveSurveys,
  transformativeSurveys,
  selection,
  onSelectionChange,
  canEdit,
  saving,
  onCalculate,
}: {
  adaptiveSurveys: any[];
  absorptiveSurveys: any[];
  transformativeSurveys: any[];
  selection: CapacitySelection;
  onSelectionChange: (type: CapacityType, surveyId: string | null) => void;
  canEdit: boolean;
  saving: boolean;
  onCalculate: () => void;
}) {
  const surveysByType: Record<CapacityType, any[]> = {
    adaptive: adaptiveSurveys,
    absorptive: absorptiveSurveys,
    transformative: transformativeSurveys,
  };

  const resolved: Record<CapacityType, any | null> = {
    adaptive: resolveSelection(adaptiveSurveys, selection.adaptive),
    absorptive: resolveSelection(absorptiveSurveys, selection.absorptive),
    transformative: resolveSelection(
      transformativeSurveys,
      selection.transformative,
    ),
  };

  const percentages: Record<CapacityType, number | null> = {
    adaptive: resolved.adaptive
      ? computeCapacityScore("adaptive", resolved.adaptive.responses)
      : null,
    absorptive: resolved.absorptive
      ? computeCapacityScore("absorptive", resolved.absorptive.responses)
      : null,
    transformative: resolved.transformative
      ? computeCapacityScore("transformative", resolved.transformative.responses)
      : null,
  };

  const computedScore =
    percentages.adaptive !== null &&
    percentages.absorptive !== null &&
    percentages.transformative !== null
      ? Math.round(
          (percentages.adaptive +
            percentages.absorptive +
            percentages.transformative) /
            3,
        )
      : null;

  const missingCapacityTypes = METRICS.filter(
    (metric) => !resolved[metric.key],
  ).map((metric) => MISSING_LABELS[metric.key]);

  const strokeDashoffset =
    computedScore !== null
      ? DIAL_CIRCUMFERENCE -
        (computedScore / 100) * DIAL_CIRCUMFERENCE
      : DIAL_CIRCUMFERENCE;

  return (
    <View style={styles.card}>
      <View style={styles.cardGlow} pointerEvents="none" />

      <Text style={styles.heading}>Resilience Index Score</Text>

      <View
        style={styles.dialWrap}
        accessibilityLabel={
          computedScore !== null
            ? `Resilience index ${computedScore} out of 100`
            : "Resilience index not calculated"
        }
      >
        <Svg width={DIAL_SIZE} height={DIAL_SIZE} viewBox="0 0 100 100">
          <Circle
            cx="50"
            cy="50"
            r={DIAL_RADIUS}
            fill="transparent"
            stroke={EDU.surfaceContainerHighest}
            strokeWidth="8"
          />
          {computedScore !== null ? (
            <Circle
              cx="50"
              cy="50"
              r={DIAL_RADIUS}
              fill="transparent"
              stroke={EDU.primary}
              strokeWidth="8"
              strokeDasharray={`${DIAL_CIRCUMFERENCE} ${DIAL_CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              transform="rotate(-90 50 50)"
            />
          ) : null}
        </Svg>
        <View style={styles.dialCenter} pointerEvents="none">
          <Text style={styles.dialValue}>
            {computedScore !== null ? computedScore : "N/A"}
          </Text>
          {computedScore !== null ? (
            <Text style={styles.dialUnit}>/ 100</Text>
          ) : null}
        </View>
      </View>

      {computedScore === null ? (
        <View style={styles.notCalculatedPill}>
          <Text style={styles.notCalculatedText}>Not calculated yet</Text>
        </View>
      ) : null}

      <View style={styles.detailSection}>
        <View style={styles.compositeRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.compositeTitle}>Composite Score</Text>
            <Text style={styles.compositeHint}>
              Average of 3 capacity scores
            </Text>
          </View>
          <View style={styles.compositeValueWrap}>
            <Text style={styles.compositeValue}>
              {computedScore ?? "N/A"}
            </Text>
            <Text style={styles.compositeUnit}> / 100</Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          {computedScore !== null ? (
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.max(0, computedScore))}%` },
              ]}
            />
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          {METRICS.map((metric) => {
            const list = surveysByType[metric.key];
            const current = resolved[metric.key];
            const pct = percentages[metric.key];
            const options =
              list.length > 0
                ? list.map((survey) => ({
                    value: String(survey.id),
                    label: `${detailDate(survey.surveyDate, "—")} — ${computeCapacityScore(metric.key, survey.responses)}%`,
                  }))
                : [{ value: "", label: "No submissions" }];

            return (
              <View key={metric.key} style={styles.metricCard}>
                <View style={styles.metricHeader}>
                  <Text style={styles.metricLabel}>{metric.label}</Text>
                  <Text
                    style={[
                      styles.metricPercent,
                      pct === null && styles.metricPercentMuted,
                    ]}
                  >
                    {pct !== null ? `${pct}%` : "N/A"}
                  </Text>
                </View>
                <EducationSelect
                  value={current?.id ? String(current.id) : ""}
                  options={options}
                  onChange={(value) =>
                    onSelectionChange(metric.key, value || null)
                  }
                  title={`${metric.label} survey`}
                  placeholder="No submissions"
                  searchable={false}
                  disabled={list.length === 0}
                  style={styles.metricSelect}
                />
              </View>
            );
          })}
        </View>

        {missingCapacityTypes.length > 0 ? (
          <View style={styles.missingBox}>
            <Text style={styles.missingTitle}>Missing submissions</Text>
            <Text style={styles.missingText}>
              {missingCapacityTypes.join(", ")}
            </Text>
          </View>
        ) : null}

        {canEdit ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onCalculate}
            disabled={computedScore === null || saving}
            style={[
              styles.calculateButton,
              (computedScore === null || saving) && { opacity: 0.5 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Calculate and save resilience score"
          >
            {saving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.calculateIcon}>∑</Text>
            )}
            <Text style={styles.calculateText}>
              {saving ? "Calculating..." : "Calculate & Save Score"}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 18,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  cardGlow: {
    position: "absolute",
    right: -50,
    top: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(0,132,110,0.05)",
  },
  heading: {
    textAlign: "center",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 14,
  },
  dialWrap: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  dialCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  dialValue: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "700",
    color: EDU.onSurface,
    letterSpacing: -0.5,
  },
  dialUnit: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  notCalculatedPill: {
    alignSelf: "center",
    marginTop: 12,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  notCalculatedText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  detailSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHigh,
  },
  compositeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  compositeTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  compositeHint: {
    marginTop: 1,
    fontSize: 10.5,
    lineHeight: 14,
    color: EDU.onSurfaceVariant,
  },
  compositeValueWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    flexShrink: 0,
  },
  compositeValue: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
    color: EDU.primary,
    letterSpacing: -0.4,
  },
  compositeUnit: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  progressTrack: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHighest,
    overflow: "hidden",
    marginBottom: 14,
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: EDU.primary,
  },
  metricCard: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 10,
  },
  metricHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  metricLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  metricPercent: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: EDU.primary,
  },
  metricPercentMuted: { color: EDU.onSurfaceVariant },
  metricSelect: {
    minHeight: 32,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainer,
    paddingLeft: 10,
    paddingRight: 6,
  },
  missingBox: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.2)",
    backgroundColor: "rgba(255,218,214,0.18)",
    padding: 10,
  },
  missingTitle: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.error,
    marginBottom: 2,
  },
  missingText: {
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  calculateButton: {
    marginTop: 12,
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: EDU.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  calculateIcon: {
    fontSize: 16,
    lineHeight: 18,
    fontWeight: "700",
    color: "#ffffff",
  },
  calculateText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: "#ffffff",
  },
});
