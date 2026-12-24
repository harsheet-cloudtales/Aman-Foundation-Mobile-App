import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  QUESTION_TYPES,
  formatQuestionLabel,
  getQuestionNumbers,
  getQuestionOptions,
  validateSurveyTemplate,
} from "@/lib/surveyTemplates";
import { surveyTemplateApi } from "@/lib/services/surveyTemplates";
import { clearSurveyTemplateCache } from "@/lib/useSurveyTemplate";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminConfirm,
  AdminField,
  AdminNotice,
  AdminPill,
  AdminSelect,
  type AdminOption,
} from "./AdminUI";

const clone = (value: any) =>
  typeof structuredClone === "function"
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));

function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function IconButton({
  icon,
  label,
  onPress,
  tone = "default",
  disabled = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  tone?: "default" | "danger" | "primary";
  disabled?: boolean;
}) {
  const color =
    tone === "danger"
      ? ADMIN.rose
      : tone === "primary"
        ? ADMIN.mint
        : ADMIN.muted;
  return (
    <TouchableOpacity
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={3}
      style={[styles.iconButton, disabled && { opacity: 0.3 }]}
    >
      <MaterialIcons name={icon as never} size={19} color={color} />
    </TouchableOpacity>
  );
}

function AddLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.addLink} onPress={onPress}>
      <MaterialIcons name="add" size={16} color={ADMIN.primary} />
      <Text style={styles.addLinkText}>{label}</Text>
    </TouchableOpacity>
  );
}

function CheckLine({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <TouchableOpacity
      style={styles.checkLine}
      activeOpacity={0.75}
      onPress={() => onChange(!checked)}
    >
      <View style={[styles.checkSquare, checked && styles.checkSquareOn]}>
        {checked ? <MaterialIcons name="check" size={13} color="#fff" /> : null}
      </View>
      <Text style={styles.checkLineText}>{label}</Text>
    </TouchableOpacity>
  );
}

