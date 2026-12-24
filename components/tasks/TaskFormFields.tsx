import { WebDateField, WebSelectField } from "@/components/ui/FormFields";
import {
  TASK_TIME_SLOTS,
  TASK_TIME_SLOT_LABELS,
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MAX_WORDS,
  countTaskTitleWords,
  validateTaskTitle,
} from "@/lib/tasks";
import React from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export interface TaskFormState {
  title: string;
  description: string;
  priority: string;
  timeSlot: string;
  plannedDate: string;
  deadline: string;
}

function TaskTitleInput({
  value,
  onChange,
  label = "Title",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const words = countTaskTitleWords(value);
  const overChars = String(value || "").length > TASK_TITLE_MAX_CHARS;
  const overWords = words > TASK_TITLE_MAX_WORDS;
  const error = overChars || overWords ? validateTaskTitle(value) : null;

  return (
    <View style={{ marginBottom: 12 }}>
      <View style={styles.titleHeader}>
        <Text style={styles.label}>{label.toUpperCase()}</Text>
        <Text
          style={[
            styles.titleCounter,
            (overChars || overWords) && { color: "#ba1a1a" },
          ]}
        >
          {String(value || "").length}/{TASK_TITLE_MAX_CHARS} chars · {words}/{TASK_TITLE_MAX_WORDS} words
        </Text>
      </View>
      <TextInput
        value={value}
        maxLength={TASK_TITLE_MAX_CHARS}
        onChangeText={onChange}
        placeholder="e.g. Submit monthly school attendance report"
        placeholderTextColor="rgba(61,73,69,0.7)"
        style={styles.input}
      />
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : (
        <Text style={styles.helperText}>
          Keep it short — up to {TASK_TITLE_MAX_WORDS} words or {TASK_TITLE_MAX_CHARS} characters.
        </Text>
      )}
    </View>
  );
}

/**
 * Shared task form matching the web app's `components/tasks/TaskFormFields.jsx`
 * (used by the Monthly Planner add-task modal).
 */
export function TaskFormFields({
  form,
  setForm,
  titleLabel = "Title",
}: {
  form: TaskFormState;
  setForm: React.Dispatch<React.SetStateAction<TaskFormState>>;
  titleLabel?: string;
}) {
  const updateField = <K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <View>
      <TaskTitleInput
        value={form.title}
        onChange={(value) => updateField("title", value)}
        label={titleLabel}
      />

      <View style={{ marginBottom: 12 }}>
        <Text style={styles.label}>DESCRIPTION</Text>
        <TextInput
          value={form.description}
          onChangeText={(value) => updateField("description", value)}
          placeholder="Add context, links or acceptance criteria..."
          placeholderTextColor="rgba(61,73,69,0.7)"
          multiline
          style={[styles.input, styles.textarea]}
        />
      </View>

      <WebSelectField
        compact
        label="Priority"
        value={form.priority || "Medium"}
        options={TASK_PRIORITIES.map((item) => ({ value: item, label: item }))}
        onChange={(value) => updateField("priority", value)}
        placeholder="Medium"
        searchable={false}
      />

      <WebSelectField
        compact
        label="Time Slot"
        value={form.timeSlot}
        options={TASK_TIME_SLOTS.map((slot) => ({
          value: slot,
          label: TASK_TIME_SLOT_LABELS[slot],
        }))}
        onChange={(value) => updateField("timeSlot", value)}
        placeholder="Select time slot"
        searchable={false}
      />

      <WebDateField
        compact
        label="Planned Date"
        value={form.plannedDate}
        onChange={(value) => updateField("plannedDate", value)}
      />

      <WebDateField
        compact
        label="Deadline"
        required
        value={form.deadline}
        min={form.plannedDate || undefined}
        onChange={(value) => updateField("deadline", value)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  titleHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    columnGap: 8,
    rowGap: 2,
  },
  titleCounter: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    color: "#3d4945",
  },
  input: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  textarea: {
    minHeight: 78,
    textAlignVertical: "top",
    paddingTop: 8,
  },
  helperText: {
    fontSize: 11,
    lineHeight: 15,
    color: "#3d4945",
    marginTop: 4,
  },
  errorText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    color: "#ba1a1a",
    marginTop: 4,
  },
});
