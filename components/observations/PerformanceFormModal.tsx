import {
  DEFAULT_RATING_FIELDS,
  RATING_OPTIONS,
  SUBJECT_OPTIONS,
  computeOverallScore,
  observationDateKey,
  type FellowOption,
  type FellowPerformance,
  type FellowPerformancePayload,
  type RatingCategory,
} from "@/lib/observations";
import { observationsApi } from "@/lib/services/observations";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { getISTDateKey } from "@/lib/time";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ActionButton, OBS } from "./shared";

const SUBJECT_OPTIONS_LIST = SUBJECT_OPTIONS.map((subject) => ({
  label: subject,
  value: subject,
}));

const RATING_SELECT_OPTIONS = RATING_OPTIONS.map((rating) => ({
  label: String(rating),
  value: String(rating),
}));

function initialRatings(performance: FellowPerformance | null): Record<string, string> {
  const next: Record<string, string> = {};
  if (performance?.ratings && Object.keys(performance.ratings).length) {
    for (const [key, value] of Object.entries(performance.ratings)) {
      if (value !== null && value !== undefined && value !== "") {
        next[key] = String(value);
      }
    }
    return next;
  }
  if (performance) {
    for (const field of DEFAULT_RATING_FIELDS) {
      const value = performance[field.key];
      if (value !== null && value !== undefined && value !== "") {
        next[field.key] = String(value);
      }
    }
  }
  return next;
}

