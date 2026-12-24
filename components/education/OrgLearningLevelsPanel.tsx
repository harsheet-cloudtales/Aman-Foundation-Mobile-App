import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { api } from "@/lib/api";
import { sortSubjectOptions } from "@/lib/education/assessmentOptions";
import {
  displayLevel,
  UNQUALIFIED_KEY,
} from "@/lib/education/assessmentLevels";
import { exportRowsToXlsx } from "@/lib/education/export";
import {
  buildLearningLevelExportRows,
  type StudentRow,
} from "@/lib/education/students";
import { EducationSelect } from "./EducationSelect";
import { EDU, EDU_SHADOW } from "./educationTheme";

const PHASE_MODES = [
  { key: "CURRENT", label: "Current" },
  { key: "BASELINE", label: "Baseline" },
  { key: "MIDLINE", label: "Midline" },
  { key: "ENDLINE", label: "Endline" },
] as const;

type PhaseMode = (typeof PHASE_MODES)[number]["key"];

const PHASE_LABELS: Record<PhaseMode, string> = {
  CURRENT: "Current",
  BASELINE: "Baseline",
  MIDLINE: "Midline",
  ENDLINE: "Endline",
};

interface LevelCard {
  key: string;
  title: string;
  archived?: boolean;
  assessed: number;
  counts: Record<string, number>;
  levels: { key: string; label: string }[];
}

function valueForSubject(student: StudentRow, subjectId: string, phaseMode: PhaseMode) {
  const summary = student.assessmentSummary;
  if (!summary) return null;
  const subjects =
    phaseMode === "CURRENT"
      ? summary.currentSubjects || []
      : summary.phases?.[phaseMode]?.subjects || [];
  const match = subjects.find((subject) => subject.id === subjectId);
  return match?.option || null;
}

function rfKeyForStudent(student: StudentRow, phaseMode: PhaseMode) {
  const summary = student.assessmentSummary;
  if (!summary) return null;
  return phaseMode === "CURRENT"
    ? summary.currentLevel?.levelKey || null
    : summary.phases?.[phaseMode]?.levelKey || null;
}

function buildSubjectCard(template: any, students: StudentRow[], phaseMode: PhaseMode): LevelCard {
  const counts: Record<string, number> = {};
  let assessed = 0;
  for (const student of students) {
    const option = valueForSubject(student, template.id, phaseMode);
    if (!option) continue;
    assessed += 1;
    counts[option] = (counts[option] || 0) + 1;
  }

  const configured = sortSubjectOptions(
    Array.isArray(template.options) ? template.options : [],
  );
  const extras = Object.keys(counts).filter((key) => !configured.includes(key));
  const levels = [...configured, ...sortSubjectOptions(extras)].map((key) => ({
    key,
    label: displayLevel(key),
  }));

  return {
    key: template.id,
    title: template.name,
    archived: Boolean(template.archived),
    assessed,
    counts,
    levels,
  };
}

