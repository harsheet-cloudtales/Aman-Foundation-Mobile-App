import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { displayLevel } from "@/lib/education/assessmentLevels";
import type { StudentAssessmentSummary } from "@/lib/education/students";
import { EDU } from "./educationTheme";

const PHASES = [
  { key: "BASELINE", short: "B", label: "Baseline" },
  { key: "MIDLINE", short: "M", label: "Midline" },
  { key: "ENDLINE", short: "E", label: "Endline" },
] as const;

const PHASE_LABELS: Record<string, string> = {
  BASELINE: "Baseline",
  MIDLINE: "Midline",
  ENDLINE: "Endline",
};

/** Mobile equivalent of the web directory's expanded learning-progress row. */
export function StudentLearningProgressCell({
  summary,
  onView,
}: {
  summary?: StudentAssessmentSummary | null;
  onView?: (summary: StudentAssessmentSummary) => void;
}) {
  const current = summary?.currentLevel;
  const currentSubjects = summary?.currentSubjects || [];

  return (
    <View style={styles.wrap}>
      <View style={styles.rowWrap}>
        {current?.level ? (
          <View style={styles.levelBadge}>
            <Text style={styles.levelBadgeText}>{current.level}</Text>
          </View>
        ) : (
          <Text style={styles.mutedText}>
            {currentSubjects.length ? "RF not assessed" : "No learning level yet"}
          </Text>
        )}
        {current?.phase ? (
          <Text style={styles.mutedText}>{PHASE_LABELS[current.phase]}</Text>
        ) : null}
      </View>

      {currentSubjects.length > 0 ? (
        <View style={styles.rowWrap}>
          {currentSubjects.map((subject) => (
            <View key={subject.id} style={styles.subjectChip}>
              <Text style={styles.subjectName}>{subject.name}:</Text>
              <Text style={styles.subjectValue}>{displayLevel(subject.option)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.rowWrap}>
        {PHASES.map((phase) => {
          const data = summary?.phases?.[phase.key];
          return (
            <View key={phase.key} style={styles.phaseChip}>
              <Text style={styles.phaseShort}>{phase.short}</Text>
              <Text style={styles.phaseValue}>
                {data?.scorePercent !== null && data?.scorePercent !== undefined
                  ? `${data.scorePercent}%`
                  : "—"}
              </Text>
            </View>
          );
        })}
      </View>

      {onView && summary ? (
        <TouchableOpacity
          onPress={() => onView(summary)}
          style={styles.viewButton}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <Text style={styles.viewButtonText}>View growth</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, width: "100%" },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  levelBadge: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  levelBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  mutedText: { fontSize: 11, color: EDU.onSurfaceVariant },
  subjectChip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    maxWidth: "100%",
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  subjectName: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  subjectValue: { fontSize: 11, color: EDU.onSurfaceVariant },
  phaseChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  phaseShort: { fontSize: 11, fontWeight: "700", color: EDU.onSurfaceVariant },
  phaseValue: { fontSize: 11, color: EDU.onSurfaceVariant },
  viewButton: { alignSelf: "flex-start" },
  viewButtonText: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.primary,
  },
});
