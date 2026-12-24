import { MaterialIcons } from "@expo/vector-icons";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EducationSelect } from "../EducationSelect";
import { EDU } from "../educationTheme";
import { INSTITUTION_CONFIG, type InstitutionKind } from "@/lib/education/institutions";
import { api } from "@/lib/api";
import { displayLevel } from "@/lib/education/assessmentLevels";
import { sortSubjectOptions } from "@/lib/education/assessmentOptions";
import { exportAoaToXlsx } from "@/lib/education/export";

const PHASE_ORDER = ["BASELINE", "MIDLINE", "ENDLINE"] as const;
type PhaseKey = (typeof PHASE_ORDER)[number];

const PHASE_META: Record<
  PhaseKey,
  { label: string; bg: string; fg: string; border: string }
> = {
  BASELINE: { label: "Baseline", bg: "#dbeafe", fg: "#1d4ed8", border: "#dbeafe" },
  MIDLINE: { label: "Midline", bg: "#fef9c3", fg: "#a16207", border: "#fef9c3" },
  ENDLINE: { label: "Endline", bg: "#dcfce7", fg: "#15803d", border: "#dcfce7" },
};

interface PhaseData {
  counts?: Record<string, number>;
  assessed?: number;
  byFellow?: Record<string, { counts?: Record<string, number> }>;
}

interface ComparisonData {
  improved?: number;
  declined?: number;
  same?: number;
  compared?: number;
  referenceLabel?: string | null;
  transitions?: { from: string; to: string; direction: string; count: number }[];
}

interface DataSection {
  key: string;
  title: string;
  kind: string;
  phases?: Partial<Record<PhaseKey, PhaseData>>;
  comparison?: Partial<Record<PhaseKey, ComparisonData>>;
}

interface StudentDataReport {
  session?: string | null;
  sessions?: string[];
  scopeName?: string | null;
  totalStudents?: number;
  notes?: Record<string, string>;
  fellows?: { id: string; name?: string | null; studentCount?: number }[];
  sections?: DataSection[];
  subjectTemplates?: { id: string; options?: string[] }[];
  flnCategories?: { id: string; name: string; order?: number }[];
}

export interface StudentDataPanelHandle {
  exportLevels: () => Promise<void>;
}

type Notify = (message: string, tone?: "success" | "error" | "info") => void;

/**
 * Mobile port of aman_foundation/src/components/StudentDataView.js for the
 * school / after-school centre profile pages. Keeps the same student-data,
 * notes and assessment-export endpoints, workbook layout and wording.
 */
export const InstitutionStudentDataPanel = forwardRef<
  StudentDataPanelHandle,
  {
    kind: InstitutionKind;
    institutionId: string;
    institutionName: string;
    canEditNotes: boolean;
    onNotify: Notify;
  }
