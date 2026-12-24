import { WebDateField, WebSelectField } from "@/components/ui/FormFields";
import { getISTDateKey } from "@/lib/time";
import {
  buildInitialResponses,
  formatQuestionLabel,
  getQuestionLabel,
  getQuestionNumbers,
  getQuestionOptions,
  isQuestionVisible,
  multiSelectSelectedKey,
  optionRatingKey,
  rankSelectedKey,
  validateSurveyResponses,
} from "@/lib/surveyTemplates";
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

function Dropdown({
  value,
  onChange,
  options,
  placeholder = "Select an option",
}: {
  value: string;
  onChange: (value: string) => void;
  options: any[];
  placeholder?: string;
}) {
  return (
    <WebSelectField
      value={value}
      onChange={onChange}
      options={[
        { value: "", label: placeholder },
        ...(options || []).map((option) => ({ value: String(option.id), label: option.label })),
      ]}
      placeholder={placeholder}
      searchable={false}
      containerStyle={{ marginBottom: 0 }}
    />
  );
}

function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return <Text style={styles.errorText}>{children}</Text>;
}

function QuestionLabel({
  number,
  label,
}: {
  number: string | null | undefined;
  label: string;
}) {
  return <Text style={styles.questionLabel}>{formatQuestionLabel(number, label)}</Text>;
}

