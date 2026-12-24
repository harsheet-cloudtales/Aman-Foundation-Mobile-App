import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  surveyTemplateApi,
  type SurveyTemplateSummary,
} from "@/lib/services/surveyTemplates";
import { clearSurveyTemplateCache } from "@/lib/useSurveyTemplate";
import { ADMIN } from "./theme";
import {
  AdminConfirm,
  AdminLoading,
  AdminNotice,
  AdminPill,
} from "./AdminUI";
import { SurveyTemplateEditor } from "./SurveyTemplateEditor";

function formatUpdated(value?: string | null) {
  if (!value) return "Using built-in defaults";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Last saved recently";
    return `Last saved ${date.toLocaleString()}`;
  } catch {
    return "Last saved recently";
  }
}

export function SurveyTemplatesTab() {
  const toast = useToast();
  const [surveys, setSurveys] = useState<SurveyTemplateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [template, setTemplate] = useState<any | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<SurveyTemplateSummary | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadSurveys = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await surveyTemplateApi.list();
      if (response.success === false) {
        throw new Error(response.error || "Failed to load surveys");
      }
      setSurveys(response.data || []);
      setError("");
    } catch (err) {
      setError(errorMessage(err, "Failed to load surveys"));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSurveys();
  }, [loadSurveys]);

  const openEditor = async (survey: SurveyTemplateSummary) => {
    setLoadingKey(survey.key);
    setError("");
    try {
      const response = await surveyTemplateApi.get(survey.key);
      if (response.success === false) {
        throw new Error(response.error || "Failed to load survey");
      }
      setTemplate(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load survey"));
    } finally {
      setLoadingKey(null);
    }
  };

  const resetSurvey = async () => {
    if (!resetTarget) return;
    const target = resetTarget;
    setResetting(true);
    try {
      const response = await surveyTemplateApi.reset(target.key);
      if (response.success === false) {
        throw new Error(response.error || "Failed to reset survey");
      }
      clearSurveyTemplateCache(target.key);
      toast.success(`${target.label} restored to defaults.`);
      setResetTarget(null);
      await loadSurveys(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to reset survey"));
      setResetTarget(null);
    } finally {
      setResetting(false);
    }
  };

  if (template) {
    return (
      <SurveyTemplateEditor
        initialTemplate={template}
        onCancel={() => setTemplate(null)}
        onSaved={async () => {
          setTemplate(null);
          await loadSurveys(true);
        }}
      />
    );
  }

  if (loading) {
    return <AdminLoading label="Loading survey templates..." />;
  }

  return (
    <View>
      <Text style={styles.heading}>Survey Templates</Text>
      <Text style={styles.description}>
        Edit the questions, options and conditional follow-ups shown to Fellows. Changes apply to
        new responses immediately; previously submitted answers remain viewable.
      </Text>

      {error ? (
        <View style={{ marginTop: 12 }}>
          <AdminNotice message={error} onRetry={() => void loadSurveys()} />
        </View>
      ) : null}

      {surveys.map((survey) => (
        <View key={survey.key} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.iconBox}>
              <MaterialIcons
                name={(survey.icon || "assignment") as never}
                size={21}
                color={ADMIN.mint}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{survey.label}</Text>
              <Text style={styles.cardDescription}>{survey.description}</Text>
            </View>
          </View>

          <View style={styles.chips}>
            <View style={styles.countChip}>
              <Text style={styles.countChipText}>{survey.questionCount} questions</Text>
            </View>
            <View
              style={[
                styles.statusChip,
                survey.customized ? styles.customizedChip : styles.defaultChip,
              ]}
            >
              <Text
                style={[
                  styles.statusChipText,
                  { color: survey.customized ? ADMIN.mint : ADMIN.amber },
                ]}
              >
                {survey.customized ? "Customised" : "Default"}
              </Text>
            </View>
          </View>

          <Text style={styles.updatedText}>
            {formatUpdated(survey.updatedAt)}
            {survey.updatedBy ? ` · ${survey.updatedBy}` : ""}
          </Text>

          <View style={styles.actions}>
            <AdminPill
              label="Edit Survey"
              icon="edit"
              tone="emerald"
              loading={loadingKey === survey.key}
              disabled={Boolean(loadingKey) && loadingKey !== survey.key}
              onPress={() => void openEditor(survey)}
            />
            {survey.customized ? (
              <AdminPill
                label="Reset to Default"
                icon="restart-alt"
                tone="rose"
                onPress={() => setResetTarget(survey)}
              />
            ) : null}
          </View>
        </View>
      ))}

      <AdminConfirm
        visible={Boolean(resetTarget)}
        title="Reset survey to default"
        message={`Reset "${resetTarget?.label || "this survey"}" to its built-in questions? Any custom wording, options and ordering will be lost.`}
        confirmText="Reset"
        danger
        loading={resetting}
        onCancel={() => setResetTarget(null)}
        onConfirm={resetSurvey}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { color: ADMIN.text, fontSize: 17, fontWeight: "900" },
  description: { color: ADMIN.muted, fontSize: 11.5, lineHeight: 18, marginTop: 4 },
  card: {
    backgroundColor: ADMIN.card,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 18,
    padding: 15,
    marginTop: 13,
    gap: 11,
    shadowColor: "#0f172a",
    shadowOpacity: 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 11 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(4,120,87,0.09)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { color: ADMIN.text, fontSize: 14, fontWeight: "900" },
  cardDescription: { color: ADMIN.muted, fontSize: 11.5, lineHeight: 17, marginTop: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  countChip: {
    borderRadius: 5,
    backgroundColor: ADMIN.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  countChipText: {
    color: ADMIN.muted,
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  statusChip: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 4 },
  customizedChip: { backgroundColor: "rgba(4,120,87,0.08)" },
  defaultChip: { backgroundColor: "rgba(180,83,9,0.08)" },
  statusChipText: {
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  updatedText: { color: ADMIN.dim, fontSize: 10, lineHeight: 15 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: ADMIN.divider,
  },
});