>(function InstitutionStudentDataPanel(
  { kind, institutionId, institutionName, canEditNotes, onNotify },
  ref,
) {
  const isAfterSchool = kind === "centre";
  const source = isAfterSchool ? "afterSchool" : "school";
  const base = `${INSTITUTION_CONFIG[kind].endpoint}/${institutionId}`;
  const heading = isAfterSchool ? "After-School Student Data" : "Student Data";
  const populationLabel = isAfterSchool ? "after-school students" : "students";
  const scopeLabel = isAfterSchool ? "after-school centre" : "school";

  const [report, setReport] = useState<StudentDataReport | null>(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState("");
  const [view, setView] = useState<"levels" | "growth">("levels");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState<{
    phase: PhaseKey;
    key: string;
    value: string;
  } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportingAssessments, setExportingAssessments] = useState(false);
  const requestRef = useRef(0);

  const loadReport = useCallback(
    async (selectedSession: string) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      try {
        const params = new URLSearchParams({ source });
        if (selectedSession) params.set("session", selectedSession);
        const json = await api.get<{ success: boolean; data?: StudentDataReport }>(
          `${base}/student-data?${params.toString()}`,
        );
        if (requestRef.current !== requestId) return;
        if (!json.success) {
          throw new Error((json as { error?: string }).error || "Failed to load student data");
        }
        setError("");
        const data = json.data || {};
        setReport(data);
        if (!selectedSession && data.session) setSession(data.session);
      } catch (err) {
        if (requestRef.current !== requestId) return;
        setError(err instanceof Error ? err.message : "Failed to load student data");
      }
    },
    [base, source],
  );

  useEffect(() => {
    void loadReport(session);
  }, [loadReport, session]);

  const sections = useMemo(() => report?.sections || [], [report]);

  const buildRows = useCallback(
    (section: DataSection) => {
      if (section.kind === "READING_FLUENCY") {
        const cats = [...(report?.flnCategories || [])].sort(
          (a, b) => (a.order || 0) - (b.order || 0),
        );
        const rows = cats.map((category) => ({
          key: category.id,
          label: category.name,
          below: false,
        }));
        const belowCount = PHASE_ORDER.some(
          (phase) => (section.phases?.[phase]?.counts?.__UNQUALIFIED || 0) > 0,
        );
        if (belowCount) {
          rows.push({ key: "__UNQUALIFIED", label: "Below Emergent", below: true });
        }
        return rows;
      }
      const template = (report?.subjectTemplates || []).find(
        (entry) => entry.id === section.key,
      );
      const rows = sortSubjectOptions(template?.options || []).map((option) => ({
        key: option,
        label: displayLevel(option),
        below: false,
      }));
      const configured = new Set(rows.map((row) => row.key));
      const extras = new Set<string>();
      PHASE_ORDER.forEach((phase) => {
        Object.keys(section.phases?.[phase]?.counts || {}).forEach((key) => {
          if (!configured.has(key)) extras.add(key);
        });
      });
      extras.forEach((key) => rows.push({ key, label: displayLevel(key), below: false }));
      return rows;
    },
    [report],
  );

  const levelLabel = useCallback(
    (section: DataSection, key: string) => {
      if (key === "__UNQUALIFIED") return "Below Emergent";
      if (section.kind === "READING_FLUENCY") {
        const category = (report?.flnCategories || []).find((entry) => entry.id === key);
        return category ? category.name : key;
      }
      return displayLevel(key);
    },
    [report],
  );

  const exportLevels = useCallback(async () => {
    if (!report) return;
    setExporting(true);
    try {
      const groups = sections
        .map((section) => ({
          section,
          title: section.title,
          levels: buildRows(section),
        }))
        .filter((group) => group.levels.length > 0);

      if (!groups.length) {
        onNotify("Nothing to export for this session.", "info");
        return;
      }

      const dataCols = groups.reduce(
        (sum, group) => sum + group.levels.length * PHASE_ORDER.length,
        0,
      );
      const totalCols = dataCols + 1;
      const titleRow = new Array(totalCols).fill("");
      const subjectRow = new Array(totalCols).fill("");
      const phaseRow = new Array(totalCols).fill("");
      const levelRow = new Array(totalCols).fill("");

      const scopeName = report.scopeName || institutionName || "";
      const headingParts = [heading];
      if (scopeName) headingParts.push(scopeName);
      if (report.session) headingParts.push(report.session);
      titleRow[0] = headingParts.join(" - ");

      subjectRow[0] = "Fellow Name";
      const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 3, c: 0 } },
      ];

      let col = 1;
      groups.forEach((group) => {
        const width = group.levels.length * PHASE_ORDER.length;
        subjectRow[col] = group.title;
        merges.push({
          s: { r: 1, c: col },
          e: { r: 1, c: col + width - 1 },
        });

        PHASE_ORDER.forEach((phase, phaseIndex) => {
          const phaseStart = col + phaseIndex * group.levels.length;
          phaseRow[phaseStart] = PHASE_META[phase].label;
          merges.push({
            s: { r: 2, c: phaseStart },
            e: { r: 2, c: phaseStart + group.levels.length - 1 },
          });
          group.levels.forEach((level, levelIndex) => {
            levelRow[phaseStart + levelIndex] = level.label;
          });
        });

        col += width;
      });

      const fellowRows = report.fellows?.length
        ? report.fellows
        : [
            {
              id: "__all",
              name: scopeName || "All students",
              studentCount: report.totalStudents,
            },
          ];

      const dataRows = fellowRows.map((fellow) => {
        const row: (string | number)[] = new Array(totalCols).fill("");
        row[0] = fellow.name || "Unassigned";
        let column = 1;
        groups.forEach((group) => {
          PHASE_ORDER.forEach((phase) => {
            const counts =
              group.section.phases?.[phase]?.byFellow?.[fellow.id]?.counts || {};
            group.levels.forEach((level) => {
              row[column] = counts[level.key] ?? 0;
              column += 1;
            });
          });
        });
        return row;
      });

      const suffix = isAfterSchool ? "after_school_" : "";
      const scopeSlug = (scopeName || "institution")
        .replace(/[^a-z0-9]+/gi, "_")
        .replace(/^_+|_+$/g, "")
        .toLowerCase();
      const date = new Date().toISOString().split("T")[0];
      await exportAoaToXlsx({
        rows: [titleRow, subjectRow, phaseRow, levelRow, ...dataRows],
        sheetName: "Student Data",
        filename: `${suffix}student_data_${scopeSlug}_${report.session || date}.xlsx`,
        merges,
        cols: [{ wch: 24 }, ...new Array(dataCols).fill({ wch: 12 })],
      });
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : "Failed to export student data. Please try again.",
        "error",
      );
    } finally {
      setExporting(false);
    }
  }, [
    buildRows,
    heading,
    institutionName,
    isAfterSchool,
    onNotify,
    report,
    sections,
  ]);

  useImperativeHandle(ref, () => ({ exportLevels }), [exportLevels]);

  const exportAssessments = useCallback(async () => {
    if (!report) return;
    setExportingAssessments(true);
    try {
      const params = new URLSearchParams({ source });
      if (session) params.set("session", session);
      const json = await api.get<{
        success: boolean;
        data?: {
          rows?: any[];
          subjectTemplates?: any[];
          flnQuestions?: any[];
          selQuestions?: any[];
          scopeName?: string;
          session?: string;
        };
      }>(`${base}/assessment-export?${params.toString()}`);
      if (!json.success) throw new Error("Failed to load assessment data");
      const data = json.data || {};
      if (!(data.rows || []).length) {
        onNotify("No assessments to export for this session.", "info");
        return;
      }

      const subjectTemplates = [...(data.subjectTemplates || [])].sort(
        (a, b) => (a.order || 0) - (b.order || 0),
      );
      const flnQuestions = data.flnQuestions || [];
      const selQuestions = [...(data.selQuestions || [])].sort(
        (a, b) => (a.order || 0) - (b.order || 0),
      );
      const phaseLabel: Record<string, string> = {
        BASELINE: "Baseline",
        MIDLINE: "Midline",
        ENDLINE: "Endline",
      };

      const header = [
        "Fellow Name",
        "Student Name",
        "Gender",
        "Age",
        "Class/Grade",
        isAfterSchool ? "Centre Name" : "School Name",
        "Assessment Type",
        "Is the child enrolled in School?",
        "If no why?",
        ...subjectTemplates.map((template) => template.name),
        ...flnQuestions.map((question) => question.questionText),
        "Total RF Marks",
        ...(isAfterSchool ? [] : selQuestions.map((question) => question.questionText)),
      ];

      const rows = (data.rows || []).map((form: any) => {
        const subjectMap: Record<string, unknown> = {};
        (form.subjectResponses || []).forEach((response: any) => {
          subjectMap[response.subjectTemplateId] = response.selectedOption;
        });
        const flnMap: Record<string, unknown> = {};
        (form.flnResponses || []).forEach((response: any) => {
          flnMap[response.flnQuestionId] = response.score;
        });
        const selMap: Record<string, unknown> = {};
        (form.selResponses || []).forEach((response: any) => {
          selMap[response.selQuestionId] = response.answer;
        });
        const age = form.studentDob
          ? Math.floor((Date.now() - new Date(form.studentDob).getTime()) / 31557600000)
          : "";
        const totalFln = (form.flnResponses || []).reduce(
          (sum: number, response: any) => sum + (Number(response.score) || 0),
          0,
        );
        const enrolled =
          form.isEnrolledInSchool === null || form.isEnrolledInSchool === undefined
            ? ""
            : form.isEnrolledInSchool
              ? "Yes"
              : "No";

        return [
          form.fellowName || "",
          form.studentName || "",
          form.studentGender || "",
          age,
          form.studentGrade || "",
          form.schoolName || "",
          phaseLabel[form.assessmentType] || form.assessmentType || "",
          enrolled,
          form.reasonNotEnrolled || "",
          ...subjectTemplates.map((template) => subjectMap[template.id] ?? ""),
          ...flnQuestions.map((question) => flnMap[question.id] ?? ""),
          totalFln,
          ...(isAfterSchool ? [] : selQuestions.map((question) => selMap[question.id] ?? "")),
        ];
      });

      const suffix = isAfterSchool ? "after_school_" : "";
      const scopeSlug = (data.scopeName || institutionName || "institution")
        .replace(/[^a-z0-9]+/gi, "_")
        .replace(/^_+|_+$/g, "")
        .toLowerCase();
      const date = new Date().toISOString().split("T")[0];
      await exportAoaToXlsx({
        rows: [header, ...rows],
        sheetName: "Assessments",
        filename: `${suffix}student_assessments_${scopeSlug}_${data.session || date}.xlsx`,
      });
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : "Failed to export assessment data. Please try again.",
        "error",
      );
    } finally {
      setExportingAssessments(false);
    }
  }, [base, institutionName, isAfterSchool, onNotify, report, session, source]);

  const saveNote = async (phase: PhaseKey, key: string) => {
    if (!report || editingNote?.value === undefined) return;
    const saveId = `${phase}|${key}`;
    setSavingKey(saveId);
    try {
      const value = (editingNote.value || "").trim();
      await api.put(`${base}/student-data-notes`, {
        session: report.session,
        phase,
        sectionKey: key,
        source,
        note: value,
      });
      setReport((prev) => {
        if (!prev) return prev;
        const notes = { ...(prev.notes || {}) };
        if (value) notes[saveId] = value;
        else delete notes[saveId];
        return { ...prev, notes };
      });
      setEditingNote(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save note", "error");
    } finally {
      setSavingKey(null);
    }
  };

  if (!report && !error) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator color={EDU.primary} />
        <Text style={styles.loadingText}>Loading student data...</Text>
      </View>
    );
  }
  if (!report) {
    return <Text style={styles.errorCenter}>{error}</Text>;
  }

  const sessions = report.sessions?.length
    ? report.sessions
    : report.session
      ? [report.session]
      : [];
  const totalStudents = Number(report.totalStudents || 0);
  const entityName = report.scopeName || institutionName || "";
  const sessionOptions = sessions.map((entry) => ({ label: entry, value: entry }));
  const allUnassessed = sections.every((section) =>
    PHASE_ORDER.every((phase) => !section.phases?.[phase]?.assessed),
  );

  const growthSummary = PHASE_ORDER.map((phase) => {
    const totals = {
      phase,
      improved: 0,
      declined: 0,
      same: 0,
      compared: 0,
      referenceLabel: null as string | null,
    };
    for (const section of sections) {
      const comparison = section.comparison?.[phase];
      if (!comparison) continue;
      totals.improved += comparison.improved || 0;
      totals.declined += comparison.declined || 0;
      totals.same += comparison.same || 0;
      totals.compared += comparison.compared || 0;
      if (comparison.referenceLabel) totals.referenceLabel = comparison.referenceLabel;
    }
    return totals;
  });

  return (
    <View style={{ gap: 18 }}>
      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <View>
          <View style={styles.headingRow}>
            <Text style={styles.heading}>{heading}</Text>
            {totalStudents > 0 ? (
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {totalStudents} {totalStudents === 1 ? "student" : "students"}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.description}>
            Aggregate academic assessment levels of the {populationLabel} under this{" "}
            {scopeLabel}
            {entityName ? ` (${entityName})` : ""}. Reading fluency level is assigned
            to the highest category the student qualifies in (≥70% marks).
          </Text>
        </View>

        <View style={styles.controlRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.controlLabel}>View</Text>
            <View style={styles.viewToggle}>
              {[
                { key: "levels", label: "Levels" },
                { key: "growth", label: "Growth" },
              ].map((option) => {
                const active = view === option.key;
                return (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => setView(option.key as "levels" | "growth")}
                    style={[styles.viewToggleBtn, active && styles.viewToggleBtnActive]}
                  >
                    <Text
                      style={[
                        styles.viewToggleText,
                        active && styles.viewToggleTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.controlLabel}>Academic Session</Text>
            {sessionOptions.length ? (
              <EducationSelect
                value={session || report.session || ""}
                options={sessionOptions}
                onChange={setSession}
                title="Academic Session"
                variant="outlined"
              />
            ) : (
              <View style={styles.noSessionBox}>
                <Text style={styles.noSessionText}>No sessions found</Text>
              </View>
            )}
          </View>
        </View>

        <View>
          <Text style={styles.controlLabel}>Export</Text>
          <View style={{ gap: 8 }}>
            <TouchableOpacity
              disabled={exporting || totalStudents === 0}
              onPress={() => void exportLevels()}
              style={[
                styles.exportPrimary,
                (exporting || totalStudents === 0) && { opacity: 0.5 },
              ]}
            >
              <MaterialIcons name="download" size={16} color="#ffffff" />
              <Text style={styles.exportPrimaryText}>
                {exporting ? "Exporting..." : "Export Levels"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={exportingAssessments || totalStudents === 0}
              onPress={() => void exportAssessments()}
              style={[
                styles.exportSecondary,
                (exportingAssessments || totalStudents === 0) && { opacity: 0.5 },
              ]}
            >
              <MaterialIcons name="download" size={16} color={EDU.onSurface} />
              <Text style={styles.exportSecondaryText}>
                {exportingAssessments ? "Exporting..." : "Export Assessment Data"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {totalStudents === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyCardText}>
            No {isAfterSchool ? "after-school " : ""}students are currently assigned
            to this {scopeLabel}.
          </Text>
        </View>
      ) : allUnassessed ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyCardText}>
            No academic assessments recorded yet for{" "}
            {isAfterSchool ? "after-school students in " : ""}session{" "}
            <Text style={{ fontWeight: "700", color: EDU.onSurface }}>
              {report.session}
            </Text>
            .
          </Text>
        </View>
      ) : view === "growth" ? (
        <View style={{ gap: 16 }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Phase-over-Phase Growth</Text>
            <Text style={styles.cardSubtitle}>
              Each phase is compared with its predecessor: Baseline vs the previous
              session&apos;s Endline, Midline vs Baseline, Endline vs Midline.
              Summary counts are summed across all subjects.
            </Text>
            <View style={{ gap: 10 }}>
              {growthSummary.map((growth) => {
                const meta = PHASE_META[growth.phase];
                return (
                  <View
                    key={growth.phase}
                    style={[styles.phaseBox, { borderColor: meta.border }]}
                  >
                    <View style={[styles.phaseBadge, { backgroundColor: meta.bg, alignSelf: "flex-start" }]}>
                      <Text style={[styles.phaseBadgeText, { color: meta.fg }]}>
                        {meta.label}
                      </Text>
                    </View>
                    <Text style={styles.referenceText}>
                      {growth.referenceLabel
                        ? `vs ${growth.referenceLabel}`
                        : "No previous session data"}
                    </Text>
                    <Text style={styles.growthImproved}>
                      <Text style={{ color: "#16a34a" }}>{growth.improved}</Text>{" "}
                      improved
                    </Text>
                    <Text style={styles.growthLine}>
                      <Text style={{ color: "#ef4444", fontWeight: "600" }}>
                        {growth.declined}
                      </Text>{" "}
                      declined · {growth.same} same · {growth.compared} compared
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {sections.map((section) => (
            <View key={section.key} style={styles.card}>
              <View style={styles.sectionTitleRow}>
                <MaterialIcons
                  name={section.kind === "READING_FLUENCY" ? "menu-book" : "book"}
                  size={18}
                  color={EDU.primary}
                />
                <Text style={styles.cardTitle}>{section.title}</Text>
              </View>
              <View style={{ gap: 10 }}>
                {PHASE_ORDER.map((phase) => {
                  const meta = PHASE_META[phase];
                  const comparison = section.comparison?.[phase];
                  return (
                    <View
                      key={phase}
                      style={[styles.phaseBox, { borderColor: meta.border }]}
                    >
                      <View style={[styles.phaseBadge, { backgroundColor: meta.bg, alignSelf: "flex-start" }]}>
                        <Text style={[styles.phaseBadgeText, { color: meta.fg }]}>
                          {meta.label}
                        </Text>
                      </View>
                      <Text style={styles.referenceText}>
                        {comparison?.referenceLabel
                          ? `vs ${comparison.referenceLabel}`
                          : "No previous session data"}
                      </Text>
                      {!comparison || (comparison.compared || 0) === 0 ? (
                        <Text style={styles.notEnoughText}>
                          Not enough comparable data.
                        </Text>
                      ) : (
                        <>
                          <Text style={styles.growthImproved}>
                            <Text style={{ color: "#16a34a" }}>
                              {comparison.improved || 0}
                            </Text>{" "}
                            <Text style={styles.growthLine}>improved</Text>
                          </Text>
                          <Text style={styles.growthLine}>
                            <Text style={{ color: "#ef4444", fontWeight: "600" }}>
                              {comparison.declined || 0}
                            </Text>{" "}
                            declined · {comparison.same || 0} same ·{" "}
                            {comparison.compared || 0} compared
                          </Text>
                          {(comparison.transitions || []).length > 0 ? (
                            <View style={styles.transitions}>
                              {(comparison.transitions || []).map((transition, index) => {
                                const up = transition.direction === "up";
                                return (
                                  <View key={index} style={styles.transitionRow}>
                                    <Text
                                      numberOfLines={1}
                                      style={[
                                        styles.transitionLabel,
                                        { color: up ? "#15803d" : "#ef4444" },
                                      ]}
                                    >
                                      {levelLabel(section, transition.from)} →{" "}
                                      {levelLabel(section, transition.to)}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.transitionCount,
                                        { color: up ? "#15803d" : "#ef4444" },
                                      ]}
                                    >
                                      {transition.count}
                                    </Text>
                                  </View>
                                );
                              })}
                            </View>
                          ) : null}
                        </>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {sections.map((section) => {
            const rows = buildRows(section);
            return (
              <View key={section.key} style={styles.card}>
                <View style={styles.sectionTitleRow}>
                  <MaterialIcons
                    name={section.kind === "READING_FLUENCY" ? "menu-book" : "book"}
                    size={18}
                    color={EDU.primary}
                  />
                  <Text style={styles.cardTitle}>{section.title}</Text>
                </View>
                <View style={{ gap: 10 }}>
                  {PHASE_ORDER.map((phase) => {
                    const meta = PHASE_META[phase];
                    const phaseData = section.phases?.[phase] || { counts: {}, assessed: 0 };
                    const noteKey = `${phase}|${section.key}`;
                    const note = report.notes?.[noteKey] || "";
                    const isEditing =
                      editingNote?.phase === phase && editingNote?.key === section.key;
                    return (
                      <View
                        key={phase}
                        style={[styles.phaseBox, { borderColor: meta.border }]}
                      >
                        <View style={[styles.phaseBadge, { backgroundColor: meta.bg, alignSelf: "flex-start" }]}>
                          <Text style={[styles.phaseBadgeText, { color: meta.fg }]}>
                            {meta.label}
                          </Text>
                        </View>

                        <View style={{ marginTop: 8 }}>
                          {rows.length === 0 ? (
                            <Text style={styles.notEnoughText}>No levels configured.</Text>
                          ) : (
                            rows.map((row) => (
                              <View key={row.key} style={styles.levelRow}>
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.levelLabel,
                                    row.below && { fontStyle: "italic" },
                                  ]}
                                >
                                  {row.label}
                                </Text>
                                <Text
                                  style={[
                                    styles.levelCount,
                                    {
                                      color: row.below
                                        ? EDU.onSurfaceVariant
                                        : EDU.primary,
                                    },
                                  ]}
                                >
                                  {phaseData.counts?.[row.key] ?? 0}
                                </Text>
                              </View>
                            ))
                          )}
                        </View>

                        <Text style={styles.assessedText}>
                          {phaseData.assessed || 0} student
                          {(phaseData.assessed || 0) === 1 ? "" : "s"} assessed
                        </Text>

                        <View style={styles.noteWrap}>
                          {isEditing ? (
                            <View style={{ gap: 6 }}>
                              <TextInput
                                autoFocus
                                multiline
                                value={editingNote?.value || ""}
                                onChangeText={(value) =>
                                  setEditingNote((prev) =>
                                    prev ? { ...prev, value } : prev,
                                  )
                                }
                                placeholder="Note any anomalies for this round..."
                                placeholderTextColor="rgba(61,73,69,0.6)"
                                style={styles.noteInput}
                              />
                              <View style={styles.noteActions}>
                                <TouchableOpacity
                                  disabled={savingKey === noteKey}
                                  onPress={() => setEditingNote(null)}
                                  style={styles.noteCancelBtn}
                                >
                                  <Text style={styles.noteCancelText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  disabled={savingKey === noteKey}
                                  onPress={() => void saveNote(phase, section.key)}
                                  style={styles.noteSaveBtn}
                                >
                                  <Text style={styles.noteSaveText}>
                                    {savingKey === noteKey ? "Saving..." : "Save"}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          ) : (
                            <View
                              style={[
                                styles.noteDisplay,
                                !note && styles.noteDisplayEmpty,
                              ]}
                            >
                              {note ? (
                                <View style={styles.noteRow}>
                                  <Text style={styles.noteText}>{note}</Text>
                                  {canEditNotes ? (
                                    <TouchableOpacity
                                      onPress={() =>
                                        setEditingNote({
                                          phase,
                                          key: section.key,
                                          value: note,
                                        })
                                      }
                                    >
                                      <Text style={styles.noteEditLink}>Edit</Text>
                                    </TouchableOpacity>
                                  ) : null}
                                </View>
                              ) : canEditNotes ? (
                                <TouchableOpacity
                                  onPress={() =>
                                    setEditingNote({
                                      phase,
                                      key: section.key,
                                      value: "",
                                    })
                                  }
                                  style={styles.addNoteRow}
                                >
                                  <MaterialIcons
                                    name="edit-note"
                                    size={14}
                                    color={EDU.onSurfaceVariant}
                                  />
                                  <Text style={styles.addNoteText}>Add note</Text>
                                </TouchableOpacity>
                              ) : (
                                <Text style={styles.noNoteText}>No note</Text>
                              )}
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  loadingBox: { alignItems: "center", paddingVertical: 44, gap: 8 },
  loadingText: { fontSize: 12.5, color: EDU.onSurfaceVariant },
  errorCenter: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    textAlign: "center",
    color: EDU.error,
    fontSize: 13,
    fontWeight: "600",
  },
  errorBanner: {
    backgroundColor: "rgba(186,26,26,0.1)",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorBannerText: { fontSize: 12, fontWeight: "600", color: EDU.error },
  headingRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  heading: { fontSize: 18, fontWeight: "700", color: EDU.onSurface },
  countBadge: {
    backgroundColor: "rgba(0,104,87,0.1)",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  description: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  controlRow: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  controlLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  viewToggle: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    overflow: "hidden",
    minHeight: 34,
  },
  viewToggleBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: EDU.surface,
  },
  viewToggleBtnActive: { backgroundColor: EDU.primary },
  viewToggleText: { fontSize: 12, fontWeight: "600", color: EDU.onSurfaceVariant },
  viewToggleTextActive: { color: "#ffffff" },
  noSessionBox: {
    minHeight: 34,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  noSessionText: { fontSize: 13, color: EDU.onSurfaceVariant },
  exportPrimary: {
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 12,
  },
  exportPrimaryText: { fontSize: 12, fontWeight: "600", color: "#ffffff" },
  exportSecondary: {
    minHeight: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 12,
  },
  exportSecondaryText: { fontSize: 12, fontWeight: "600", color: EDU.onSurface },
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: EDU.surfaceContainerLowest,
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  emptyCardText: {
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: EDU.onSurface },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 12,
  },
  cardSubtitle: {
    marginTop: 3,
    marginBottom: 14,
    fontSize: 12,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  phaseBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 11,
    backgroundColor: "rgba(243,244,245,0.4)",
  },
  phaseBadge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  phaseBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  referenceText: {
    marginTop: 6,
    marginBottom: 4,
    fontSize: 10.5,
    color: EDU.onSurfaceVariant,
  },
  notEnoughText: { fontSize: 12, color: EDU.onSurfaceVariant },
  growthImproved: {
    marginTop: 3,
    fontSize: 14,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  growthLine: { fontSize: 11.5, color: EDU.onSurfaceVariant },
  transitions: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.1)",
    gap: 4,
  },
  transitionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  transitionLabel: { flex: 1, fontSize: 11.5 },
  transitionCount: { fontSize: 11.5, fontWeight: "700" },
  levelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 2,
  },
  levelLabel: { flex: 1, fontSize: 12, color: EDU.onSurfaceVariant },
  levelCount: { fontSize: 14, fontWeight: "700" },
  assessedText: {
    marginTop: 9,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.1)",
    fontSize: 10.5,
    color: EDU.onSurfaceVariant,
  },
  noteWrap: { marginTop: 7 },
  noteDisplay: {
    borderRadius: 8,
    backgroundColor: EDU.surface,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  noteDisplayEmpty: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: EDU.outlineVariant,
  },
  noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  noteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
  },
  noteEditLink: { fontSize: 10.5, fontWeight: "600", color: EDU.primary },
  addNoteRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  addNoteText: { fontSize: 11.5, color: EDU.onSurfaceVariant },
  noNoteText: { fontSize: 11, color: "rgba(61,73,69,0.6)" },
  noteInput: {
    minHeight: 58,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 8,
    backgroundColor: EDU.surface,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 12,
    color: EDU.onSurface,
    textAlignVertical: "top",
  },
  noteActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 7,
  },
  noteCancelBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  noteCancelText: { fontSize: 10.5, fontWeight: "600", color: EDU.onSurfaceVariant },
  noteSaveBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: EDU.primary,
  },
  noteSaveText: { fontSize: 10.5, fontWeight: "600", color: "#ffffff" },
});
