import { WebSelectField } from "@/components/ui/FormFields";
import { useToast } from "@/context/ToastContext";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
  LDJC_LEVELS,
  LDJC_PHASE,
  LDJC_PHASE_LABELS,
  LDJC_QUESTIONS,
  LDJC_RATING_OPTIONS,
  LDJC_SECTIONS,
  LDJC_STATUS,
  LDJC_STATUS_LABELS,
  LDJC_TITLE_CATEGORIES,
  getDefaultLdjcResponses,
  getLdjcQuestionPhase,
  type LdjcPhase,
} from "@/lib/ldjc";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  [LDJC_STATUS.DRAFT]: { bg: "#edeeef", fg: "#3d4945" },
  [LDJC_STATUS.SUBMITTED]: { bg: "#fc820c", fg: "#5e2c00" },
  [LDJC_STATUS.REVIEWED]: { bg: "#fef3c7", fg: "#92400e" },
  [LDJC_STATUS.PARTIALLY_LOCKED]: { bg: "#fef3c7", fg: "#78350f" },
  [LDJC_STATUS.LOCKED]: { bg: "#7cf8da", fg: "#00201a" },
};

export interface LdjcFormModalProps {
  fellowId: string;
  ldjcData: Record<string, any> | null;
  isManager?: boolean;
  locked?: boolean;
  canFinalize?: boolean;
  canContribute?: boolean;
  onClose: () => void;
  onSave?: (updated: Record<string, any>) => void;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

function ActionButton({
  title,
  onPress,
  variant,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant: "secondary" | "outlinePrimary" | "primary" | "emerald";
  disabled?: boolean;
}) {
  const palette = {
    secondary: { bg: "#ffffff", fg: "#191c1d", border: "#bccac4" },
    outlinePrimary: { bg: "#ffffff", fg: "#006857", border: "#006857" },
    primary: { bg: "#006857", fg: "#ffffff", border: "#006857" },
    emerald: { bg: "#047857", fg: "#ffffff", border: "#047857" },
  }[variant];

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionButton,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.actionButtonText, { color: palette.fg }]}>{title}</Text>
    </TouchableOpacity>
  );
}