function buildFluencyCard(categories: any[], students: StudentRow[], phaseMode: PhaseMode): LevelCard {
  const counts: Record<string, number> = {};
  let assessed = 0;
  for (const student of students) {
    const key = rfKeyForStudent(student, phaseMode);
    if (!key) continue;
    assessed += 1;
    counts[key] = (counts[key] || 0) + 1;
  }

  const sorted = [...(categories || [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );
  const levels = sorted.map((category) => ({
    key: category.id,
    label: category.name,
  }));
  if (counts[UNQUALIFIED_KEY]) {
    levels.push({ key: UNQUALIFIED_KEY, label: "Below Emergent" });
  }

  return {
    key: "READING_FLUENCY",
    title: "Reading Fluency",
    assessed,
    counts,
    levels,
  };
}

function summaryHasData(student: StudentRow) {
  const summary = student.assessmentSummary;
  if (!summary) return false;
  if (summary.currentLevel || (summary.currentSubjects || []).length > 0) return true;
  return (["BASELINE", "MIDLINE", "ENDLINE"] as const).some((phase) => {
    const data = summary.phases?.[phase];
    return Boolean(
      data && (data.levelKey || (data.subjects || []).length > 0),
    );
  });
}

function LevelDistributionCard({ card }: { card: LevelCard }) {
  return (
    <View style={styles.levelCard}>
      <View style={styles.levelCardHeader}>
        <Text style={styles.levelCardTitle}>{card.title}</Text>
        <Text style={styles.levelCardCount}>{card.assessed} assessed</Text>
      </View>

      {card.levels.length === 0 ? (
        <Text style={styles.smallMuted}>No levels configured.</Text>
      ) : card.assessed === 0 ? (
        <View style={{ gap: 6 }}>
          {card.levels.slice(0, 3).map((level) => (
            <View key={level.key} style={styles.levelRow}>
              <Text style={styles.levelLabel} numberOfLines={1}>
                {level.label}
              </Text>
              <Text style={styles.levelZero}>0</Text>
            </View>
          ))}
          <Text style={styles.notAssessedText}>Not assessed yet.</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {card.levels.map((level) => {
            const count = card.counts[level.key] || 0;
            const percent = card.assessed
              ? Math.round((count / card.assessed) * 100)
              : 0;
            return (
              <View key={level.key}>
                <View style={styles.levelRow}>
                  <Text style={styles.levelLabel} numberOfLines={1}>
                    {level.label}
                  </Text>
                  <Text style={styles.levelCount}>{count}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${percent}%` }]} />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/**
 * Organisation-level learning level distribution for the visible students.
 * Mirrors aman_foundation/src/components/OrgLearningLevelsPanel.jsx.
 */
export function OrgLearningLevelsPanel({
  students = [],
  session,
  sessions = [],
  onSessionChange,
  onNotify,
}: {
  students?: StudentRow[];
  session: string;
  sessions?: string[];
  onSessionChange?: (session: string) => void;
  onNotify?: (message: string) => void;
}) {
  const [subjectTemplates, setSubjectTemplates] = useState<any[]>([]);
  const [flnCategories, setFlnCategories] = useState<any[]>([]);
  const [phaseMode, setPhaseMode] = useState<PhaseMode>("CURRENT");
  const [expanded, setExpanded] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [subjectsResponse, flnResponse] = await Promise.all([
          api.get<{ success: boolean; data?: any[] }>(
            "/api/assessment-templates/subjects?includeArchived=1",
          ),
          api.get<{ success: boolean; data?: any[] }>(
            "/api/assessment-templates/fln-categories",
          ),
        ]);
        if (cancelled) return;
        if (subjectsResponse.success) {
          setSubjectTemplates(subjectsResponse.data || []);
        }
        if (flnResponse.success) {
          setFlnCategories(flnResponse.data || []);
        }
      } catch (err) {
        console.error("Failed to load learning level templates:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = useMemo<LevelCard[]>(() => {
    const subjectCards = subjectTemplates
      .map((template) => buildSubjectCard(template, students, phaseMode))
      .filter((card) => !card.archived || card.assessed > 0)
      .sort((a, b) => {
        const orderA =
          subjectTemplates.find((template) => template.id === a.key)?.order ?? 0;
        const orderB =
          subjectTemplates.find((template) => template.id === b.key)?.order ?? 0;
        return orderA - orderB;
      });
    const fluency = buildFluencyCard(flnCategories, students, phaseMode);
    return [...subjectCards, fluency];
  }, [subjectTemplates, flnCategories, students, phaseMode]);

  const totalAssessed = useMemo(
    () => students.filter((student) => summaryHasData(student)).length,
    [students],
  );

  async function handleExport() {
    if (!cards.length) return;
    setExporting(true);
    try {
      const rows = buildLearningLevelExportRows({
        cards,
        phaseLabel: PHASE_LABELS[phaseMode],
        session,
      });
      if (!rows.length) return;
      await exportRowsToXlsx({
        rows,
        sheetName: "Learning Levels",
        filename: `learning_levels_${(session || "all").replace(
          /[^a-z0-9]+/gi,
          "_",
        )}.xlsx`,
      });
    } catch (err) {
      console.error("Failed to export learning levels:", err);
      onNotify?.("Failed to export learning levels. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  const sessionOptions = (sessions.length ? sessions : session ? [session] : []).map(
    (option) => ({ label: option, value: option }),
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Organisation Learning Levels</Text>
            <View style={styles.assessedBadge}>
              <Text style={styles.assessedBadgeText}>
                {totalAssessed} of {students.length} students assessed
              </Text>
            </View>
          </View>
          <Text style={styles.description}>
            Subject-wise learning levels across the students currently shown
            (filters above apply). “Current” uses each student’s latest
            assessment (Endline → Midline → Baseline).
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => void handleExport()}
            disabled={exporting || totalAssessed === 0}
            style={[
              styles.exportButton,
              (exporting || totalAssessed === 0) && { opacity: 0.5 },
            ]}
            activeOpacity={0.75}
            accessibilityLabel="Export learning levels"
          >
            <MaterialIcons name="download" size={16} color={EDU.onSurface} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setExpanded((current) => !current)}
            style={styles.toggleButton}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
          >
            <MaterialIcons
              name={expanded ? "expand-less" : "expand-more"}
              size={16}
              color={EDU.onSurface}
            />
            <Text style={styles.toggleButtonText}>
              {expanded ? "Hide" : "Show"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {expanded ? (
        <>
          <View style={styles.filtersRow}>
            <View style={styles.sessionField}>
              <Text style={styles.filterLabel}>Academic Session</Text>
              <EducationSelect
                value={session || ""}
                options={sessionOptions}
                onChange={(next) => onSessionChange?.(next)}
                title="Academic Session"
                variant="outlined"
              />
            </View>
            <View style={styles.phaseField}>
              <Text style={styles.filterLabel}>Phase</Text>
              <View style={styles.phaseToggle}>
                {PHASE_MODES.map((option) => {
                  const active = phaseMode === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => setPhaseMode(option.key)}
                      style={[
                        styles.phaseOption,
                        active && styles.phaseOptionActive,
                      ]}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.phaseOptionText,
                          active && styles.phaseOptionTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          {totalAssessed === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                No learning assessments recorded for the students currently
                shown in session <Text style={styles.emptyStrong}>{session || "—"}</Text>.
              </Text>
            </View>
          ) : (
            <View style={styles.cardsGrid}>
              {cards.map((card) => (
                <LevelDistributionCard key={card.key} card={card} />
              ))}
            </View>
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 24,
    padding: 16,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    ...EDU_SHADOW,
  },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  headerCopy: { flex: 1, minWidth: 210 },
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 18,
    lineHeight: 28,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  assessedBadge: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  assessedBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  description: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
    maxWidth: 672,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  exportButton: {
    minHeight: 28,
    minWidth: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surfaceContainerLowest,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  toggleButton: {
    minHeight: 28,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleButtonText: { fontSize: 12, fontWeight: "600", color: EDU.onSurface },
  filtersRow: {
    marginTop: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    gap: 12,
  },
  sessionField: { width: 176, minWidth: 0 },
  phaseField: { flexGrow: 1, minWidth: 190 },
  filterLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 4,
  },
  phaseToggle: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    overflow: "hidden",
    backgroundColor: EDU.surface,
  },
  phaseOption: {
    flex: 1,
    minHeight: 28,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: EDU.surface,
  },
  phaseOptionActive: { backgroundColor: EDU.primary },
  phaseOptionText: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  phaseOptionTextActive: { color: "#ffffff" },
  emptyBox: {
    marginTop: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.4)",
    padding: 24,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  emptyStrong: { fontWeight: "700", color: EDU.onSurface },
  cardsGrid: { marginTop: 20, gap: 12 },
  levelCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: EDU.surface,
    padding: 16,
  },
  levelCardHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  levelCardTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  levelCardCount: {
    fontSize: 10,
    color: EDU.onSurfaceVariant,
    flexShrink: 0,
  },
  smallMuted: { fontSize: 11, color: EDU.onSurfaceVariant },
  levelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  levelLabel: {
    flex: 1,
    fontSize: 11,
    color: EDU.onSurfaceVariant,
  },
  levelZero: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  notAssessedText: {
    fontSize: 10,
    fontStyle: "italic",
    color: EDU.onSurfaceVariant,
  },
  levelCount: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.onSurface,
    flexShrink: 0,
  },
  barTrack: {
    marginTop: 4,
    height: 6,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: EDU.primary,
  },
});
