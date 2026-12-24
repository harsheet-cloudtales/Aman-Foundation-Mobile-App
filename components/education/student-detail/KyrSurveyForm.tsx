import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { WebDateField, WebTimeField } from "@/components/ui/FormFields";
import { KYR_SECTIONS, KYR_SCORECARD } from "@/lib/kyr/kyrFormSchema";
import {
  computeKyrScores,
  getKyrSectionScore,
} from "@/lib/kyr/kyrSurveyScores";
import { EDU } from "../educationTheme";

const SCORECARD_STEP = KYR_SECTIONS.length;
const TOTAL_STEPS = KYR_SECTIONS.length + 1;

/**
 * Mobile port of aman_foundation/src/components/ResilienceSurveyForm.jsx.
 * Uses the same KYR schema, section validation, scoring and scorecard.
 */
export function KyrSurveyForm({
  prefill = {},
  hideQuestionIds = [],
  lockQuestionIds = [],
  title = "KYR Form",
  submitLabel = "Submit Survey",
  onSubmit,
  onBack,
}: {
  prefill?: Record<string, any>;
  hideQuestionIds?: string[];
  lockQuestionIds?: string[];
  title?: string;
  submitLabel?: string;
  onSubmit: (payload: { responses: Record<string, any>; scores: Record<string, number> }) => void | Promise<void>;
  onBack: () => void;
}) {
  const hidden = useMemo(() => new Set(hideQuestionIds), [hideQuestionIds]);
  const locked = useMemo(() => new Set(lockQuestionIds), [lockQuestionIds]);

  const [currentStep, setCurrentStep] = useState(0);
  const [responses, setResponses] = useState<Record<string, any>>(() => ({
    ...prefill,
  }));
  const [scorecard, setScorecard] = useState<Record<string, any> | null>(null);
  const [sectionErrors, setSectionErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isScorecardStep = currentStep === SCORECARD_STEP;
  const section = isScorecardStep ? null : KYR_SECTIONS[currentStep];

  const isQuestionHidden = (question: any) => {
    if (hidden.has(question.id)) return true;
    if (question.fields?.length) {
      return question.fields.every((field: any) => hidden.has(field.key));
    }
    return false;
  };

  const isFieldLocked = (question: any, key: string) =>
    locked.has(question.id) || locked.has(key);

  const isQuestionLocked = (question: any) => {
    if (locked.has(question.id)) return true;
    if (question.fields?.length) {
      return question.fields.every((field: any) => locked.has(field.key));
    }
    return false;
  };

  const isAnswered = (question: any) => {
    const value = responses[question.id];
    if (question.type === "checkbox") {
      return Array.isArray(value) && value.length > 0;
    }
    if (question.type === "grid") {
      return (question.rows || []).every((row: string) => value?.[row]);
    }
    if (question.type === "gridMulti") {
      const grid = value || {};
      return Object.values(grid).some(
        (entry) => Array.isArray(entry) && entry.length > 0,
      );
    }
    if (question.type === "composite" || question.type === "amountRange") {
      return (question.fields || []).every((field: any) => {
        const fieldValue = responses[field.key];
        return (
          fieldValue !== undefined &&
          fieldValue !== null &&
          String(fieldValue).trim() !== ""
        );
      });
    }
    return value !== undefined && value !== null && String(value).trim() !== "";
  };

  const validateSection = (currentSection: any) =>
    (currentSection.questions || [])
      .filter(
        (question: any) =>
          question.required &&
          !isQuestionHidden(question) &&
          !isQuestionLocked(question) &&
          !isAnswered(question),
      )
      .map((question: any) => question.displayId || question.id);

  const validateScorecard = () =>
    KYR_SCORECARD.filter((item: any) => {
      const value = scorecard?.[item.key];
      if (value === undefined || value === null || String(value).trim() === "") {
        return true;
      }
      const parsed = Number(value);
      return !Number.isFinite(parsed) || parsed < 0 || parsed > 100;
    }).map((item: any) => item.label);

  const handleChange = (key: string, value: any) => {
    setResponses((prev) => ({ ...prev, [key]: value }));
  };

  const handleRadioChange = (question: any, value: string) => {
    setResponses((prev) => {
      const next: Record<string, any> = { ...prev, [question.id]: value };
      if (question.otherField && value !== question.otherOption) {
        next[question.otherField] = "";
      }
      return next;
    });
  };

  const handleMultiChange = (
    question: any,
    option: string,
    checked: boolean,
  ) => {
    setResponses((prev) => {
      const current: string[] = Array.isArray(prev[question.id])
        ? prev[question.id]
        : [];
      const nextValues = checked
        ? [...current, option]
        : current.filter((item) => item !== option);
      const next: Record<string, any> = { ...prev, [question.id]: nextValues };
      if (question.otherField && option === question.otherOption && !checked) {
        next[question.otherField] = "";
      }
      return next;
    });
  };

  const handleGridChange = (
    questionId: string,
    row: string,
    col: string,
  ) => {
    setResponses((prev) => ({
      ...prev,
      [questionId]: { ...(prev[questionId] || {}), [row]: col },
    }));
  };

  const handleMultiGridChange = (
    questionId: string,
    row: string,
    col: string,
    checked: boolean,
  ) => {
    setResponses((prev) => {
      const current = prev[questionId] || {};
      const currentRow: string[] = current[row] || [];
      return {
        ...prev,
        [questionId]: {
          ...current,
          [row]: checked
            ? [...currentRow, col]
            : currentRow.filter((entry) => entry !== col),
        },
      };
    });
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const finalScores: Record<string, any> = {
        ...(scorecard || computeKyrScores(responses)),
      };
      const values = KYR_SCORECARD.map((item: any) =>
        Number(finalScores[item.key]),
      ).filter((value) => Number.isFinite(value));
      finalScores.overallScore = values.length
        ? Math.round(
            values.reduce((sum, value) => sum + value, 0) / values.length,
          )
        : 0;
      await onSubmit({ responses, scores: finalScores });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = async () => {
    if (isScorecardStep) {
      const invalid = validateScorecard();
      if (invalid.length > 0) {
        setSectionErrors(invalid);
        return;
      }
      setSectionErrors([]);
      await handleSubmit();
      return;
    }

    const errors = validateSection(section);
    if (errors.length > 0) {
      setSectionErrors(errors);
      return;
    }
    setSectionErrors([]);
    if (currentStep === KYR_SECTIONS.length - 1) {
      setScorecard(computeKyrScores(responses));
    }
    setCurrentStep((prev) => Math.min(prev + 1, SCORECARD_STEP));
  };

  const handlePrev = () => {
    setSectionErrors([]);
    if (currentStep > 0) setCurrentStep((prev) => prev - 1);
    else onBack();
  };

  const renderOtherInput = (question: any) => {
    if (!question.otherField) return null;
    const value = responses[question.id];
    const show = Array.isArray(value)
      ? value.includes(question.otherOption)
      : value === question.otherOption;
    if (!show) return null;
    const disabled = isFieldLocked(question, question.otherField);
    return (
      <TextInput
        value={responses[question.otherField] || ""}
        editable={!disabled}
        onChangeText={(next) => handleChange(question.otherField, next)}
        placeholder={question.otherLabel || "Please specify"}
        placeholderTextColor="rgba(61,73,69,0.6)"
        style={[styles.input, disabled && styles.inputDisabled]}
      />
    );
  };

  const renderField = (question: any, field: any) => {
    const disabled = isFieldLocked(question, field.key);
    const value = String(responses[field.key] ?? "");
    return (
      <View key={field.key} style={{ flex: 1, minWidth: 140 }}>
        <Text style={styles.fieldLabel}>
          {field.label}
          {isFieldLocked(question, field.key) && !isQuestionLocked(question)
            ? " (profile)"
            : ""}
        </Text>
        {field.type === "date" ? (
          <WebDateField
            value={value}
            onChange={(next) => handleChange(field.key, next)}
            disabled={disabled}
            compact
            containerStyle={{ marginBottom: 0 }}
          />
        ) : field.type === "time" ? (
          <WebTimeField
            value={value}
            onChange={(next) => handleChange(field.key, next)}
            disabled={disabled}
            compact
            placeholder="HH:MM"
            containerStyle={{ marginBottom: 0 }}
          />
        ) : (
          <TextInput
            value={value}
            editable={!disabled}
            onChangeText={(next) => handleChange(field.key, next)}
            keyboardType={
              field.type === "number" ? "number-pad" : "default"
            }
            placeholderTextColor="rgba(61,73,69,0.6)"
            style={[styles.input, disabled && styles.inputDisabled]}
          />
        )}
      </View>
    );
  };

  const renderQuestion = (question: any) => {
    if (isQuestionHidden(question)) return null;
    const hasError = sectionErrors.includes(question.displayId || question.id);
    const questionLocked = isQuestionLocked(question);
    const chip =
      question.type === "checkbox" || question.type === "gridMulti"
        ? "Multiple Choice"
        : question.type === "radio" || question.type === "grid"
          ? "Single Choice"
          : "";

    const currentValue = responses[question.id];

    return (
      <View
        key={question.id}
        style={[styles.questionCard, hasError && styles.questionCardError]}
      >
        <Text style={styles.questionText}>
          {question.displayId || question.id}. {question.text}
          {question.required ? <Text style={{ color: EDU.error }}> *</Text> : null}
        </Text>
        {questionLocked || chip ? (
          <View style={styles.questionBadges}>
            {questionLocked ? (
              <View style={styles.lockBadge}>
                <MaterialIcons name="lock" size={11} color={EDU.onSurfaceVariant} />
                <Text style={styles.lockBadgeText}>From profile</Text>
              </View>
            ) : null}
            {chip ? (
              <View
                style={[
                  styles.typeBadge,
                  chip === "Multiple Choice" && {
                    backgroundColor: EDU.primaryContainer,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeBadgeText,
                    chip === "Multiple Choice" && { color: EDU.onPrimaryContainer },
                  ]}
                >
                  {chip}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {question.type === "radio" ? (
          <View style={{ gap: 7 }}>
            {(question.options || []).map((option: string) => {
              const active = currentValue === option;
              return (
                <TouchableOpacity
                  key={option}
                  disabled={questionLocked}
                  activeOpacity={0.75}
                  onPress={() => handleRadioChange(question, option)}
                  style={styles.optionRow}
                >
                  <MaterialIcons
                    name={active ? "radio-button-checked" : "radio-button-unchecked"}
                    size={19}
                    color={active ? EDU.primary : EDU.outline}
                  />
                  <Text style={styles.optionText}>{option}</Text>
                </TouchableOpacity>
              );
            })}
            {renderOtherInput(question)}
          </View>
        ) : null}

        {question.type === "checkbox" ? (
          <View style={{ gap: 7 }}>
            {(question.options || []).map((option: string) => {
              const selected =
                Array.isArray(currentValue) && currentValue.includes(option);
              return (
                <TouchableOpacity
                  key={option}
                  disabled={questionLocked}
                  activeOpacity={0.75}
                  onPress={() => handleMultiChange(question, option, !selected)}
                  style={styles.optionRow}
                >
                  <MaterialIcons
                    name={selected ? "check-box" : "check-box-outline-blank"}
                    size={19}
                    color={selected ? EDU.primary : EDU.outline}
                  />
                  <Text style={styles.optionText}>{option}</Text>
                </TouchableOpacity>
              );
            })}
            {renderOtherInput(question)}
          </View>
        ) : null}

        {question.type === "text" || question.type === "number" ? (
          <TextInput
            value={currentValue ? String(currentValue) : ""}
            editable={!questionLocked}
            onChangeText={(next) => handleChange(question.id, next)}
            keyboardType={question.type === "number" ? "number-pad" : "default"}
            style={[styles.input, questionLocked && styles.inputDisabled]}
          />
        ) : null}

        {question.type === "composite" || question.type === "amountRange" ? (
          <View style={styles.fieldGrid}>
            {(question.fields || []).map((field: any) =>
              renderField(question, field),
            )}
          </View>
        ) : null}

        {question.type === "grid" || question.type === "gridMulti" ? (
          <View style={{ gap: 10 }}>
            {(question.rows || []).map((row: string) => {
              const rowValue = currentValue?.[row];
              return (
                <View key={row} style={styles.gridRow}>
                  <Text style={styles.gridRowLabel}>{row}</Text>
                  <View style={styles.gridChips}>
                    {(question.cols || []).map((col: string) => {
                      const active =
                        question.type === "grid"
                          ? rowValue === col
                          : Array.isArray(rowValue) && rowValue.includes(col);
                      return (
                        <TouchableOpacity
                          key={col}
                          disabled={questionLocked}
                          onPress={() =>
                            question.type === "grid"
                              ? handleGridChange(question.id, row, col)
                              : handleMultiGridChange(
                                  question.id,
                                  row,
                                  col,
                                  !active,
                                )
                          }
                          style={[
                            styles.gridChip,
                            active && styles.gridChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.gridChipText,
                              active && styles.gridChipTextActive,
                            ]}
                          >
                            {col}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    );
  };

  const overallPreview = (() => {
    const values = KYR_SCORECARD.map((item: any) =>
      Number(scorecard?.[item.key]),
    ).filter((value) => Number.isFinite(value));
    if (!values.length) return 0;
    return Math.round(
      values.reduce((sum, value) => sum + value, 0) / values.length,
    );
  })();

  const sectionTitle = isScorecardStep
    ? "Scorecard"
    : section?.title || "";
  const sectionScore =
    !isScorecardStep && section
      ? getKyrSectionScore(section.id, responses)
      : null;
  const canGoPrevious =
    currentStep > 0 || typeof onBack === "function";

  return (
    <View style={styles.root}>
      <View style={styles.progressHeader}>
        <Text style={styles.formTitle}>{title}</Text>
        <View style={styles.progressMetaRow}>
          <Text style={styles.progressMeta} numberOfLines={1}>
            {sectionTitle}
          </Text>
          <Text style={styles.progressMeta}>
            Step {currentStep + 1} of {TOTAL_STEPS}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((currentStep + 1) / TOTAL_STEPS) * 100}%` },
            ]}
          />
        </View>
      </View>

      <View style={{ gap: 14 }}>
        {sectionErrors.length > 0 ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerTitle}>
              {isScorecardStep
                ? "Please enter a valid score (0-100) for:"
                : "Please answer the required questions marked with * :"}
            </Text>
            <Text style={styles.errorBannerText}>
              {sectionErrors.join(", ")}
            </Text>
          </View>
        ) : null}

        {isScorecardStep ? (
          <>
            <Text style={styles.formHeading}>
              Your Family&apos;s Resilience Scorecard
            </Text>
            <Text style={styles.introText}>
              Now, we will display some of our key observations based on your
              responses. The scores below are calculated automatically — review
              them and adjust any value before submitting.
            </Text>
            <View style={{ gap: 10 }}>
              {KYR_SCORECARD.map((item: any) => (
                <View key={item.key} style={styles.scorecardItem}>
                  <Text style={styles.scorecardLabel}>{item.label}</Text>
                  <View style={styles.scoreInputRow}>
                    <TextInput
                      value={
                        scorecard?.[item.key] !== undefined &&
                        scorecard?.[item.key] !== null
                          ? String(scorecard[item.key])
                          : ""
                      }
                      onChangeText={(value) =>
                        setScorecard((prev) => ({
                          ...(prev || {}),
                          [item.key]: value,
                        }))
                      }
                      keyboardType="number-pad"
                      style={styles.scoreInput}
                    />
                    <Text style={styles.percentText}>%</Text>
                  </View>
                </View>
              ))}
            </View>
            <View style={styles.overallBox}>
              <Text style={styles.overallLabel}>Overall Resilience Score</Text>
              <Text style={styles.overallValue}>{overallPreview}%</Text>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.formHeading}>
              Section {section.id} - {section.title}
            </Text>
            {section.intro ? (
              <Text style={styles.introText}>{section.intro}</Text>
            ) : null}
            {(section.questions || []).map((question: any) =>
              renderQuestion(question),
            )}
            {sectionScore ? (
              <View style={styles.sectionScoreBox}>
                <Text style={styles.sectionScoreLabel}>
                  {sectionScore.label}:
                </Text>
                <Text style={styles.sectionScoreValue}>
                  {sectionScore.value}%
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          disabled={!canGoPrevious}
          onPress={handlePrev}
          style={[styles.prevButton, !canGoPrevious && { opacity: 0.4 }]}
        >
          <MaterialIcons name="chevron-left" size={18} color={EDU.primary} />
          <Text style={styles.prevButtonText}>
            {currentStep === 0 ? "Back to Details" : "Previous"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          disabled={isSubmitting}
          onPress={() => void handleNext()}
          style={[styles.nextButton, isSubmitting && { opacity: 0.55 }]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : null}
          <Text style={styles.nextButtonText}>
            {!isScorecardStep
              ? "Next"
              : isSubmitting
                ? "Submitting..."
                : submitLabel}
          </Text>
          {!isScorecardStep ? (
            <MaterialIcons name="chevron-right" size={18} color="#ffffff" />
          ) : null}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  progressHeader: {
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: EDU.onSurface,
    marginBottom: 6,
  },
  progressMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  progressMeta: { fontSize: 12.5, fontWeight: "500", color: EDU.onSurfaceVariant },
  progressTrack: {
    marginTop: 12,
    height: 8,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHighest,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: EDU.primary,
  },
  errorBanner: {
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.3)",
    backgroundColor: "rgba(255,218,214,0.4)",
    borderRadius: 8,
    padding: 12,
  },
  errorBannerTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: EDU.error,
    marginBottom: 3,
  },
  errorBannerText: { fontSize: 12, lineHeight: 17, color: EDU.onSurfaceVariant },
  formHeading: { fontSize: 18, fontWeight: "700", color: EDU.onSurface },
  introText: {
    fontSize: 13,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  questionCard: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 13,
    gap: 10,
  },
  questionCardError: {
    borderColor: EDU.error,
    backgroundColor: "rgba(255,218,214,0.15)",
  },
  questionText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  questionBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  lockBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  lockBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  typeBadge: {
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  optionText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: EDU.onSurface,
  },
  input: {
    minHeight: 42,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: EDU.onSurface,
  },
  inputDisabled: { opacity: 0.6 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  fieldGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  gridRow: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 8,
    padding: 10,
    gap: 7,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  gridRowLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  gridChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  gridChip: {
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: EDU.surface,
  },
  gridChipActive: { backgroundColor: EDU.primary, borderColor: EDU.primary },
  gridChipText: { fontSize: 11.5, fontWeight: "600", color: EDU.onSurfaceVariant },
  gridChipTextActive: { color: "#ffffff" },
  sectionScoreBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.2)",
    backgroundColor: "rgba(0,132,110,0.08)",
    padding: 12,
  },
  sectionScoreLabel: { flex: 1, fontSize: 13, color: EDU.onSurfaceVariant },
  sectionScoreValue: { fontSize: 18, fontWeight: "700", color: EDU.primary },
  scorecardItem: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 8,
    padding: 12,
    gap: 8,
  },
  scorecardLabel: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  scoreInputRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  scoreInput: {
    width: 88,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13.5,
    color: EDU.onSurface,
  },
  percentText: { fontSize: 13.5, fontWeight: "700", color: EDU.onSurfaceVariant },
  overallBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.2)",
    backgroundColor: "rgba(0,132,110,0.08)",
    padding: 14,
  },
  overallLabel: { flex: 1, fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  overallValue: { fontSize: 24, fontWeight: "700", color: EDU.primary },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.25)",
    paddingTop: 14,
  },
  prevButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
  },
  prevButtonText: { fontSize: 13, fontWeight: "700", color: EDU.primary },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 8,
    backgroundColor: EDU.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  nextButtonText: { fontSize: 13, fontWeight: "700", color: "#ffffff" },
});