/** Mobile port of the web app's `components/surveys/SurveyFormRenderer.jsx`. */
export default function SurveyFormRenderer({
  template,
  onSubmit,
  onCancel,
  submitLabel = "Submit Survey",
}: {
  template: any;
  onSubmit: (surveyDate: string, responses: Record<string, any>) => Promise<void> | void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const [responses, setResponses] = useState<Record<string, any>>(() =>
    buildInitialResponses(template),
  );
  const [surveyDate, setSurveyDate] = useState(() => getISTDateKey());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const numbers = useMemo(() => getQuestionNumbers(template), [template]);

  const update = (key: string, value: any) => {
    setResponses((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const clearErrors = (keys: string[]) => {
    setErrors((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const key of keys) {
        if (next[key] !== undefined) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const toggleMultiSelect = (question: any, option: any) => {
    const selectedKey = multiSelectSelectedKey(question);
    setResponses((prev) => {
      const selected = Array.isArray(prev[selectedKey]) ? prev[selectedKey] : [];
      const isSelected = selected.includes(option.id);
      const next = isSelected
        ? selected.filter((id: string) => id !== option.id)
        : [...selected, option.id];
      const nextResponses = { ...prev, [selectedKey]: next };

      if (isSelected) {
        if (question.rating?.enabled) {
          nextResponses[optionRatingKey(question, option)] = "";
        }
        if (option.followUp?.id) {
          nextResponses[option.followUp.id] = "";
          if (option.followUp.otherFieldId) {
            nextResponses[option.followUp.otherFieldId] = "";
          }
        }
      }
      return nextResponses;
    });
    if (question.rating?.enabled) clearErrors([optionRatingKey(question, option)]);
    if (option.followUp?.id) {
      clearErrors([option.followUp.id, option.followUp.otherFieldId].filter(Boolean));
    }
  };

  const toggleRank = (
    question: any,
    groupIndex: number,
    optionIndex: number,
    optionId: string,
  ) => {
    const rankedKey = rankSelectedKey(question);
    const limit = Number(question.limit) || 3;
    setResponses((prev) => {
      const ranked = Array.isArray(prev[rankedKey]) ? [...prev[rankedKey]] : [];
      const existingIndex = ranked.findIndex((item: any) => item.key === optionId);
      if (existingIndex >= 0) {
        ranked.splice(existingIndex, 1);
      } else if (ranked.length < limit) {
        ranked.push({ key: optionId, group: groupIndex, option: optionIndex });
      } else {
        return prev;
      }
      const nextResponses = { ...prev, [rankedKey]: ranked };
      if (
        question.otherFieldId &&
        question.otherOptionId &&
        !ranked.some((item: any) => item.key === question.otherOptionId)
      ) {
        nextResponses[question.otherFieldId] = "";
      }
      return nextResponses;
    });
    clearErrors([question.id, question.otherFieldId].filter(Boolean));
  };

  const handleSubmit = async () => {
    const nextErrors = validateSurveyResponses(template, responses);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSubmit(surveyDate, responses);
    } finally {
      setIsSubmitting(false);
    }
  };

  const ratingOptions = (question: any) =>
    template.optionSets?.find((set: any) => set.id === question.rating?.optionSetId)?.options || [];

  const followUpOptions = (followUp: any) =>
    template.optionSets?.find((set: any) => set.id === followUp?.optionSetId)?.options ||
    followUp?.options ||
    [];

  const renderControl = (question: any) => {
    const type = question.type || "select";

    if (type === "multiSelect") {
      const selectedKey = multiSelectSelectedKey(question);
      const selected: string[] = responses[selectedKey] || [];
      return (
        <View style={{ gap: 12 }}>
          {(question.options || []).map((option: any) => {
            const isSelected = selected.includes(option.id);
            return (
              <View key={option.id} style={{ gap: 8 }}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.checkRow}
                  onPress={() => toggleMultiSelect(question, option)}
                >
                  <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                    {isSelected ? (
                      <MaterialIcons name="check" size={12} color="#ffffff" />
                    ) : null}
                  </View>
                  <Text style={styles.optionText}>
                    {option.bold ? (
                      <>
                        <Text style={{ fontWeight: "700" }}>{option.bold}</Text>
                        {String(option.label || "").startsWith(option.bold)
                          ? String(option.label).slice(option.bold.length)
                          : option.label}
                      </>
                    ) : (
                      option.label
                    )}
                  </Text>
                </TouchableOpacity>

                {isSelected ? (
                  <View style={{ marginLeft: 16, gap: 12 }}>
                    {question.rating?.enabled ? (
                      <View>
                        <Dropdown
                          value={responses[optionRatingKey(question, option)] || ""}
                          onChange={(value) => update(optionRatingKey(question, option), value)}
                          options={ratingOptions(question)}
                          placeholder={question.rating.label || "Select an option"}
                        />
                        <FieldError>{errors[optionRatingKey(question, option)]}</FieldError>
                      </View>
                    ) : null}

                    {option.followUp?.id ? (
                      <View style={{ gap: 12 }}>
                        {option.followUp.type === "select" ? (
                          <View>
                            <Text style={styles.controlLabel}>{option.followUp.label}</Text>
                            <Dropdown
                              value={responses[option.followUp.id] || ""}
                              onChange={(value) => update(option.followUp.id, value)}
                              options={followUpOptions(option.followUp)}
                              placeholder="Select an option"
                            />
                            <FieldError>{errors[option.followUp.id]}</FieldError>
                          </View>
                        ) : (
                          <View>
                            <Text style={styles.controlLabel}>{option.followUp.label}</Text>
                            <TextInput
                              value={responses[option.followUp.id] || ""}
                              onChangeText={(value) => update(option.followUp.id, value)}
                              placeholder={option.followUp.placeholder || ""}
                              placeholderTextColor="rgba(61,73,69,0.7)"
                              multiline
                              style={[styles.fieldInput, styles.textarea]}
                            />
                            <FieldError>{errors[option.followUp.id]}</FieldError>
                          </View>
                        )}

                        {option.followUp.otherFieldId &&
                        option.followUp.otherOptionId &&
                        String(responses[option.followUp.id]) ===
                          String(option.followUp.otherOptionId) ? (
                          <View>
                            <Text style={styles.controlLabel}>
                              {option.followUp.otherLabel || "Please specify"}
                            </Text>
                            <TextInput
                              value={responses[option.followUp.otherFieldId] || ""}
                              onChangeText={(value) =>
                                update(option.followUp.otherFieldId, value)
                              }
                              placeholder="Please specify..."
                              placeholderTextColor="rgba(61,73,69,0.7)"
                              multiline
                              style={[styles.fieldInput, styles.textareaSmall]}
                            />
                            <FieldError>{errors[option.followUp.otherFieldId]}</FieldError>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          <FieldError>{errors[question.id]}</FieldError>
        </View>
      );
    }

    if (type === "rank") {
      const rankedKey = rankSelectedKey(question);
      const ranked: any[] = responses[rankedKey] || [];
      return (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 20 }}>
            {(question.groups || []).map((group: any, groupIndex: number) => (
              <View key={group.id || String(groupIndex)}>
                <Text style={styles.groupHeading}>{group.heading}</Text>
                <View style={{ gap: 8, marginLeft: 8 }}>
                  {(group.options || []).map((option: any, optionIndex: number) => {
                    const rankIndex = ranked.findIndex((item: any) => item.key === option.id);
                    const isSelected = rankIndex >= 0;
                    return (
                      <TouchableOpacity
                        key={option.id}
                        activeOpacity={0.75}
                        onPress={() =>
                          toggleRank(question, groupIndex, optionIndex, option.id)
                        }
                        style={[styles.rankOption, isSelected && styles.rankOptionSelected]}
                      >
                        <View
                          style={[styles.rankCircle, isSelected && styles.rankCircleSelected]}
                        >
                          <Text
                            style={[
                              styles.rankCircleText,
                              isSelected && { color: "#ffffff" },
                            ]}
                          >
                            {isSelected ? rankIndex + 1 : ""}
                          </Text>
                        </View>
                        <Text style={styles.optionText}>{option.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>

          {question.otherFieldId &&
          question.otherOptionId &&
          ranked.some((item: any) => item.key === question.otherOptionId) ? (
            <View>
              <Text style={styles.controlLabel}>
                {question.otherLabel || "Please specify"}
              </Text>
              <TextInput
                value={responses[question.otherFieldId] || ""}
                onChangeText={(value) => update(question.otherFieldId, value)}
                placeholder="Please specify..."
                placeholderTextColor="rgba(61,73,69,0.7)"
                multiline
                style={[styles.fieldInput, styles.textareaSmall]}
              />
              <FieldError>{errors[question.otherFieldId]}</FieldError>
            </View>
          ) : null}

          {ranked.length > 0 ? (
            <View style={styles.rankingsBox}>
              <Text style={styles.rankingsTitle}>Your Rankings:</Text>
              {ranked.map((item: any, index: number) => {
                let label = item.key;
                for (const group of question.groups || []) {
                  const match = (group.options || []).find(
                    (option: any) => option.id === item.key,
                  );
                  if (match) label = match.label;
                }
                return (
                  <Text key={index} style={styles.rankingLine}>
                    <Text style={styles.rankingLineRank}>Rank {index + 1}:</Text> {label}
                  </Text>
                );
              })}
            </View>
          ) : null}
          <FieldError>{errors[question.id]}</FieldError>
        </View>
      );
    }

    if (type === "scale") {
      const min = Number(question.min ?? 0);
      const max = Number(question.max ?? 10);
      const values: number[] = [];
      for (let value = min; value <= max; value += 1) values.push(value);
      return (
        <View>
          <View style={styles.scaleRow}>
            {values.map((value) => {
              const active = String(responses[question.id]) === String(value);
              return (
                <TouchableOpacity
                  key={value}
                  activeOpacity={0.75}
                  onPress={() => update(question.id, String(value))}
                  style={[styles.scaleButton, active && styles.scaleButtonActive]}
                >
                  <Text
                    style={[styles.scaleButtonText, active && { color: "#ffffff" }]}
                  >
                    {value}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <FieldError>{errors[question.id]}</FieldError>
        </View>
      );
    }

    if (type === "textarea") {
      return (
        <View>
          <TextInput
            value={responses[question.id] || ""}
            onChangeText={(value) => update(question.id, value)}
            placeholder={question.placeholder || ""}
            placeholderTextColor="rgba(61,73,69,0.7)"
            multiline
            style={[styles.fieldInput, styles.textarea]}
          />
          <FieldError>{errors[question.id]}</FieldError>
        </View>
      );
    }

    if (type === "radio") {
      const options = getQuestionOptions(template, question);
      return (
        <View>
          <View style={{ gap: 8, marginTop: 4 }}>
            {options.map((option: any) => {
              const active = String(responses[question.id]) === String(option.id);
              return (
                <TouchableOpacity
                  key={option.id}
                  activeOpacity={0.75}
                  style={[styles.radioRow, active && styles.radioRowSelected]}
                  onPress={() => update(question.id, option.id)}
                >
                  <View style={[styles.radioCircle, active && styles.radioCircleSelected]}>
                    {active ? <View style={styles.radioDot} /> : null}
                  </View>
                  <Text style={styles.optionText}>{option.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <FieldError>{errors[question.id]}</FieldError>
        </View>
      );
    }

    const options = getQuestionOptions(template, question);
    return (
      <View>
        <Dropdown
          value={responses[question.id] || ""}
          onChange={(value) => update(question.id, value)}
          options={options}
          placeholder={question.placeholder || "Select an option"}
        />
        <FieldError>{errors[question.id]}</FieldError>
      </View>
    );
  };

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <View style={{ gap: 32 }}>
      <View style={{ gap: 16, marginBottom: 2 }}>
        <View>
          <Text style={styles.formTitle}>{template.title}</Text>
          {template.intro ? <Text style={styles.introText}>{template.intro}</Text> : null}
        </View>
        <View style={styles.dateRow}>
          <Text style={styles.dateLabel}>{template.dateLabel || "Survey Date"}:</Text>
          <WebDateField
            value={surveyDate}
            onChange={setSurveyDate}
            containerStyle={{ marginBottom: 0, width: 156 }}
          />
        </View>
      </View>

      {template.notice ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{template.notice}</Text>
        </View>
      ) : null}

      {(template.sections || []).map((section: any) => {
        const sectionQuestions = (template.questions || []).filter(
          (question: any) => question.sectionId === section.id,
        );
        const visibleQuestions = sectionQuestions.filter((question: any) =>
          isQuestionVisible(question, responses),
        );
        if (visibleQuestions.length === 0) return null;

        return (
          <View key={section.id}>
            <Text style={styles.sectionTitle}>{section.label}</Text>
            {section.note ? (
              <View style={[styles.noticeBox, { marginBottom: 24 }]}>
                <Text style={styles.noticeText}>{section.note}</Text>
              </View>
            ) : null}

            <View style={{ gap: 20 }}>
              {sectionQuestions.map((question: any) => {
                if (!isQuestionVisible(question, responses)) return null;
                const number = numbers[question.id];
                const label = getQuestionLabel(template, question, responses);

                return (
                  <View
                    key={question.id}
                    style={question.indent ? styles.indentBlock : undefined}
                  >
                    <View style={{ gap: 8 }}>
                      <QuestionLabel number={number} label={label} />
                      {Array.isArray(question.descriptionList) &&
                      question.descriptionList.length > 0 ? (
                        <View style={{ paddingLeft: 8, gap: 4 }}>
                          {question.descriptionList.map((point: string, index: number) => (
                            <Text key={index} style={styles.bulletItem}>
                              • {point}
                            </Text>
                          ))}
                        </View>
                      ) : null}
                      {question.helperText ? (
                        <Text style={styles.helperText}>{question.helperText}</Text>
                      ) : null}
                      {renderControl(question)}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}

      <View style={styles.footer}>
        {hasErrors ? (
          <Text style={styles.footerError}>
            Please complete the highlighted questions before submitting.
          </Text>
        ) : null}
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={isSubmitting}
          onPress={onCancel}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={isSubmitting}
          onPress={() => void handleSubmit()}
          style={[styles.submitButton, isSubmitting && { opacity: 0.6 }]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : null}
          <Text style={styles.submitButtonText}>
            {isSubmitting ? "Submitting..." : submitLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: "#191c1d",
  },
  introText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3d4945",
    marginTop: 4,
  },
  dateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  dateLabel: { fontSize: 14, fontWeight: "500", color: "#191c1d" },
  noticeBox: {
    backgroundColor: "rgba(124,248,218,0.2)",
    borderLeftWidth: 4,
    borderLeftColor: "#006857",
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    padding: 16,
  },
  noticeText: { fontSize: 14, lineHeight: 22, color: "#3d4945" },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "900",
    color: "#191c1d",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    paddingBottom: 8,
    marginBottom: 16,
  },
  questionLabel: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: "500",
    color: "#191c1d",
  },
  bulletItem: {
    fontSize: 14,
    lineHeight: 22,
    color: "#3d4945",
  },
  helperText: { fontSize: 12, lineHeight: 17, color: "#3d4945" },
  indentBlock: {
    marginLeft: 8,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: "#006857",
  },
  fieldInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  textarea: {
    minHeight: 84,
    textAlignVertical: "top",
    paddingTop: 10,
  },
  textareaSmall: {
    minHeight: 64,
    textAlignVertical: "top",
    paddingTop: 8,
  },
  controlLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: "#191c1d",
    marginBottom: 6,
  },
  groupHeading: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: "#191c1d",
    marginBottom: 8,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 3,
  },
  checkboxChecked: { backgroundColor: "#006857", borderColor: "#006857" },
  optionText: { flex: 1, fontSize: 14, lineHeight: 22, color: "#191c1d" },
  rankOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  rankOptionSelected: {
    borderColor: "#006857",
    backgroundColor: "rgba(124,248,218,0.1)",
    shadowColor: "#000000",
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  rankCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
  },
  rankCircleSelected: { backgroundColor: "#006857", borderColor: "#006857" },
  rankCircleText: { fontSize: 12, fontWeight: "700", color: "#3d4945" },
  rankingsBox: {
    padding: 12,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
  },
  rankingsTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#191c1d",
    marginBottom: 8,
  },
  rankingLine: { fontSize: 14, lineHeight: 21, color: "#3d4945" },
  rankingLineRank: { fontWeight: "700", color: "#006857" },
  scaleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  scaleButton: {
    width: 40,
    height: 40,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  scaleButtonActive: {
    backgroundColor: "#006857",
    borderColor: "#006857",
    shadowColor: "#000000",
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  scaleButtonText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  radioRowSelected: {
    borderColor: "#006857",
    backgroundColor: "rgba(124,248,218,0.1)",
  },
  radioCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  radioCircleSelected: { borderColor: "#006857" },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#006857",
  },
  errorText: {
    fontSize: 12,
    lineHeight: 16,
    color: "#ef4444",
    marginTop: 4,
  },
  footer: {
    gap: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
  },
  footerError: { fontSize: 12, lineHeight: 16, color: "#ef4444" },
  cancelButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  cancelButtonText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  submitButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  submitButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
});