export function PerformanceFormModal({
  performance,
  fellows,
  categories,
  onClose,
  onSave,
}: {
  performance: FellowPerformance | null;
  fellows: FellowOption[];
  categories: RatingCategory[];
  onClose: () => void;
  onSave: (saved: FellowPerformance) => void;
}) {
  const toast = useToast();
  const isNew = !performance;

  const initialSubject = performance?.subject || "";
  const initialSubjectIsOther =
    Boolean(initialSubject) &&
    !(SUBJECT_OPTIONS as readonly string[]).includes(initialSubject);

  const [date, setDate] = useState(() =>
    performance?.date ? observationDateKey(performance.date) : getISTDateKey(),
  );
  const [fellowId, setFellowId] = useState(
    performance?.fellowId || performance?.fellow?.id || "",
  );
  const [classGroup, setClassGroup] = useState(performance?.classGroup || "");
  const [subjectSelect, setSubjectSelect] = useState(
    initialSubjectIsOther ? "Other" : initialSubject,
  );
  const [subjectOther, setSubjectOther] = useState(
    initialSubjectIsOther ? initialSubject : "",
  );
  const [ratings, setRatings] = useState<Record<string, string>>(() =>
    initialRatings(performance),
  );
  const [strength, setStrength] = useState(performance?.strength || "");
  const [aod, setAod] = useState(performance?.aod || "");
  const [trend, setTrend] = useState(performance?.trend || "");
  const [saving, setSaving] = useState(false);

  const overallScore = computeOverallScore(ratings, categories);

  const updateRating = (key: string, value: string) => {
    setRatings((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    if (saving) return;
    if (!fellowId) {
      toast.error("Please select a fellow");
      return;
    }
    if (!subjectSelect) {
      toast.error("Please select a subject");
      return;
    }
    const subject = subjectSelect === "Other" ? subjectOther.trim() : subjectSelect;
    if (!subject) {
      toast.error("Please enter the subject");
      return;
    }
    if (!categories.length) {
      toast.error("Please add at least one rating category");
      return;
    }
    const missing = categories.find((category) => !ratings[category.key]);
    if (missing) {
      toast.error(`Please rate ${missing.label}`);
      return;
    }
    if (!date) {
      toast.error("Please select a date");
      return;
    }

    const numericRatings: Record<string, number> = {};
    for (const category of categories) {
      numericRatings[category.key] = Number(ratings[category.key]);
    }

    const payload: FellowPerformancePayload = {
      fellowId,
      date,
      classGroup,
      subject,
      ratings: numericRatings,
      strength,
      aod,
      trend,
    };

    setSaving(true);
    try {
      const response = isNew
        ? await observationsApi.createFellowPerformance(payload)
        : await observationsApi.updateFellowPerformance(performance.id, payload);
      if (response.success) {
        toast.success(
          isNew ? "Fellow performance saved!" : "Fellow performance updated!",
        );
        onSave(response.data);
      } else {
        toast.error(response.error || "Failed to save fellow performance");
      }
    } catch (error) {
      toast.error(errorMessage(error, "An error occurred while saving"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible
      title={isNew ? "Add Fellow Performance" : "Edit Fellow Performance"}
      subtitle="Classroom observation and performance tracking"
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <ActionButton
            title={saving ? "Saving..." : isNew ? "Save Performance" : "Update Performance"}
            onPress={() => void handleSave()}
            variant="primary"
            loading={saving}
            disabled={saving}
            style={styles.footerButton}
          />
          <ActionButton
            title="Close"
            onPress={onClose}
            variant="outline"
            disabled={saving}
            style={styles.footerButton}
          />
        </View>
      }
    >
      <View style={{ gap: 2 }}>
        <WebDateField label="Date" required value={date} onChange={setDate} />

        <WebSelectField
          label="Fellow Name"
          required
          value={fellowId}
          onChange={setFellowId}
          options={fellows.map((fellow) => ({
            value: fellow.id,
            label: `${fellow.name}${fellow.email ? ` (${fellow.email})` : ""}`,
          }))}
          placeholder="Select fellow..."
          searchPlaceholder="Search fellows..."
          emptyText="No fellows found"
          searchable
          presentation="inline"
        />

        <WebTextField
          label="Class Group"
          value={classGroup}
          onChangeText={setClassGroup}
          placeholder="e.g. Class 5 - A"
          autoCapitalize="words"
        />

        <WebSelectField
          label="Subject"
          required
          value={subjectSelect}
          onChange={setSubjectSelect}
          options={SUBJECT_OPTIONS_LIST}
          placeholder="Select subject..."
          searchable={false}
          presentation="inline"
        />
        {subjectSelect === "Other" ? (
          <WebTextField
            value={subjectOther}
            onChangeText={setSubjectOther}
            placeholder="Enter subject"
            accessibilityLabel="Enter subject"
          />
        ) : null}
      </View>

      <View style={styles.ratingsCard}>
        <View style={styles.ratingsHeader}>
          <Text style={styles.ratingsTitle}>Ratings (1 - 4)</Text>
          <View style={styles.overallWrap}>
            <Text style={styles.overallLabel}>OVERALL SCORE</Text>
            <View style={styles.overallPill}>
              <Text style={styles.overallScore}>{overallScore || "—"}</Text>
            </View>
          </View>
        </View>

        {categories.map((category) => (
          <WebSelectField
            key={category.key}
            label={category.label}
            required
            value={ratings[category.key] ?? ""}
            onChange={(value) => updateRating(category.key, value)}
            options={RATING_SELECT_OPTIONS}
            placeholder="Select..."
            searchable={false}
            presentation="inline"
            compact
            containerStyle={{ marginBottom: 10 }}
          />
        ))}
        {categories.length === 0 ? (
          <Text style={styles.noCategories}>
            No rating categories configured. Use “Manage Ratings” to add categories.
          </Text>
        ) : null}
      </View>

      <WebTextField
        label="Strength"
        value={strength}
        onChangeText={setStrength}
        placeholder="Key strengths observed..."
        multiline
      />
      <WebTextField
        label="AOD (Area of Development)"
        value={aod}
        onChangeText={setAod}
        placeholder="Areas for improvement..."
        multiline
      />
      <WebTextField
        label="Trend"
        value={trend}
        onChangeText={setTrend}
        placeholder="Progress trend..."
        multiline
        containerStyle={{ marginBottom: 0 }}
      />
    </WebModal>
  );
}

const styles = StyleSheet.create({
  // Web modal footer uses flex-col-reverse below the sm breakpoint: primary
  // action on top, Close underneath, each full width.
  footer: { flexDirection: "column", gap: 8 },
  footerButton: { width: "100%" },
  ratingsCard: {
    backgroundColor: OBS.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    padding: 16,
    marginTop: 4,
    marginBottom: 18,
  },
  ratingsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 14,
  },
  ratingsTitle: { fontSize: 15.5, fontWeight: "700", color: OBS.onSurface },
  overallWrap: { flexDirection: "row", alignItems: "center", gap: 8 },
  overallLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: OBS.onSurfaceVariant,
    letterSpacing: 0.5,
  },
  overallPill: {
    minWidth: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  overallScore: { fontSize: 13.5, fontWeight: "700", color: OBS.primary },
  noCategories: { fontSize: 13, lineHeight: 19, color: OBS.onSurfaceVariant },
});
