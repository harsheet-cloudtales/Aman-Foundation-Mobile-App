import SurveyFormRenderer from "@/components/surveys/SurveyFormRenderer";
import { SurveyResponseView } from "@/components/surveys/SurveyResponseView";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api, ApiError } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/format";
import {
  exportEngagementSurveyPdf,
  exportPostFellowshipSurveyPdf,
} from "@/lib/surveyExport";
import { useSurveyTemplate } from "@/lib/useSurveyTemplate";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type SurveyKind = "ENGAGEMENT" | "POST_FELLOWSHIP";

const CONFIG: Record<
  SurveyKind,
  {
    endpointSuffix: string;
    title: string;
    cardTitle: string;
    fillLabel: string;
    detailEmpty: string;
    profileEmpty: string;
    successMessage: string;
    deleteMessage: string;
    submitLabel: string;
  }
> = {
  ENGAGEMENT: {
    endpointSuffix: "engagement-surveys",
    title: "Engagement Survey",
    cardTitle: "Engagement Survey",
    fillLabel: "Fill Engagement Survey",
    detailEmpty: "No engagement surveys submitted yet.",
    profileEmpty:
      "No engagement surveys submitted yet. Click “Fill Engagement Survey” to complete your first survey.",
    successMessage: "Engagement survey submitted successfully!",
    deleteMessage: "Delete this engagement survey?",
    submitLabel: "Submit Survey",
  },
  POST_FELLOWSHIP: {
    endpointSuffix: "post-fellowship-survey",
    title: "Post Fellowship Survey",
    cardTitle: "Post Fellowship Survey",
    fillLabel: "Fill Post Fellowship Survey",
    detailEmpty: "No Post Fellowship surveys submitted yet.",
    profileEmpty:
      "No Post Fellowship surveys submitted yet. Click “Fill Post Fellowship Survey” to complete your first survey.",
    successMessage: "Post Fellowship survey submitted successfully!",
    deleteMessage: "Delete this post fellowship survey?",
    submitLabel: "Submit Survey",
  },
};

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

/**
 * Engagement / Post Fellowship survey section used on both the fellow detail
 * page (`variant="detail"`) and the fellow's own profile (`variant="profile"`).
 * Mirrors the web app's survey tabs: list cards, PDF export, response viewer,
 * admin-only delete on fellow detail, and fill form on profile.
 */