function OptionsEditor({
  options,
  onChange,
}: {
  options: any[];
  onChange: (options: any[]) => void;
}) {
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const update = (index: number, label: string) =>
    onChange(options.map((option, i) => (i === index ? { ...option, label } : option)));
  const move = (index: number, direction: number) => {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return (
    <View style={{ gap: 8 }}>
      {options.map((option, index) => (
        <View key={option.id} style={styles.optionRow}>
          <TextInput
            value={option.label}
            onChangeText={(label) => update(index, label)}
            placeholderTextColor={ADMIN.dim}
            style={styles.input}
          />
          <View style={styles.rowIcons}>
            <IconButton
              icon="keyboard-arrow-up"
              label="Move up"
              disabled={index === 0}
              onPress={() => move(index, -1)}
            />
            <IconButton
              icon="keyboard-arrow-down"
              label="Move down"
              disabled={index === options.length - 1}
              onPress={() => move(index, 1)}
            />
            <IconButton
              icon="delete-outline"
              label="Remove option"
              tone="danger"
              onPress={() => setRemoveIndex(index)}
            />
          </View>
        </View>
      ))}
      <AddLink
        label="Add option"
        onPress={() => onChange([...options, { id: newId("opt"), label: "New option" }])}
      />
      <AdminConfirm
        visible={removeIndex !== null}
        title="Remove Option"
        message="Remove this option?"
        confirmText="Remove"
        danger
        onCancel={() => setRemoveIndex(null)}
        onConfirm={() => {
          if (removeIndex !== null) onChange(options.filter((_, i) => i !== removeIndex));
          setRemoveIndex(null);
        }}
      />
    </View>
  );
}

function FollowUpEditor({
  followUp,
  option,
  onChange,
  template,
}: {
  followUp: any;
  option: any;
  onChange: (followUp: any) => void;
  template: any;
}) {
  const update = (patch: any) => {
    const next = { ...followUp, ...patch };
    if (next.otherOptionId && !next.otherFieldId) {
      next.otherFieldId = newId("other");
    }
    onChange(next);
  };

  const typeOptions: AdminOption[] = [
    { value: "textarea", label: "Long text" },
    { value: "select", label: "Dropdown" },
  ];
  const optionSetOptions: AdminOption[] = (template.optionSets || []).map((set: any) => ({
    value: set.id,
    label: set.name,
  }));
  const sourceOptions: AdminOption[] = [
    { value: "", label: "Never" },
    ...getQuestionOptions(template, { optionSetId: followUp.optionSetId }).map(
      (item: any) => ({ value: item.id, label: item.label }),
    ),
  ];

  return (
    <View style={styles.followUpBox}>
      <AdminSelect
        label="Follow-up type"
        value={followUp.type || "textarea"}
        options={typeOptions}
        onChange={(value) => update({ type: value })}
      />
      <AdminField
        label="Follow-up label"
        value={followUp.label || ""}
        onChangeText={(label) => update({ label })}
      />
      {followUp.type === "select" ? (
        <>
          <AdminSelect
            label="Dropdown option set"
            value={followUp.optionSetId || ""}
            options={optionSetOptions}
            onChange={(optionSetId) => update({ optionSetId })}
            placeholder="Select option set"
          />
          <AdminSelect
            label="Shows “please specify” when"
            value={followUp.otherOptionId || ""}
            options={sourceOptions}
            onChange={(otherOptionId) => update({ otherOptionId })}
          />
          <AdminField
            label="Specify label"
            value={followUp.otherLabel || ""}
            onChangeText={(otherLabel) => update({ otherLabel })}
          />
        </>
      ) : (
        <AdminField
          label="Placeholder"
          value={followUp.placeholder || ""}
          onChangeText={(placeholder) => update({ placeholder })}
        />
      )}
      <CheckLine
        checked={followUp.required === true}
        onChange={(required) => update({ required })}
        label={`Required when “${option.label}” is selected`}
      />
    </View>
  );
}

function MultiOptionsEditor({
  options,
  onChange,
  template,
}: {
  options: any[];
  onChange: (options: any[]) => void;
  template: any;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const [removeFollowUpIndex, setRemoveFollowUpIndex] = useState<number | null>(null);

  const updateOption = (index: number, patch: any) =>
    onChange(options.map((option, i) => (i === index ? { ...option, ...patch } : option)));
  const move = (index: number, direction: number) => {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <View style={{ gap: 9 }}>
      {options.map((option, index) => {
        const isExpanded = expanded === option.id;
        return (
          <View key={option.id} style={styles.subCard}>
            <TextInput
              value={option.label}
              onChangeText={(label) => updateOption(index, { label })}
              placeholderTextColor={ADMIN.dim}
              style={styles.input}
            />
            <View style={[styles.rowIcons, { marginTop: 6 }]}>
              <IconButton
                icon="keyboard-arrow-up"
                label="Move up"
                disabled={index === 0}
                onPress={() => move(index, -1)}
              />
              <IconButton
                icon="keyboard-arrow-down"
                label="Move down"
                disabled={index === options.length - 1}
                onPress={() => move(index, 1)}
              />
              <IconButton
                icon="delete-outline"
                label="Remove option"
                tone="danger"
                onPress={() => setRemoveIndex(index)}
              />
            </View>

            <View style={styles.followUpActions}>
              <AdminPill
                label={option.followUp ? "Edit follow-up" : "Add follow-up"}
                tone={option.followUp ? "emerald" : "slate"}
                onPress={() => setExpanded(isExpanded ? null : option.id)}
              />
              {option.followUp ? (
                <AdminPill
                  label="Remove follow-up"
                  tone="rose"
                  onPress={() => setRemoveFollowUpIndex(index)}
                />
              ) : null}
            </View>

            {isExpanded ? (
              option.followUp ? (
                <FollowUpEditor
                  followUp={option.followUp}
                  option={option}
                  template={template}
                  onChange={(followUp) => updateOption(index, { followUp })}
                />
              ) : (
                <AddLink
                  label="Create follow-up field"
                  onPress={() =>
                    updateOption(index, {
                      followUp: {
                        id: newId("followup"),
                        type: "textarea",
                        label: "Please specify",
                        required: false,
                        otherFieldId: newId("other"),
                        otherLabel: "Please specify",
                      },
                    })
                  }
                />
              )
            ) : null}
          </View>
        );
      })}
      <AddLink
        label="Add option"
        onPress={() => onChange([...options, { id: newId("opt"), label: "New option" }])}
      />

      <AdminConfirm
        visible={removeIndex !== null}
        title="Remove Option"
        message={
          removeIndex !== null && options[removeIndex]?.followUp
            ? "Remove this option and any follow-up configured on it?"
            : "Remove this option?"
        }
        confirmText="Remove"
        danger
        onCancel={() => setRemoveIndex(null)}
        onConfirm={() => {
          if (removeIndex !== null) onChange(options.filter((_, i) => i !== removeIndex));
          setRemoveIndex(null);
        }}
      />
      <AdminConfirm
        visible={removeFollowUpIndex !== null}
        title="Remove Follow-up"
        message="Remove the follow-up field from this option?"
        confirmText="Remove"
        danger
        onCancel={() => setRemoveFollowUpIndex(null)}
        onConfirm={() => {
          if (removeFollowUpIndex !== null) {
            updateOption(removeFollowUpIndex, { followUp: undefined });
          }
          setRemoveFollowUpIndex(null);
        }}
      />
    </View>
  );
}

function RankGroupsEditor({
  groups,
  onChange,
}: {
  groups: any[];
  onChange: (groups: any[]) => void;
}) {
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const updateGroup = (index: number, patch: any) =>
    onChange(groups.map((group, i) => (i === index ? { ...group, ...patch } : group)));

  return (
    <View style={{ gap: 10 }}>
      {groups.map((group, groupIndex) => (
        <View key={group.id} style={styles.subCard}>
          <View style={styles.optionRow}>
            <TextInput
              value={group.heading}
              onChangeText={(heading) => updateGroup(groupIndex, { heading })}
              placeholderTextColor={ADMIN.dim}
              style={[styles.input, { flex: 1 }]}
            />
            <IconButton
              icon="delete-outline"
              label="Remove group"
              tone="danger"
              onPress={() => setRemoveIndex(groupIndex)}
            />
          </View>
          <View style={{ marginTop: 8 }}>
            <OptionsEditor
              options={group.options || []}
              onChange={(options) => updateGroup(groupIndex, { options })}
            />
          </View>
        </View>
      ))}
      <AddLink
        label="Add group"
        onPress={() =>
          onChange([
            ...groups,
            {
              id: newId("group"),
              heading: "New group",
              options: [{ id: newId("opt"), label: "New option" }],
            },
          ])
        }
      />
      <AdminConfirm
        visible={removeIndex !== null}
        title="Remove Group"
        message="Remove this rank group and its options?"
        confirmText="Remove"
        danger
        onCancel={() => setRemoveIndex(null)}
        onConfirm={() => {
          if (removeIndex !== null) onChange(groups.filter((_, i) => i !== removeIndex));
          setRemoveIndex(null);
        }}
      />
    </View>
  );
}

function ConditionEditor({
  question,
  draft,
  onChange,
}: {
  question: any;
  draft: any;
  onChange: (patch: any) => void;
}) {
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const otherQuestions = (draft.questions || []).filter(
    (item: any) => item.id !== question.id,
  );
  const conditions = question.showIf?.all || [];
  const numbers = useMemo(() => getQuestionNumbers(draft), [draft]);

  const setConditions = (next: any[]) => {
    if (next.length === 0) onChange({ showIf: undefined });
    else onChange({ showIf: { all: next } });
  };
  const updateCondition = (index: number, patch: any) =>
    setConditions(
      conditions.map((item: any, i: number) => (i === index ? { ...item, ...patch } : item)),
    );

  return (
    <View style={{ gap: 9 }}>
      {conditions.map((condition: any, index: number) => {
        const source = otherQuestions.find(
          (item: any) => item.id === condition.questionId,
        );
        const sourceOptions = source ? getQuestionOptions(draft, source) : [];
        const isScale = source?.type === "scale";
        const selectedQuestionId = condition.questionId || "";
        const questionOptions: AdminOption[] = [
          { value: "", label: "Select question" },
          ...otherQuestions.map((item: any) => ({
            value: item.id,
            label: formatQuestionLabel(
              numbers[item.id],
              item.label || item.id,
            ),
          })),
        ];
        return (
          <View key={index} style={styles.subCard}>
            <View style={styles.optionRow}>
              <View style={{ flex: 1 }}>
                <AdminSelect
                  label="Question"
                  value={selectedQuestionId}
                  options={questionOptions}
                  onChange={(value) =>
                    updateCondition(index, {
                      questionId: value,
                      anyOf: undefined,
                      lt: undefined,
                    })
                  }
                />
              </View>
              <IconButton
                icon="delete-outline"
                label="Remove condition"
                tone="danger"
                onPress={() => setRemoveIndex(index)}
              />
            </View>

            {source && !isScale ? (
              <View>
                <Text style={styles.microLabel}>Show when the answer is any of</Text>
                <View style={styles.chipsWrap}>
                  {sourceOptions.map((option: any) => {
                    const checked = (condition.anyOf || [])
                      .map(String)
                      .includes(String(option.id));
                    return (
                      <TouchableOpacity
                        key={option.id}
                        style={[styles.optionChip, checked && styles.optionChipOn]}
                        onPress={() => {
                          const current = (condition.anyOf || []).map(String);
                          const next = checked
                            ? current.filter((value: string) => value !== String(option.id))
                            : [...current, String(option.id)];
                          updateCondition(index, { anyOf: next });
                        }}
                      >
                        <MaterialIcons
                          name={checked ? "check-circle" : "radio-button-unchecked"}
                          size={14}
                          color={checked ? ADMIN.mint : ADMIN.dim}
                        />
                        <Text
                          style={[styles.optionChipText, checked && { color: ADMIN.mint }]}
                        >
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {source && isScale ? (
              <View style={styles.scaleConditionRow}>
                <Text style={styles.scaleConditionText}>
                  Show when the answer is less than
                </Text>
                <TextInput
                  value={condition.lt === undefined || condition.lt === null ? "" : String(condition.lt)}
                  onChangeText={(value) =>
                    updateCondition(index, {
                      lt: value === "" ? undefined : Number(value),
                    })
                  }
                  keyboardType="number-pad"
                  placeholderTextColor={ADMIN.dim}
                  style={[styles.input, { width: 86 }]}
                />
              </View>
            ) : null}
          </View>
        );
      })}
      <AddLink
        label="Add condition"
        onPress={() => setConditions([...conditions, { questionId: "", anyOf: [] }])}
      />
      <AdminConfirm
        visible={removeIndex !== null}
        title="Remove Condition"
        message="Remove this visibility condition?"
        confirmText="Remove"
        danger
        onCancel={() => setRemoveIndex(null)}
        onConfirm={() => {
          if (removeIndex !== null) {
            setConditions(conditions.filter((_: any, i: number) => i !== removeIndex));
          }
          setRemoveIndex(null);
        }}
      />
    </View>
  );
}

export function SurveyTemplateEditor({
  initialTemplate,
  onCancel,
  onSaved,
}: {
  initialTemplate: any;
  onCancel: () => void;
  onSaved?: (data?: any) => void | Promise<void>;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<any>(() => clone(initialTemplate));
  const [activeTab, setActiveTab] = useState<"questions" | "options">("questions");
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [deleteSectionId, setDeleteSectionId] = useState<string | null>(null);
  const [deleteQuestionId, setDeleteQuestionId] = useState<string | null>(null);
  const [deleteOptionSetId, setDeleteOptionSetId] = useState<string | null>(null);

  const numbers = useMemo(() => getQuestionNumbers(draft), [draft]);

  const patchDraft = (patch: any) => setDraft((current: any) => ({ ...current, ...patch }));
  const updateSection = (id: string, patch: any) =>
    patchDraft({
      sections: draft.sections.map((section: any) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    });

  const moveSection = (index: number, direction: number) => {
    const target = index + direction;
    if (target < 0 || target >= draft.sections.length) return;
    const next = [...draft.sections];
    [next[index], next[target]] = [next[target], next[index]];
    patchDraft({ sections: next });
  };

  const addSection = () => {
    const section = { id: newId("section"), label: "New section", note: "" };
    patchDraft({ sections: [...draft.sections, section] });
    setExpandedSection(section.id);
  };

  const requestDeleteSection = (section: any) => {
    const questionsInSection = draft.questions.filter(
      (question: any) => question.sectionId === section.id,
    );
    if (questionsInSection.length > 0) {
      toast.error("Move or delete the questions in this section first.");
      return;
    }
    if (draft.sections.length === 1) {
      toast.error("A survey needs at least one section.");
      return;
    }
    setDeleteSectionId(section.id);
  };

  const updateQuestion = (id: string, patch: any) =>
    patchDraft({
      questions: draft.questions.map((question: any) =>
        question.id === id ? { ...question, ...patch } : question,
      ),
    });

  const addQuestion = (sectionId: string) => {
    const firstSet = draft.optionSets?.[0];
    const question = {
      id: newId("question"),
      sectionId,
      label: "New question",
      type: "select",
      numberMode: "auto",
      required: false,
      optionSetId: firstSet?.id || "",
    };
    patchDraft({ questions: [...draft.questions, question] });
    setExpandedQuestion(question.id);
  };

  const deleteQuestion = (questionId: string) => {
    // Questions whose entire visibility depends on the deleted question are
    // archived with it, otherwise they would suddenly become always-visible.
    const deletedIds = new Set<string>([questionId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of draft.questions) {
        if (deletedIds.has(item.id)) continue;
        const conditions = item.showIf?.all || [];
        if (conditions.length === 0) continue;
        if (conditions.every((condition: any) => deletedIds.has(condition.questionId))) {
          deletedIds.add(item.id);
          changed = true;
        }
      }
    }

    const archived = draft.questions
      .filter((item: any) => deletedIds.has(item.id))
      .map((item: any) => ({ ...item, archivedNumber: numbers[item.id] || null }));

    const remaining = draft.questions
      .filter((item: any) => !deletedIds.has(item.id))
      .map((item: any) => {
        let next = item;
        if (item.showIf?.all?.some((condition: any) => deletedIds.has(condition.questionId))) {
          const conditions = item.showIf.all.filter(
            (condition: any) => !deletedIds.has(condition.questionId),
          );
          next = { ...next, showIf: conditions.length ? { all: conditions } : undefined };
        }
        if (item.labelWhen?.some((rule: any) => deletedIds.has(rule.questionId))) {
          const rules = item.labelWhen.filter(
            (rule: any) => !deletedIds.has(rule.questionId),
          );
          next = { ...next, labelWhen: rules.length ? rules : undefined };
        }
        return next;
      });

    patchDraft({
      questions: remaining,
      archivedQuestions: [...(draft.archivedQuestions || []), ...archived],
    });
    if (deletedIds.has(expandedQuestion || "")) setExpandedQuestion(null);
  };

  const moveQuestion = (question: any, direction: number) => {
    const sameSection = draft.questions
      .map((item: any, index: number) => ({ item, index }))
      .filter((entry: any) => entry.item.sectionId === question.sectionId);
    const position = sameSection.findIndex((entry: any) => entry.item.id === question.id);
    const target = position + direction;
    if (target < 0 || target >= sameSection.length) return;
    const next = [...draft.questions];
    const a = sameSection[position].index;
    const b = sameSection[target].index;
    [next[a], next[b]] = [next[b], next[a]];
    patchDraft({ questions: next });
  };

  const updateOptionSet = (id: string, patch: any) =>
    patchDraft({
      optionSets: draft.optionSets.map((set: any) =>
        set.id === id ? { ...set, ...patch } : set,
      ),
    });

  const addOptionSet = () => {
    const set = {
      id: newId("set"),
      name: "New option set",
      options: [{ id: newId("opt"), label: "Option 1" }],
    };
    patchDraft({ optionSets: [...draft.optionSets, set] });
  };

  const optionSetUsage = (setId: string) => {
    let count = 0;
    for (const question of draft.questions) {
      if (question.optionSetId === setId) count += 1;
      if (question.rating?.optionSetId === setId) count += 1;
      for (const option of question.options || []) {
        if (option.followUp?.optionSetId === setId) count += 1;
      }
    }
    return count;
  };

  const requestDeleteOptionSet = (set: any) => {
    const usage = optionSetUsage(set.id);
    if (usage > 0) {
      toast.error(
        `“${set.name}” is used by ${usage} question${usage === 1 ? "" : "s"}. Change those first.`,
      );
      return;
    }
    setDeleteOptionSetId(set.id);
  };

  const save = async () => {
    setError("");
    const validation = validateSurveyTemplate(draft);
    if (!validation.ok) {
      setError(validation.error || "Invalid survey template.");
      return;
    }
    setSaving(true);
    try {
      const response = await surveyTemplateApi.save(draft.key, draft);
      if (response.success === false) {
        setError(response.error || "Failed to save survey");
        return;
      }
      clearSurveyTemplateCache(draft.key);
      toast.success("Survey updated successfully.");
      if (onSaved) await onSaved(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to save survey"));
    } finally {
      setSaving(false);
    }
  };

  const deletingSection = draft.sections.find((section: any) => section.id === deleteSectionId);
  const deletingQuestion = draft.questions.find(
    (question: any) => question.id === deleteQuestionId,
  );
  const deletingOptionSet = (draft.optionSets || []).find(
    (set: any) => set.id === deleteOptionSetId,
  );

  return (
    <View>
      <TouchableOpacity style={styles.backLink} onPress={onCancel}>
        <MaterialIcons name="arrow-back" size={16} color={ADMIN.muted} />
        <Text style={styles.backLinkText}>Back to surveys</Text>
      </TouchableOpacity>

      <Text style={styles.editorTitle}>Edit {draft.title}</Text>
      <Text style={styles.editorSubtitle}>
        Change wording, options, ordering and conditional questions. Existing answers stay intact.
      </Text>

      <View style={styles.editorActions}>
        <AdminButton title="Cancel" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
        <AdminButton
          title="Save Survey"
          icon="save"
          onPress={save}
          loading={saving}
          style={{ flex: 1.3 }}
        />
      </View>

      {error ? <AdminNotice message={error} /> : null}

      <View style={styles.editorTabs}>
        <TouchableOpacity
          style={[styles.editorTab, activeTab === "questions" && styles.editorTabActive]}
          onPress={() => setActiveTab("questions")}
        >
          <Text
            style={[styles.editorTabText, activeTab === "questions" && styles.editorTabTextActive]}
          >
            Sections &amp; Questions
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.editorTab, activeTab === "options" && styles.editorTabActive]}
          onPress={() => setActiveTab("options")}
        >
          <Text
            style={[styles.editorTabText, activeTab === "options" && styles.editorTabTextActive]}
          >
            Option Sets
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === "options" ? (
        <View style={{ gap: 12 }}>
          {(draft.optionSets || []).map((set: any) => {
            const usage = optionSetUsage(set.id);
            return (
              <View key={set.id} style={styles.optionSetCard}>
                <View style={styles.optionRow}>
                  <TextInput
                    value={set.name}
                    onChangeText={(name) => updateOptionSet(set.id, { name })}
                    placeholderTextColor={ADMIN.dim}
                    style={[styles.input, { flex: 1, fontWeight: "700" }]}
                  />
                  <IconButton
                    icon="delete-outline"
                    label="Delete option set"
                    tone="danger"
                    disabled={usage > 0}
                    onPress={() => requestDeleteOptionSet(set)}
                  />
                </View>
                <Text style={styles.usageText}>{usage} used</Text>
                <OptionsEditor
                  options={set.options || []}
                  onChange={(options) => updateOptionSet(set.id, { options })}
                />
              </View>
            );
          })}
          <TouchableOpacity style={styles.dashedButton} onPress={addOptionSet}>
            <Text style={styles.dashedButtonText}>+ Add Option Set</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          <View style={styles.baseCard}>
            <AdminField
              label="Survey title"
              value={draft.title || ""}
              onChangeText={(title) => patchDraft({ title })}
            />
            <AdminField
              label="Survey date label"
              value={draft.dateLabel || ""}
              onChangeText={(dateLabel) => patchDraft({ dateLabel })}
            />
            <AdminField
              label="Intro text"
              multiline
              value={draft.intro || ""}
              onChangeText={(intro) => patchDraft({ intro })}
            />
            <AdminField
              label="Notice (optional)"
              multiline
              value={draft.notice || ""}
              onChangeText={(notice) => patchDraft({ notice })}
            />
          </View>

          {(draft.sections || []).map((section: any, sectionIndex: number) => {
            const sectionQuestions = draft.questions.filter(
              (question: any) => question.sectionId === section.id,
            );
            const noteOpen = expandedSection === section.id;
            return (
              <View key={section.id} style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTopRow}>
                    <Text style={styles.sectionTag}>Section {sectionIndex + 1}</Text>
                    <View style={styles.rowIcons}>
                      <IconButton
                        icon="keyboard-arrow-up"
                        label="Move section up"
                        disabled={sectionIndex === 0}
                        onPress={() => moveSection(sectionIndex, -1)}
                      />
                      <IconButton
                        icon="keyboard-arrow-down"
                        label="Move section down"
                        disabled={sectionIndex === draft.sections.length - 1}
                        onPress={() => moveSection(sectionIndex, 1)}
                      />
                      <IconButton
                        icon="notes"
                        label="Edit section note"
                        tone={noteOpen ? "primary" : "default"}
                        onPress={() => setExpandedSection(noteOpen ? null : section.id)}
                      />
                      <IconButton
                        icon="delete-outline"
                        label="Delete section"
                        tone="danger"
                        onPress={() => requestDeleteSection(section)}
                      />
                    </View>
                  </View>
                  <TextInput
                    value={section.label}
                    onChangeText={(label) => updateSection(section.id, { label })}
                    placeholderTextColor={ADMIN.dim}
                    style={[styles.input, { marginTop: 8, fontWeight: "700" }]}
                  />
                </View>

                {noteOpen ? (
                  <View style={styles.sectionNote}>
                    <AdminField
                      label="Section note (shown before the questions)"
                      multiline
                      value={section.note || ""}
                      onChangeText={(note) => updateSection(section.id, { note })}
                    />
                  </View>
                ) : null}

                <View>
                  {sectionQuestions.map((question: any) => {
                    const isOpen = expandedQuestion === question.id;
                    const typeLabel =
                      QUESTION_TYPES.find(
                        (type) => type.value === (question.type || "select"),
                      )?.label || "";
                    const meta = [
                      typeLabel,
                      question.required ? "required" : null,
                      question.showIf?.all?.length
                        ? `${question.showIf.all.length} condition(s)`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const optionSetChoices: AdminOption[] = [
                      ...(draft.optionSets || []).map((set: any) => ({
                        value: set.id,
                        label: set.name,
                      })),
                      { value: "__custom__", label: "Custom options for this question" },
                    ];
                    const sectionChoices: AdminOption[] = draft.sections.map(
                      (item: any) => ({ value: item.id, label: item.label }),
                    );
                    const typeChoices: AdminOption[] = QUESTION_TYPES.map((type) => ({
                      value: type.value,
                      label: type.label,
                    }));
                    const numberingChoices: AdminOption[] = [
                      { value: "auto", label: "Automatic" },
                      { value: "fixed", label: "Fixed number" },
                      { value: "hidden", label: "Hidden" },
                    ];
                    const rankOptionChoices: AdminOption[] = [
                      { value: "", label: "None" },
                      ...(question.groups || []).flatMap((group: any) =>
                        (group.options || []).map((option: any) => ({
                          value: option.id,
                          label: option.label,
                        })),
                      ),
                    ];

                    return (
                      <View key={question.id} style={styles.questionBlock}>
                        <View style={styles.questionHeader}>
                          <TouchableOpacity
                            style={styles.questionSummary}
                            activeOpacity={0.75}
                            onPress={() => setExpandedQuestion(isOpen ? null : question.id)}
                          >
                            <View style={styles.numberCircle}>
                              <Text style={styles.numberText}>
                                {numbers[question.id] || "—"}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.questionLabel}>
                                {question.label || "(untitled question)"}
                              </Text>
                              <Text style={styles.questionMeta}>{meta}</Text>
                            </View>
                          </TouchableOpacity>
                          <View style={styles.questionTools}>
                            <IconButton
                              icon="keyboard-arrow-up"
                              label="Move up"
                              onPress={() => moveQuestion(question, -1)}
                            />
                            <IconButton
                              icon="keyboard-arrow-down"
                              label="Move down"
                              onPress={() => moveQuestion(question, 1)}
                            />
                            <IconButton
                              icon={isOpen ? "expand-less" : "edit"}
                              label={isOpen ? "Collapse" : "Edit question"}
                              tone="primary"
                              onPress={() =>
                                setExpandedQuestion(isOpen ? null : question.id)
                              }
                            />
                            <IconButton
                              icon="delete-outline"
                              label="Delete question"
                              tone="danger"
                              onPress={() => setDeleteQuestionId(question.id)}
                            />
                          </View>
                        </View>

                        {isOpen ? (
                          <View style={styles.questionEditor}>
                            <AdminSelect
                              label="Section"
                              value={question.sectionId}
                              options={sectionChoices}
                              onChange={(sectionId) =>
                                updateQuestion(question.id, { sectionId })
                              }
                            />
                            <AdminSelect
                              label="Question type"
                              value={question.type || "select"}
                              options={typeChoices}
                              onChange={(type) => {
                                const patch: any = { type };
                                if (type === "multiSelect" && !Array.isArray(question.options)) {
                                  patch.options = [];
                                  patch.rating = {
                                    enabled: true,
                                    optionSetId: draft.optionSets?.[0]?.id || "",
                                    label: "How helpful was this?",
                                  };
                                }
                                if (type === "rank" && !Array.isArray(question.groups)) {
                                  patch.limit = 3;
                                  patch.groups = [];
                                }
                                if (type === "scale") {
                                  patch.min = question.min ?? 0;
                                  patch.max = question.max ?? 10;
                                }
                                updateQuestion(question.id, patch);
                              }}
                            />
                            <AdminField
                              label="Question text"
                              multiline
                              value={question.label || ""}
                              onChangeText={(label) =>
                                updateQuestion(question.id, { label })
                              }
                            />
                            <AdminField
                              label="Helper text (optional)"
                              value={question.helperText || ""}
                              onChangeText={(helperText) =>
                                updateQuestion(question.id, { helperText })
                              }
                            />
                            <AdminSelect
                              label="Numbering"
                              value={question.numberMode || "auto"}
                              options={numberingChoices}
                              onChange={(numberMode) =>
                                updateQuestion(question.id, { numberMode })
                              }
                            />
                            {question.numberMode === "fixed" ? (
                              <AdminField
                                label="Fixed number"
                                placeholder="e.g. 14a"
                                value={question.fixedNumber || ""}
                                onChangeText={(fixedNumber) =>
                                  updateQuestion(question.id, { fixedNumber })
                                }
                              />
                            ) : null}

                            <View style={styles.checkRow}>
                              <CheckLine
                                checked={question.required === true}
                                onChange={(required) =>
                                  updateQuestion(question.id, { required })
                                }
                                label="Required"
                              />
                              <CheckLine
                                checked={question.indent === true}
                                onChange={(indent) =>
                                  updateQuestion(question.id, { indent })
                                }
                                label="Indent (follow-up question)"
                              />
                            </View>

                            {question.type === "select" || question.type === "radio" ? (
                              <View style={styles.typeCard}>
                                <AdminSelect
                                  label="Options source"
                                  value={question.optionSetId || "__custom__"}
                                  options={optionSetChoices}
                                  onChange={(value) => {
                                    if (value === "__custom__") {
                                      updateQuestion(question.id, {
                                        optionSetId: "",
                                        options:
                                          Array.isArray(question.options) &&
                                          question.options.length
                                            ? question.options
                                            : [{ id: newId("opt"), label: "Option 1" }],
                                      });
                                    } else {
                                      updateQuestion(question.id, {
                                        optionSetId: value,
                                        options: undefined,
                                      });
                                    }
                                  }}
                                />
                                {!question.optionSetId ? (
                                  <OptionsEditor
                                    options={question.options || []}
                                    onChange={(options) =>
                                      updateQuestion(question.id, { options })
                                    }
                                  />
                                ) : null}
                              </View>
                            ) : null}

                            {question.type === "textarea" ? (
                              <AdminField
                                label="Placeholder (optional)"
                                value={question.placeholder || ""}
                                onChangeText={(placeholder) =>
                                  updateQuestion(question.id, { placeholder })
                                }
                              />
                            ) : null}

                            {question.type === "scale" ? (
                              <>
                                <AdminField
                                  label="Minimum"
                                  keyboardType="number-pad"
                                  value={String(question.min ?? 0)}
                                  onChangeText={(value) =>
                                    updateQuestion(question.id, {
                                      min: value === "" ? 0 : Number(value.replace(/[^0-9.-]/g, "")),
                                    })
                                  }
                                />
                                <AdminField
                                  label="Maximum"
                                  keyboardType="number-pad"
                                  value={String(question.max ?? 10)}
                                  onChangeText={(value) =>
                                    updateQuestion(question.id, {
                                      max: value === "" ? 0 : Number(value.replace(/[^0-9.-]/g, "")),
                                    })
                                  }
                                />
                              </>
                            ) : null}

                            {question.type === "multiSelect" ? (
                              <View style={styles.typeCard}>
                                <CheckLine
                                  checked={question.rating?.enabled === true}
                                  onChange={(enabled) =>
                                    updateQuestion(question.id, {
                                      rating: {
                                        enabled,
                                        optionSetId:
                                          question.rating?.optionSetId ||
                                          draft.optionSets?.[0]?.id ||
                                          "",
                                        label:
                                          question.rating?.label || "How helpful was this?",
                                      },
                                    })
                                  }
                                  label="Ask a rating for each selected option"
                                />
                                {question.rating?.enabled ? (
                                  <>
                                    <AdminSelect
                                      label="Rating option set"
                                      value={question.rating.optionSetId || ""}
                                      options={(draft.optionSets || []).map((set: any) => ({
                                        value: set.id,
                                        label: set.name,
                                      }))}
                                      onChange={(optionSetId) =>
                                        updateQuestion(question.id, {
                                          rating: { ...question.rating, optionSetId },
                                        })
                                      }
                                      placeholder="Select option set"
                                    />
                                    <AdminField
                                      label="Rating label"
                                      value={question.rating.label || ""}
                                      onChangeText={(label) =>
                                        updateQuestion(question.id, {
                                          rating: { ...question.rating, label },
                                        })
                                      }
                                    />
                                  </>
                                ) : null}
                                <MultiOptionsEditor
                                  options={question.options || []}
                                  template={draft}
                                  onChange={(options) =>
                                    updateQuestion(question.id, { options })
                                  }
                                />
                              </View>
                            ) : null}

                            {question.type === "rank" ? (
                              <View style={styles.typeCard}>
                                <AdminField
                                  label="How many options must be ranked"
                                  keyboardType="number-pad"
                                  value={String(question.limit ?? 3)}
                                  onChangeText={(value) =>
                                    updateQuestion(question.id, {
                                      limit: value === "" ? 1 : Number(value.replace(/[^0-9]/g, "")),
                                    })
                                  }
                                />
                                <AdminField
                                  label="Validation message"
                                  value={question.validationMessage || ""}
                                  onChangeText={(validationMessage) =>
                                    updateQuestion(question.id, { validationMessage })
                                  }
                                />
                                <AdminSelect
                                  label="“Other” option"
                                  value={question.otherOptionId || ""}
                                  options={rankOptionChoices}
                                  onChange={(otherOptionId) =>
                                    updateQuestion(question.id, { otherOptionId })
                                  }
                                />
                                <AdminField
                                  label="“Other” field label"
                                  value={question.otherLabel || ""}
                                  onChangeText={(otherLabel) =>
                                    updateQuestion(question.id, { otherLabel })
                                  }
                                />
                                <RankGroupsEditor
                                  groups={question.groups || []}
                                  onChange={(groups) =>
                                    updateQuestion(question.id, { groups })
                                  }
                                />
                              </View>
                            ) : null}

                            <View style={styles.typeCard}>
                              <Text style={styles.microLabel}>
                                Show this question only when…
                              </Text>
                              <ConditionEditor
                                question={question}
                                draft={draft}
                                onChange={(patch) => updateQuestion(question.id, patch)}
                              />
                            </View>

                            <AdminField
                              label="Bullet points shown above the answer (one per line, optional)"
                              multiline
                              value={(question.descriptionList || []).join("\n")}
                              onChangeText={(value) =>
                                updateQuestion(question.id, {
                                  descriptionList: value
                                    .split("\n")
                                    .map((line) => line.trim())
                                    .filter(Boolean),
                                })
                              }
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}

                  <View style={{ padding: 12 }}>
                    <AddLink
                      label="Add question to this section"
                      onPress={() => addQuestion(section.id)}
                    />
                  </View>
                </View>
              </View>
            );
          })}

          <TouchableOpacity style={styles.dashedButton} onPress={addSection}>
            <Text style={styles.dashedButtonText}>+ Add Section</Text>
          </TouchableOpacity>
        </View>
      )}

      <AdminConfirm
        visible={Boolean(deletingSection)}
        title="Delete Section"
        message="Delete this section?"
        confirmText="Delete"
        danger
        onCancel={() => setDeleteSectionId(null)}
        onConfirm={() => {
          if (deleteSectionId) {
            patchDraft({
              sections: draft.sections.filter((item: any) => item.id !== deleteSectionId),
            });
          }
          setDeleteSectionId(null);
        }}
      />
      <AdminConfirm
        visible={Boolean(deletingQuestion)}
        title="Delete Question"
        message="Delete this question? Existing answers will be kept under “Removed questions”."
        confirmText="Delete"
        danger
        onCancel={() => setDeleteQuestionId(null)}
        onConfirm={() => {
          if (deleteQuestionId) deleteQuestion(deleteQuestionId);
          setDeleteQuestionId(null);
        }}
      />
      <AdminConfirm
        visible={Boolean(deletingOptionSet)}
        title="Delete Option Set"
        message={`Delete option set “${deletingOptionSet?.name || ""}”?`}
        confirmText="Delete"
        danger
        onCancel={() => setDeleteOptionSetId(null)}
        onConfirm={() => {
          if (deleteOptionSetId) {
            patchDraft({
              optionSets: (draft.optionSets || []).filter(
                (item: any) => item.id !== deleteOptionSetId,
              ),
            });
          }
          setDeleteOptionSetId(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginBottom: 10,
  },
  backLinkText: {
    color: ADMIN.muted,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  editorTitle: { color: ADMIN.text, fontSize: 21, fontWeight: "900" },
  editorSubtitle: { color: ADMIN.muted, fontSize: 11.5, lineHeight: 17, marginTop: 4 },
  editorActions: { flexDirection: "row", gap: 9, marginTop: 14, marginBottom: 14 },
  editorTabs: {
    flexDirection: "row",
    gap: 7,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.border,
    paddingBottom: 10,
    marginBottom: 14,
  },
  editorTab: {
    borderRadius: 999,
    backgroundColor: ADMIN.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  editorTabActive: { backgroundColor: ADMIN.primary },
  editorTabText: { color: ADMIN.textSoft, fontSize: 11.5, fontWeight: "700" },
  editorTabTextActive: { color: "#ffffff" },
  baseCard: {
    backgroundColor: ADMIN.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ADMIN.border,
    padding: 13,
    marginBottom: 14,
  },
  sectionCard: {
    backgroundColor: ADMIN.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ADMIN.border,
    marginBottom: 14,
    overflow: "hidden",
  },
  sectionHeader: {
    backgroundColor: ADMIN.surface,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  sectionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTag: {
    color: ADMIN.mint,
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  sectionNote: {
    paddingHorizontal: 12,
    paddingTop: 12,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  questionBlock: {
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  questionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: 6,
    padding: 12,
  },
  questionSummary: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    flex: 1,
    minWidth: 160,
  },
  numberCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(4,120,87,0.09)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  numberText: { color: ADMIN.mint, fontSize: 10, fontWeight: "900" },
  questionLabel: { color: ADMIN.text, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  questionMeta: {
    color: ADMIN.dim,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 3,
  },
  questionTools: { flexDirection: "row", alignItems: "center", marginLeft: "auto" },
  questionEditor: {
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  typeCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.surface,
    padding: 11,
    marginBottom: 12,
  },
  optionSetCard: {
    backgroundColor: ADMIN.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ADMIN.border,
    padding: 13,
    gap: 8,
  },
  usageText: {
    color: ADMIN.dim,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    textAlign: "right",
  },
  dashedButton: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: ADMIN.borderStrong,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  dashedButtonText: {
    color: ADMIN.textSoft,
    fontSize: 10.5,
    fontWeight: "900",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    borderRadius: 9,
    backgroundColor: ADMIN.input,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    color: ADMIN.text,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIcons: { flexDirection: "row", alignItems: "center", gap: 1, marginLeft: "auto" },
  addLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingVertical: 3,
  },
  addLinkText: { color: ADMIN.primary, fontSize: 12, fontWeight: "700" },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
  },
  followUpBox: {
    marginTop: 8,
    marginLeft: 6,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: ADMIN.borderStrong,
  },
  subCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.card,
    padding: 10,
  },
  followUpActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  checkLine: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 130 },
  checkSquare: {
    width: 17,
    height: 17,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: ADMIN.dim,
    alignItems: "center",
    justifyContent: "center",
  },
  checkSquareOn: { backgroundColor: ADMIN.primary, borderColor: ADMIN.primary },
  checkLineText: { flex: 1, color: ADMIN.textSoft, fontSize: 11.5, fontWeight: "600", lineHeight: 16 },
  checkRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 13,
  },
  microLabel: {
    color: ADMIN.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
    textTransform: "uppercase",
    marginBottom: 7,
  },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  optionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  optionChipOn: {
    backgroundColor: "rgba(4,120,87,0.07)",
    borderColor: "rgba(4,120,87,0.25)",
  },
  optionChipText: { color: ADMIN.textSoft, fontSize: 11, fontWeight: "600" },
  scaleConditionRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  scaleConditionText: { color: ADMIN.textSoft, fontSize: 11.5, flexShrink: 1 },
});