function TitlesSelector({
  selected,
  onToggle,
  onLevelChange,
  readOnly,
}: {
  selected: { title: string; level: string }[];
  onToggle: (title: string) => void;
  onLevelChange: (title: string, level: string) => void;
  readOnly: boolean;
}) {
  const [openTitle, setOpenTitle] = useState<string | null>(null);

  return (
    <View style={{ gap: 16 }}>
      {Object.entries(LDJC_TITLE_CATEGORIES).map(([category, { label, count }]) => {
        const openItem =
          openTitle && openTitle.startsWith(category)
            ? selected.find((entry) => entry.title === openTitle)
            : null;

        return (
          <View key={category}>
            <Text style={styles.titlesCategoryLabel}>{label.toUpperCase()}</Text>
            <View style={styles.titlesWrap}>
              {Array.from({ length: count }, (_, index) => {
                const title = `${category}${index + 1}`;
                const item = selected.find((entry) => entry.title === title);
                const isSelected = Boolean(item);
                const isOpen = openTitle === title;

                return (
                  <View key={title} style={styles.titleGroup}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      disabled={readOnly}
                      onPress={() => {
                        if (openTitle === title) setOpenTitle(null);
                        onToggle(title);
                      }}
                      style={[
                        styles.titleChip,
                        isSelected && styles.titleChipSelected,
                        readOnly && { opacity: 0.6 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.titleChipText,
                          isSelected && styles.titleChipTextSelected,
                        ]}
                      >
                        {title}
                      </Text>
                    </TouchableOpacity>
                    {isSelected && item ? (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={readOnly}
                        onPress={() => setOpenTitle(isOpen ? null : title)}
                        style={[styles.levelTrigger, readOnly && { opacity: 0.6 }]}
                      >
                        <Text style={styles.levelTriggerText}>
                          {item.level || LDJC_LEVELS[0]}
                        </Text>
                        <MaterialIcons
                          name={isOpen ? "expand-less" : "expand-more"}
                          size={14}
                          color="#191c1d"
                        />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {!readOnly && openTitle && openTitle.startsWith(category) && openItem ? (
              <View style={styles.levelPanel}>
                {LDJC_LEVELS.map((level) => {
                  const active = openItem.level === level;
                  return (
                    <TouchableOpacity
                      key={level}
                      activeOpacity={0.75}
                      onPress={() => {
                        onLevelChange(openTitle, level);
                        setOpenTitle(null);
                      }}
                      style={styles.levelOption}
                    >
                      <Text
                        style={[
                          styles.levelOptionText,
                          active && { color: "#006857", fontWeight: "600" },
                        ]}
                      >
                        {level}
                      </Text>
                      {active ? (
                        <MaterialIcons name="check" size={14} color="#006857" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Full-screen LDJC conversation form, ported from the web app's
 * `components/LDJCForm.jsx`.
 */
export function LdjcFormModal({
  fellowId,
  ldjcData,
  isManager = false,
  locked = false,
  canFinalize = false,
  canContribute = true,
  onClose,
  onSave,
}: LdjcFormModalProps) {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const isNew = !ldjcData;

  const [responses, setResponses] = useState<Record<string, any>>(() => {
    if (ldjcData?.responses && typeof ldjcData.responses === "object") {
      return { ...getDefaultLdjcResponses(), ...ldjcData.responses };
    }
    return getDefaultLdjcResponses();
  });
  const [portfolioLink, setPortfolioLink] = useState(ldjcData?.portfolioLink || "");
  const [status, setStatus] = useState<string>(ldjcData?.status || LDJC_STATUS.DRAFT);
  const [saving, setSaving] = useState(false);
  const [confirmPhase, setConfirmPhase] = useState<LdjcPhase | null>(null);

  const midYearLocked =
    locked ||
    status === LDJC_STATUS.LOCKED ||
    Boolean(ldjcData?.midYearLockedAt);
  const endYearLocked =
    locked ||
    status === LDJC_STATUS.LOCKED ||
    Boolean(ldjcData?.endYearLockedAt);
  const fullyLocked = midYearLocked && endYearLocked;

  const isPhaseLocked = useCallback(
    (phase: string) => (phase === LDJC_PHASE.MID_YEAR ? midYearLocked : endYearLocked),
    [midYearLocked, endYearLocked],
  );

  const isPhaseReviewed = useCallback(
    (phase: string) => {
      const explicit =
        phase === LDJC_PHASE.MID_YEAR
          ? ldjcData?.midYearReviewedAt
          : ldjcData?.endYearReviewedAt;
      if (explicit) return true;
      const hasPhaseReview = Boolean(
        ldjcData?.midYearReviewedAt || ldjcData?.endYearReviewedAt,
      );
      return (
        !hasPhaseReview &&
        (Boolean(ldjcData?.reviewedAt) || ldjcData?.status === LDJC_STATUS.REVIEWED)
      );
    },
    [ldjcData],
  );

  const getSectionValue = (questionId: string, sectionKey: string): string => {
    if (!responses[questionId]) return "";
    const value = responses[questionId][sectionKey];
    return value || "";
  };

  const getTitlesValue = (questionId: string, sectionKey: string): { title: string; level: string }[] => {
    if (!responses[questionId]) return [];
    const value = responses[questionId][sectionKey];
    return Array.isArray(value) ? value : [];
  };

  const updateSection = (questionId: string, sectionKey: string, value: any) => {
    setResponses((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        [sectionKey]: value,
      },
    }));
  };

  const toggleTitle = (questionId: string, sectionKey: string, title: string) => {
    const current = getTitlesValue(questionId, sectionKey);
    const exists = current.find((item) => item.title === title);
    if (exists) {
      updateSection(
        questionId,
        sectionKey,
        current.filter((item) => item.title !== title),
      );
    } else {
      updateSection(questionId, sectionKey, [
        ...current,
        { title, level: LDJC_LEVELS[0] },
      ]);
    }
  };

  const updateTitleLevel = (
    questionId: string,
    sectionKey: string,
    title: string,
    level: string,
  ) => {
    const current = getTitlesValue(questionId, sectionKey);
    updateSection(
      questionId,
      sectionKey,
      current.map((item) => (item.title === title ? { ...item, level } : item)),
    );
  };

  const handleSave = async (newStatus: string) => {
    setSaving(true);
    try {
      const url = isNew
        ? `/api/fellows/${fellowId}/ldjc`
        : `/api/fellows/${fellowId}/ldjc/${ldjcData?.id}`;
      const body: Record<string, any> = {
        responses,
        status: newStatus,
        portfolioLink,
      };
      if (isNew) {
        body.date = new Date().toISOString();
      }

      const response = isNew
        ? await api.post<{ success: boolean; data?: Record<string, any>; error?: string }>(url, body)
        : await api.patch<{ success: boolean; data?: Record<string, any>; error?: string }>(url, body);

      if (response.success && response.data) {
        setStatus(newStatus);
        toast.success(
          newStatus === LDJC_STATUS.DRAFT
            ? "Draft saved. You can continue the conversation later."
            : "LDJC submitted successfully!",
        );
        onSave?.(response.data);
      } else {
        toast.error(response.error || "Failed to save");
      }
    } catch (err) {
      console.error("Save LDJC error:", err);
      toast.error(getApiErrorMessage(err, "An error occurred while saving"));
    } finally {
      setSaving(false);
    }
  };

  const handlePhaseReview = async (phase: LdjcPhase) => {
    setSaving(true);
    try {
      const response = await api.patch<{
        success: boolean;
        data?: Record<string, any>;
        error?: string;
      }>(`/api/fellows/${fellowId}/ldjc/${ldjcData?.id}`, {
        action: "review",
        phase,
        responses,
        portfolioLink,
      });

      if (response.success && response.data) {
        setStatus(
          midYearLocked || endYearLocked
            ? LDJC_STATUS.PARTIALLY_LOCKED
            : LDJC_STATUS.REVIEWED,
        );
        toast.success(
          `${LDJC_PHASE_LABELS[phase]} review saved. The fellow can continue the conversation.`,
        );
        onSave?.(response.data);
      } else {
        toast.error(response.error || "Failed to submit review");
      }
    } catch (err) {
      console.error("Phase review error:", err);
      toast.error(getApiErrorMessage(err, "An error occurred"));
    } finally {
      setSaving(false);
    }
  };

  const handleFinalSubmit = async (phase: LdjcPhase) => {
    setConfirmPhase(null);
    setSaving(true);
    try {
      const response = await api.patch<{
        success: boolean;
        data?: Record<string, any>;
        error?: string;
      }>(`/api/fellows/${fellowId}/ldjc/${ldjcData?.id}`, {
        action: "finalSubmit",
        phase,
        responses,
        portfolioLink,
      });

      if (response.success && response.data) {
        setStatus(phase === LDJC_PHASE.MID_YEAR ? LDJC_STATUS.PARTIALLY_LOCKED : LDJC_STATUS.LOCKED);
        toast.success(
          phase === LDJC_PHASE.MID_YEAR
            ? "Mid-Year LDJC section finalized and locked."
            : "End-of-Year LDJC section finalized. The record is now fully locked.",
        );
        onSave?.(response.data);
        if (phase === LDJC_PHASE.END_YEAR) onClose();
      } else {
        toast.error(response.error || "Failed to finalize LDJC");
      }
    } catch (err) {
      console.error("Final submit LDJC error:", err);
      toast.error(getApiErrorMessage(err, "An error occurred"));
    } finally {
      setSaving(false);
    }
  };

  const isManagerField = (question: (typeof LDJC_QUESTIONS)[number]) =>
    question.isManagerOnly === true;
  const canEditAllFields = canFinalize;

  const phaseStatusLabel = (phase: LdjcPhase) => {
    if (isPhaseLocked(phase)) return "Locked";
    if (isPhaseReviewed(phase)) return "Reviewed";
    if (status === LDJC_STATUS.SUBMITTED) return "Submitted";
    return "Open";
  };

  const phaseStatusStyle = (phase: LdjcPhase) => {
    if (isPhaseLocked(phase)) return { bg: "#7cf8da", fg: "#00201a" };
    if (isPhaseReviewed(phase)) return { bg: "#fef3c7", fg: "#92400e" };
    if (status === LDJC_STATUS.SUBMITTED) return { bg: "#fc820c", fg: "#5e2c00" };
    return { bg: "#edeeef", fg: "#3d4945" };
  };

  const phaseDescription = (phase: LdjcPhase) =>
    phase === LDJC_PHASE.MID_YEAR
      ? "Q1–Q7 · Goals, reflections and manager review"
      : "Q8–Q13 · Goals, reflections and manager review";

  const statusKey = STATUS_STYLES[status] ? status : LDJC_STATUS.DRAFT;
  const headerStatusStyle = STATUS_STYLES[statusKey];

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.screen}
      >
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle}>LDJC</Text>
            <Text style={styles.headerSubtitle}>
              Leadership Development Journey Conversation
            </Text>
            {ldjcData?.date ? (
              <Text style={styles.headerSubtitle}>{formatDate(ldjcData.date)}</Text>
            ) : null}
            <View style={styles.headerStatusRow}>
              <View style={[styles.headerStatusPill, { backgroundColor: headerStatusStyle.bg }]}>
                <Text style={[styles.headerStatusText, { color: headerStatusStyle.fg }]}>
                  {LDJC_STATUS_LABELS[status] || status}
                </Text>
              </View>
            </View>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
            hitSlop={8}
            accessibilityLabel="Close LDJC form"
          >
            <MaterialIcons name="close" size={24} color="#191c1d" />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={{ gap: 24 }}>
            {!canContribute && !fullyLocked ? (
              <View style={[styles.banner, styles.bannerViewOnly]}>
                <MaterialIcons name="visibility" size={22} color="#3d4945" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerTitle}>View only</Text>
                  <Text style={styles.bannerSubtitle}>
                    You can view this LDJC record but do not have permission to edit it.
                  </Text>
                </View>
              </View>
            ) : null}

            {fullyLocked ? (
              <View style={[styles.banner, styles.bannerLocked]}>
                <MaterialIcons name="lock" size={22} color="#006857" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerTitle}>This LDJC record is fully locked.</Text>
                  <Text style={styles.bannerSubtitle}>
                    Both the Mid-Year and End-of-Year sections have been finalized. Records can no longer be edited.
                  </Text>
                </View>
              </View>
            ) : null}

            {!fullyLocked && midYearLocked ? (
              <View style={[styles.banner, styles.bannerAmber]}>
                <MaterialIcons name="lock-clock" size={22} color="#b45309" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bannerTitle, { color: "#78350f" }]}>
                    The Mid-Year section is locked.
                  </Text>
                  <Text style={[styles.bannerSubtitle, { color: "#92400e" }]}>
                    The End-of-Year section remains editable until it is finalized.
                  </Text>
                </View>
              </View>
            ) : null}

            {!fullyLocked && !midYearLocked && endYearLocked ? (
              <View style={[styles.banner, styles.bannerAmber]}>
                <MaterialIcons name="lock-clock" size={22} color="#b45309" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bannerTitle, { color: "#78350f" }]}>
                    The End-of-Year section is locked.
                  </Text>
                  <Text style={[styles.bannerSubtitle, { color: "#92400e" }]}>
                    The Mid-Year section remains editable until it is finalized.
                  </Text>
                </View>
              </View>
            ) : null}

            {LDJC_QUESTIONS.map((question) => {
              const phase = getLdjcQuestionPhase(question.id);
              const phaseLocked = isPhaseLocked(phase);
              const isFirstOfPhase = question.id === "Q1" || question.id === "Q8";
              const isLastOfPhase = question.id === "Q7" || question.id === "Q13";
              const isReadOnly =
                !canContribute ||
                phaseLocked ||
                (isManager
                  ? !canFinalize
                  : !canEditAllFields && isManagerField(question));
              const phaseLabel = LDJC_PHASE_LABELS[phase];
              const endYearBlockedByMidYear =
                phase === LDJC_PHASE.END_YEAR && !midYearLocked;
              const statusStyle = phaseStatusStyle(phase);

              return (
                <React.Fragment key={question.id}>
                  {isFirstOfPhase ? (
                    <View style={styles.phaseHeader}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.phaseTitle}>{phaseLabel} Conversation</Text>
                        <Text style={styles.phaseDesc}>{phaseDescription(phase)}</Text>
                      </View>
                      <View style={[styles.phasePill, { backgroundColor: statusStyle.bg }]}>
                        <Text style={[styles.phasePillText, { color: statusStyle.fg }]}>
                          {phaseStatusLabel(phase)}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <View
                    style={[
                      styles.questionCard,
                      isManagerField(question) && canFinalize && styles.managerCard,
                    ]}
                  >
                    <View style={styles.questionTitleRow}>
                      <Text style={styles.questionTitle}>{question.label}</Text>
                      {isManagerField(question) ? (
                        <View style={styles.managerTag}>
                          <Text style={styles.managerTagText}>Manager Review</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={{ gap: 20 }}>
                      {question.sections.map((section) => (
                        <View key={section.key}>
                          <Text style={styles.sectionLabel}>
                            {LDJC_SECTIONS[section.key]}
                          </Text>
                          {section.type === "titles" ? (
                            <TitlesSelector
                              selected={getTitlesValue(question.id, section.key)}
                              onToggle={(title) =>
                                !isReadOnly && toggleTitle(question.id, section.key, title)
                              }
                              onLevelChange={(title, level) =>
                                !isReadOnly &&
                                updateTitleLevel(question.id, section.key, title, level)
                              }
                              readOnly={isReadOnly}
                            />
                          ) : section.type === "rating" ? (
                            <WebSelectField
                              compact
                              value={getSectionValue(question.id, section.key)}
                              options={[
                                { value: "", label: "Select rating..." },
                                ...LDJC_RATING_OPTIONS.map((option) => ({
                                  value: option,
                                  label: option,
                                })),
                              ]}
                              onChange={(value) =>
                                !isReadOnly && updateSection(question.id, section.key, value)
                              }
                              placeholder="Select rating..."
                              searchable={false}
                              disabled={isReadOnly}
                              containerStyle={{ marginBottom: 0 }}
                            />
                          ) : (
                            <TextInput
                              value={getSectionValue(question.id, section.key)}
                              onChangeText={(value) =>
                                !isReadOnly && updateSection(question.id, section.key, value)
                              }
                              editable={!isReadOnly}
                              placeholder="Use - for bullet points"
                              placeholderTextColor="rgba(61,73,69,0.7)"
                              multiline
                              style={[
                                styles.textarea,
                                isReadOnly && styles.textareaReadOnly,
                              ]}
                            />
                          )}
                        </View>
                      ))}

                      <View>
                        <Text style={styles.sectionLabel}>{LDJC_SECTIONS.y2Fellow}</Text>
                        <TextInput
                          value={getSectionValue(question.id, "y2Fellow")}
                          onChangeText={(value) =>
                            !isReadOnly && updateSection(question.id, "y2Fellow", value)
                          }
                          editable={!isReadOnly}
                          placeholder="Use - for bullet points"
                          placeholderTextColor="rgba(61,73,69,0.7)"
                          multiline
                          style={[
                            styles.textarea,
                            styles.textareaY2,
                            isReadOnly && styles.textareaReadOnly,
                          ]}
                        />
                      </View>
                    </View>
                  </View>

                  {isLastOfPhase && phaseLocked ? (
                    <View style={styles.lockNotice}>
                      <MaterialIcons name="lock" size={16} color="#3d4945" />
                      <Text style={styles.lockNoticeText}>
                        This section is locked and read-only.
                      </Text>
                    </View>
                  ) : null}

                  {isLastOfPhase &&
                  !phaseLocked &&
                  isManager &&
                  canFinalize &&
                  canContribute &&
                  !isNew ? (
                    <View style={styles.phaseActions}>
                      <Text style={styles.phaseActionsHint}>
                        {endYearBlockedByMidYear
                          ? "Lock the Mid-Year section before finalizing End-of-Year."
                          : !isPhaseReviewed(phase)
                            ? `Save a ${phaseLabel} review before final submission.`
                            : "Final submission locks this section permanently."}
                      </Text>
                      <View style={{ gap: 8 }}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          disabled={saving}
                          onPress={() => void handlePhaseReview(phase)}
                          style={[
                            styles.phaseButton,
                            { backgroundColor: "#006857" },
                            saving && { opacity: 0.5 },
                          ]}
                        >
                          <Text style={styles.phaseButtonText}>
                            {saving ? "Saving..." : `Save ${phaseLabel} Review`}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          disabled={
                            saving || !isPhaseReviewed(phase) || endYearBlockedByMidYear
                          }
                          onPress={() => setConfirmPhase(phase)}
                          style={[
                            styles.phaseButton,
                            { backgroundColor: "#047857" },
                            (saving || !isPhaseReviewed(phase) || endYearBlockedByMidYear) && {
                              opacity: 0.5,
                            },
                          ]}
                        >
                          <Text style={styles.phaseButtonText}>
                            {`Final Submit & Lock ${phaseLabel}`}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}
                </React.Fragment>
              );
            })}

            <View style={styles.portfolioCard}>
              <Text style={styles.portfolioLabel}>
                Please link your fellow portfolio in the space provided below
              </Text>
              <TextInput
                value={portfolioLink}
                onChangeText={setPortfolioLink}
                editable={!( !canContribute || fullyLocked)}
                placeholder="Add your portfolio link and any additional points... (use - for bullet points)"
                placeholderTextColor="rgba(61,73,69,0.7)"
                multiline
                style={[
                  styles.textarea,
                  styles.textareaPortfolio,
                  (!canContribute || fullyLocked) && styles.textareaReadOnly,
                ]}
              />
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.actionBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          {fullyLocked || isManager || !canContribute ? (
            <ActionButton title="Close" variant="secondary" onPress={onClose} />
          ) : (
            <>
              <ActionButton
                title={saving ? "Saving..." : "Submit to Manager"}
                variant="primary"
                disabled={saving}
                onPress={() => void handleSave(LDJC_STATUS.SUBMITTED)}
              />
              <ActionButton
                title={saving ? "Saving..." : "Save Draft"}
                variant="outlinePrimary"
                disabled={saving}
                onPress={() => void handleSave(LDJC_STATUS.DRAFT)}
              />
              <ActionButton title="Close" variant="secondary" onPress={onClose} />
            </>
          )}
        </View>

        {confirmPhase ? (
          <View style={styles.confirmOverlay}>
            <View style={styles.confirmCard}>
              <Text style={styles.confirmTitle}>
                Final submit and lock the {LDJC_PHASE_LABELS[confirmPhase]} section?
              </Text>
              <Text style={styles.confirmMessage}>
                {confirmPhase === LDJC_PHASE.MID_YEAR
                  ? "Q1–Q7 will become read-only. The End-of-Year section will remain editable until it is finalized."
                  : "Q8–Q13 and the entire LDJC record will become read-only and can no longer be edited by anyone."}
              </Text>
              <View style={{ gap: 12, marginTop: 8 }}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={saving}
                  onPress={() => void handleFinalSubmit(confirmPhase)}
                  style={[
                    styles.confirmButton,
                    { backgroundColor: "#047857" },
                    saving && { opacity: 0.5 },
                  ]}
                >
                  <Text style={styles.confirmButtonText}>
                    {saving
                      ? "Locking..."
                      : `Final Submit & Lock ${LDJC_PHASE_LABELS[confirmPhase]}`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => setConfirmPhase(null)}
                  style={[styles.confirmButton, styles.confirmCancelButton]}
                >
                  <Text style={[styles.confirmButtonText, { color: "#191c1d" }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#ffffff" },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
    zIndex: 10,
    elevation: 2,
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: "#191c1d",
  },
  headerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3d4945",
    marginTop: 2,
  },
  headerStatusRow: { flexDirection: "row", marginTop: 4 },
  headerStatusPill: {
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  headerStatusText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingHorizontal: 12,
    paddingTop: 24,
    paddingBottom: 24,
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bannerViewOnly: {
    borderColor: "rgba(188,202,196,0.3)",
    backgroundColor: "rgba(243,244,245,0.5)",
  },
  bannerLocked: {
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: "rgba(124,248,218,0.2)",
  },
  bannerAmber: {
    borderColor: "#fde68a",
    backgroundColor: "#fffbeb",
  },
  bannerTitle: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#191c1d" },
  bannerSubtitle: { fontSize: 12, lineHeight: 17, color: "#3d4945", marginTop: 2 },
  phaseHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
  },
  phaseTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: "#191c1d" },
  phaseDesc: { fontSize: 12, lineHeight: 17, color: "#3d4945", marginTop: 2 },
  phasePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  phasePillText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  questionCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  managerCard: {
    borderColor: "rgba(0,104,87,0.3)",
    // Opaque equivalent of primary-fixed/5 over white; translucent backgrounds
    // pick up an odd native elevation shadow on Android.
    backgroundColor: "#f8fffd",
  },
  questionTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 24,
  },
  questionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: "#191c1d",
    flexShrink: 1,
  },
  managerTag: {
    backgroundColor: "#006857",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  managerTagText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "700",
    color: "#ffffff",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  textarea: {
    width: "100%",
    minHeight: 84,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
    backgroundColor: "#ffffff",
    textAlignVertical: "top",
  },
  textareaY2: { minHeight: 104 },
  textareaPortfolio: { minHeight: 104 },
  textareaReadOnly: { opacity: 0.6, backgroundColor: "#f8fafc" },
  titlesCategoryLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  titlesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  titleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  titleChip: {
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  titleChipSelected: { backgroundColor: "#006857", borderColor: "#006857" },
  titleChipText: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#3d4945" },
  titleChipTextSelected: { color: "#ffffff" },
  levelTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: "#ffffff",
  },
  levelTriggerText: { fontSize: 12, lineHeight: 16, color: "#191c1d" },
  levelPanel: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    backgroundColor: "#ffffff",
    paddingHorizontal: 4,
    paddingVertical: 4,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  levelOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  levelOptionText: { fontSize: 12, lineHeight: 16, color: "#191c1d" },
  lockNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.4)",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  lockNoticeText: { flex: 1, fontSize: 12, lineHeight: 17, color: "#3d4945" },
  phaseActions: {
    gap: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.4)",
    padding: 12,
  },
  phaseActionsHint: { fontSize: 11, lineHeight: 16, color: "#3d4945" },
  phaseButton: {
    minHeight: 34,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  phaseButtonText: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#ffffff" },
  portfolioCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  portfolioLabel: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: "#191c1d",
    marginBottom: 12,
  },
  actionBar: {
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingTop: 16,
    gap: 8,
  },
  actionButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  actionButtonText: { fontSize: 14, fontWeight: "600" },
  confirmOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    zIndex: 30,
    elevation: 30,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 448,
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 24,
    gap: 16,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 24,
  },
  confirmTitle: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: "#191c1d",
  },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3d4945",
  },
  confirmButton: {
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  confirmCancelButton: {
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  confirmButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
});