export function FellowSurveysSection({
  kind,
  fellowId,
  fellowName,
  variant = "detail",
  allowFill = false,
  canDelete = false,
}: {
  kind: SurveyKind;
  fellowId: string;
  fellowName?: string | null;
  variant?: "detail" | "profile";
  allowFill?: boolean;
  canDelete?: boolean;
}) {
  const config = CONFIG[kind];
  const toast = useToast();
  const endpoint = `/api/fellows/${fellowId}/${config.endpointSuffix}`;
  const { template, error: templateError } = useSurveyTemplate(kind);

  const [surveys, setSurveys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [viewingSurvey, setViewingSurvey] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  const load = useCallback(async () => {
    if (!fellowId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data?: any[] }>(endpoint);
      setSurveys(response.data || []);
    } catch (err) {
      console.error("Failed to load surveys:", err);
      setError(errorMessage(err, "Could not load surveys."));
    } finally {
      setLoading(false);
    }
  }, [endpoint, fellowId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (surveyDate: string, responses: Record<string, any>) => {
    try {
      const response = await api.post<{
        success: boolean;
        data?: any;
        error?: string;
      }>(endpoint, { surveyDate, responses });
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to submit survey");
      }
      setSurveys((prev) => [response.data, ...prev]);
      setShowForm(false);
      toast.success(config.successMessage);
    } catch (err) {
      console.error("Failed to submit survey:", err);
      toast.error(
        getApiErrorMessage(err, "An error occurred while submitting the survey."),
      );
    }
  };

  const handleExport = async (survey: any) => {
    try {
      if (kind === "ENGAGEMENT") {
        await exportEngagementSurveyPdf(survey, fellowName, template);
      } else {
        await exportPostFellowshipSurveyPdf(survey, fellowName, template);
      }
    } catch (err) {
      console.error("Failed to export survey PDF:", err);
      toast.error(errorMessage(err, "Could not export survey PDF."));
    }
  };

  const deleteSurvey = async (target: any) => {
    try {
      const response = await api.del<{ success: boolean }>(`${endpoint}/${target.id}`);
      if (response.success === false) throw new Error("Failed to delete survey");
      setSurveys((prev) => prev.filter((survey) => survey.id !== target.id));
      toast.success("Survey deleted");
    } catch (err) {
      console.error("Failed to delete survey:", err);
      toast.error(errorMessage(err, "Failed to delete survey"));
    }
  };

  const renderSurveyList = () => {
    if (loading) return <LoadingState label="Loading surveys..." />;
    if (error) return <ErrorNotice message={error} onRetry={() => void load()} />;
    if (surveys.length === 0) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyBoxText}>
            {variant === "profile" ? config.profileEmpty : config.detailEmpty}
          </Text>
        </View>
      );
    }
    return (
      <View style={{ gap: 16 }}>
        {surveys.map((survey) => (
          <View key={survey.id} style={styles.surveyCard}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.surveyTitle}>{config.cardTitle}</Text>
              <Text style={styles.surveyDate}>{formatDate(survey.surveyDate)}</Text>
            </View>
            <View style={styles.actions}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.iconButton}
                onPress={() => void handleExport(survey)}
                accessibilityLabel="Export as PDF"
              >
                <MaterialIcons name="download" size={22} color="#3d4945" />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.iconButton}
                onPress={() => setViewingSurvey(survey)}
                accessibilityLabel="View Responses"
              >
                <MaterialIcons name="visibility" size={22} color="#3d4945" />
              </TouchableOpacity>
              {canDelete ? (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.iconButton}
                  onPress={() => setDeleteTarget(survey)}
                  accessibilityLabel="Delete survey"
                >
                  <MaterialIcons name="delete" size={22} color="#3d4945" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    );
  };

  const renderFormCard = () => (
    <View style={styles.formCard}>
      {template ? (
        <SurveyFormRenderer
          template={template}
          onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)}
          submitLabel={config.submitLabel}
        />
      ) : templateError ? (
        <Text style={styles.templateError}>{templateError}</Text>
      ) : (
        <View style={styles.templateLoading}>
          <ActivityIndicator color="#006857" />
        </View>
      )}
    </View>
  );

  const modals = (
    <>
      {viewingSurvey ? (
        <SurveyResponseView
          survey={viewingSurvey}
          template={template}
          error={templateError}
          title={config.cardTitle}
          onClose={() => setViewingSurvey(null)}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Survey"
        message={config.deleteMessage}
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          if (target) void deleteSurvey(target);
        }}
      />
    </>
  );

  if (variant === "detail") {
    return (
      <View style={{ gap: 24 }}>
        <Text style={styles.detailTitle}>{config.title}</Text>
        {renderSurveyList()}
        {modals}
      </View>
    );
  }

  return (
    <View style={{ gap: 24 }}>
      {showForm ? (
        renderFormCard()
      ) : (
        <>
          <View style={styles.profileHeader}>
            <Text style={styles.profileTitle}>{config.title}</Text>
            {allowFill ? (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.fillButton}
                onPress={() => setShowForm(true)}
              >
                <MaterialIcons name="add" size={16} color="#ffffff" />
                <Text style={styles.fillButtonText}>{config.fillLabel}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {renderSurveyList()}
        </>
      )}
      {modals}
    </View>
  );
}

const styles = StyleSheet.create({
  detailTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#191c1d",
  },
  profileHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  profileTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: "#191c1d",
    flex: 1,
  },
  fillButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#006857",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  fillButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  emptyBox: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 32,
    alignItems: "center",
  },
  emptyBoxText: {
    fontSize: 16,
    lineHeight: 24,
    color: "#3d4945",
    textAlign: "center",
  },
  surveyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  surveyTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: "#191c1d",
  },
  surveyDate: {
    fontSize: 12,
    lineHeight: 16,
    color: "#3d4945",
    marginTop: 4,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  formCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 24,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  templateLoading: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
  },
  templateError: {
    fontSize: 14,
    lineHeight: 20,
    color: "#ef4444",
    paddingVertical: 24,
  },
});
