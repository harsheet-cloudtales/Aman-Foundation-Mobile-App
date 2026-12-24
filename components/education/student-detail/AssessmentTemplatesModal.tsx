import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { validateInteger } from "@/lib/validation";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EDU } from "../educationTheme";

type TemplateType = "fln-category" | "fln-question" | "sel-question" | "subject";

interface TemplateEditor {
  type: TemplateType;
  id: string | null;
  name: string;
  questionText: string;
  marks: string | number;
  order: string | number;
  categoryId: string;
  options: string[];
}

const DEFAULT_SEL_OPTIONS = [
  "Too Easy",
  "Easy",
  "Hard",
  "Too Hard",
  "Can with Teachers Help",
];

const DEFAULT_SUBJECT_OPTIONS = [
  "words",
  "letter",
  "beginner",
  "paragraph (STD 1 level text)",
  "absent",
];

function normalizeOptions(options: string[] = []) {
  return (options || []).map((option) => String(option).trim()).filter(Boolean);
}

/**
 * Assessment Templates modal (RF categories/questions, SEL questions and
 * Subject templates) ported from the web school detail page.
 */
export function AssessmentTemplatesModal({
  visible,
  onClose,
  onChanged,
  onNotify,
}: {
  visible: boolean;
  onClose: () => void;
  onChanged?: () => Promise<void> | void;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const [templates, setTemplates] = useState<{
    flnCategories: any[];
    selQuestions: any[];
    subjectTemplates: any[];
  }>({ flnCategories: [], selQuestions: [], subjectTemplates: [] });
  const [activeTab, setActiveTab] = useState<"fln" | "sel" | "subjects">("fln");
  const [editor, setEditor] = useState<TemplateEditor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: TemplateType;
    id: string;
    label: string;
  } | null>(null);
  const [removeOptionIndex, setRemoveOptionIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    try {
      const [flnRes, selRes, subjRes] = await Promise.all([
        api.get<{ success: boolean; data?: any[] }>("/api/assessment-templates/fln-categories"),
        api.get<{ success: boolean; data?: any[] }>("/api/assessment-templates/sel-questions"),
        api.get<{ success: boolean; data?: any[] }>(
          "/api/assessment-templates/subjects?includeArchived=1",
        ),
      ]);
      setTemplates({
        flnCategories: flnRes.success ? flnRes.data || [] : [],
        selQuestions: selRes.success ? selRes.data || [] : [],
        subjectTemplates: subjRes.success ? subjRes.data || [] : [],
      });
    } catch (err) {
      console.error("Failed to load assessment templates:", err);
      setError(errorMessage(err, "Failed to load assessment templates"));
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    setActiveTab("fln");
    setEditor(null);
    setDeleteTarget(null);
    setRemoveOptionIndex(null);
    setError(null);
    setSaving(false);
    void loadTemplates();
  }, [visible, loadTemplates]);

  const openEditor = (type: TemplateType, item: any = null, extra: any = {}) => {
    const defaultOptions =
      type === "sel-question"
        ? DEFAULT_SEL_OPTIONS
        : type === "subject"
          ? DEFAULT_SUBJECT_OPTIONS
          : [];
    setEditor({
      type,
      id: item?.id || null,
      name: item?.name || "",
      questionText: item?.questionText || "",
      marks: item?.marks ?? 1,
      order: item?.order ?? extra.order ?? 0,
      categoryId: item?.categoryId || extra.categoryId || "",
      options: Array.isArray(item?.options) ? [...item.options] : [...defaultOptions],
    });
    setError(null);
  };

  const updateEditor = (patch: Partial<TemplateEditor>) => {
    setEditor((current) => (current ? { ...current, ...patch } : current));
  };

  const handleSave = async () => {
    if (!editor || saving) return;
    if (
      (editor.type === "fln-category" || editor.type === "subject") &&
      !editor.name.trim()
    ) {
      setError("Name is required.");
      return;
    }
    if (
      (editor.type === "fln-question" || editor.type === "sel-question") &&
      !editor.questionText.trim()
    ) {
      setError("Question text is required.");
      return;
    }
    if (editor.type === "fln-question") {
      const marksError = validateInteger(editor.marks, {
        required: true,
        min: 1,
        max: 1000,
      });
      if (marksError) {
        setError(marksError);
        return;
      }
      if (!editor.categoryId) {
        setError("Category is required.");
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const { type, id: templateId } = editor;
      let endpoint = "";
      let payload: Record<string, unknown> = {};
      const order = parseInt(String(editor.order), 10) || 0;

      if (type === "fln-category") {
        endpoint = templateId
          ? `/api/assessment-templates/fln-categories/${templateId}`
          : "/api/assessment-templates/fln-categories";
        payload = { name: editor.name.trim(), order };
      } else if (type === "fln-question") {
        endpoint = templateId
          ? `/api/assessment-templates/fln-questions/${templateId}`
          : "/api/assessment-templates/fln-questions";
        payload = {
          categoryId: editor.categoryId,
          questionText: editor.questionText.trim(),
          marks: editor.marks === "" ? 0 : Number(editor.marks),
          order,
        };
      } else if (type === "sel-question") {
        endpoint = templateId
          ? `/api/assessment-templates/sel-questions/${templateId}`
          : "/api/assessment-templates/sel-questions";
        payload = {
          questionText: editor.questionText.trim(),
          options: normalizeOptions(editor.options),
          order,
        };
      } else {
        endpoint = templateId
          ? `/api/assessment-templates/subjects/${templateId}`
          : "/api/assessment-templates/subjects";
        payload = {
          name: editor.name.trim(),
          options: normalizeOptions(editor.options),
          order,
        };
      }

      const response = templateId
        ? await api.put<{ success?: boolean; error?: string }>(endpoint, payload)
        : await api.post<{ success?: boolean; error?: string }>(endpoint, payload);
      if (response?.success === false) {
        throw new Error(response.error || "Failed to save template");
      }
      await loadTemplates();
      await onChanged?.();
      setEditor(null);
      onNotify?.("Template saved", "success");
    } catch (err) {
      setError(errorMessage(err, "Failed to save template"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    const endpointMap: Record<TemplateType, string> = {
      "fln-category": `/api/assessment-templates/fln-categories/${target.id}`,
      "fln-question": `/api/assessment-templates/fln-questions/${target.id}`,
      "sel-question": `/api/assessment-templates/sel-questions/${target.id}`,
      subject: `/api/assessment-templates/subjects/${target.id}`,
    };
    try {
      const response = await api.del<{ success?: boolean; error?: string }>(
        endpointMap[target.type],
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to delete template");
      }
      await loadTemplates();
      await onChanged?.();
      if (target.type === "subject") onNotify?.("Subject archived", "success");
    } catch (err) {
      onNotify?.(errorMessage(err, "Failed to delete template"), "error");
    }
  };

  const handleRestore = async (subject: any) => {
    try {
      const response = await api.put<{ success?: boolean; error?: string }>(
        `/api/assessment-templates/subjects/${subject.id}`,
        { archived: false },
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to restore subject");
      }
      await loadTemplates();
      await onChanged?.();
      onNotify?.("Subject restored", "success");
    } catch (err) {
      onNotify?.(errorMessage(err, "Failed to restore subject"), "error");
    }
  };

  const editorTitle = editor
    ? `${editor.id ? "Edit" : "Add"} ${
        editor.type === "fln-category"
          ? "RF Category"
          : editor.type === "fln-question"
            ? "RF Question"
            : editor.type === "sel-question"
              ? "SEL Question"
              : "Subject Template"
      }`
    : "Assessment Templates";

  return (
    <>
      <WebModal
        visible={visible}
        title={editorTitle}
        onClose={() => {
          if (editor) {
            setEditor(null);
            setError(null);
          } else {
            onClose();
          }
        }}
        footer={
          editor ? (
            <View style={{ gap: 8 }}>
              {error ? <Text style={styles.footerError}>{error}</Text> : null}
              <TouchableOpacity
                disabled={saving}
                onPress={() => void handleSave()}
                style={[styles.primaryButton, saving && { opacity: 0.5 }]}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? "Saving..." : "Save"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={saving}
                onPress={() => {
                  setEditor(null);
                  setError(null);
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : undefined
        }
      >
        {editor ? (
          <>
            {error ? (
              <View style={{ marginBottom: 12 }}>
                <ErrorNotice message={error} />
              </View>
            ) : null}
            {editor.type === "fln-category" ? (
              <WebTextField
                label="Category Name"
                required
                value={editor.name}
                onChangeText={(value) => updateEditor({ name: value })}
              />
            ) : null}
            {editor.type === "fln-question" ? (
              <>
                <WebSelectField
                  label="Category"
                  required
                  value={editor.categoryId}
                  options={[
                    { value: "", label: "Select category" },
                    ...templates.flnCategories.map((category) => ({
                      value: category.id,
                      label: category.name,
                    })),
                  ]}
                  onChange={(value) => updateEditor({ categoryId: value })}
                  searchable={false}
                  presentation="inline"
                />
                <WebTextField
                  label="Question Text"
                  required
                  value={editor.questionText}
                  onChangeText={(value) => updateEditor({ questionText: value })}
                  multiline
                />
                <WebTextField
                  label="Marks"
                  required
                  value={String(editor.marks)}
                  onChangeText={(value) =>
                    updateEditor({ marks: value.replace(/[^\d.]/g, "") })
                  }
                  keyboardType="decimal-pad"
                />
              </>
            ) : null}
            {editor.type === "sel-question" ? (
              <WebTextField
                label="Question Text"
                required
                value={editor.questionText}
                onChangeText={(value) => updateEditor({ questionText: value })}
                multiline
              />
            ) : null}
            {editor.type === "subject" ? (
              <WebTextField
                label="Subject Name"
                required
                value={editor.name}
                onChangeText={(value) => updateEditor({ name: value })}
              />
            ) : null}
            <WebTextField
              label="Order"
              value={String(editor.order)}
              onChangeText={(value) =>
                updateEditor({ order: value.replace(/\D+/g, "") })
              }
              keyboardType="number-pad"
            />
            {editor.type === "sel-question" || editor.type === "subject" ? (
              <View style={{ gap: 8 }}>
                <View style={styles.optionHeader}>
                  <Text style={styles.optionHeaderLabel}>Dropdown Options</Text>
                  <TouchableOpacity
                    onPress={() =>
                      updateEditor({ options: [...(editor.options || []), ""] })
                    }
                    style={styles.inlineAddButton}
                  >
                    <MaterialIcons name="add" size={14} color={EDU.primary} />
                    <Text style={styles.inlineAddText}>Add Option</Text>
                  </TouchableOpacity>
                </View>
                {(editor.options || []).map((option, index) => (
                  <View key={index} style={styles.optionEditRow}>
                    <TextInput
                      value={option}
                      onChangeText={(value) =>
                        updateEditor({
                          options: editor.options.map((entry, entryIndex) =>
                            entryIndex === index ? value : entry,
                          ),
                        })
                      }
                      style={styles.optionInput}
                      placeholderTextColor="rgba(61,73,69,0.7)"
                    />
                    <TouchableOpacity
                      onPress={() => setRemoveOptionIndex(index)}
                      style={styles.iconDanger}
                    >
                      <MaterialIcons name="delete" size={18} color={EDU.error} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.tabs}>
              {(
                [
                  ["fln", "RF"],
                  ["sel", "SEL"],
                  ["subjects", "Subjects"],
                ] as const
              ).map(([tab, label]) => {
                const active = activeTab === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeTab === "fln" ? (
              <View style={{ gap: 16 }}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>RF Categories</Text>
                  <TouchableOpacity
                    onPress={() =>
                      openEditor("fln-category", null, {
                        order: templates.flnCategories.length + 1,
                      })
                    }
                    style={styles.inlineAddButton}
                  >
                    <MaterialIcons name="add" size={14} color={EDU.primary} />
                    <Text style={styles.inlineAddText}>Add Category</Text>
                  </TouchableOpacity>
                </View>
                {templates.flnCategories.length === 0 ? (
                  <Text style={styles.emptyBox}>No RF categories configured.</Text>
                ) : (
                  <View style={{ gap: 12 }}>
                    {templates.flnCategories.map((category) => (
                      <View key={category.id} style={styles.listCard}>
                        <View style={styles.listCardHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.listCardTitle}>{category.name}</Text>
                            <Text style={styles.listCardMeta}>
                              ORDER {category.order}
                            </Text>
                          </View>
                          <View style={styles.iconRow}>
                            <TouchableOpacity
                              onPress={() => openEditor("fln-category", category)}
                              style={styles.iconButton}
                            >
                              <MaterialIcons
                                name="edit"
                                size={16}
                                color={EDU.onSurfaceVariant}
                              />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() =>
                                setDeleteTarget({
                                  type: "fln-category",
                                  id: category.id,
                                  label: category.name,
                                })
                              }
                              style={styles.iconButton}
                            >
                              <MaterialIcons name="delete" size={16} color={EDU.error} />
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={{ padding: 12, gap: 8 }}>
                          {(category.questions || []).map((question: any) => (
                            <View key={question.id} style={styles.smallRow}>
                              <Text style={styles.smallRowText}>
                                Q{question.order}. {question.questionText} ({question.marks}{" "}
                                mark{question.marks === 1 ? "" : "s"})
                              </Text>
                              <View style={styles.iconRow}>
                                <TouchableOpacity
                                  onPress={() =>
                                    openEditor("fln-question", question, {
                                      categoryId: category.id,
                                    })
                                  }
                                  style={styles.iconButtonSmall}
                                >
                                  <MaterialIcons
                                    name="edit"
                                    size={15}
                                    color={EDU.onSurfaceVariant}
                                  />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  onPress={() =>
                                    setDeleteTarget({
                                      type: "fln-question",
                                      id: question.id,
                                      label: question.questionText,
                                    })
                                  }
                                  style={styles.iconButtonSmall}
                                >
                                  <MaterialIcons
                                    name="delete"
                                    size={15}
                                    color={EDU.onSurfaceVariant}
                                  />
                                </TouchableOpacity>
                              </View>
                            </View>
                          ))}
                          <TouchableOpacity
                            onPress={() =>
                              openEditor("fln-question", null, {
                                categoryId: category.id,
                                order: (category.questions || []).length + 1,
                              })
                            }
                            style={styles.inlineAddButton}
                          >
                            <MaterialIcons name="add" size={13} color={EDU.primary} />
                            <Text style={styles.inlineAddText}>Add Question</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null}

            {activeTab === "sel" ? (
              <View style={{ gap: 16 }}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>SEL Questions</Text>
                  <TouchableOpacity
                    onPress={() =>
                      openEditor("sel-question", null, {
                        order: templates.selQuestions.length + 1,
                      })
                    }
                    style={styles.inlineAddButton}
                  >
                    <MaterialIcons name="add" size={14} color={EDU.primary} />
                    <Text style={styles.inlineAddText}>Add Question</Text>
                  </TouchableOpacity>
                </View>
                {templates.selQuestions.length === 0 ? (
                  <Text style={styles.emptyBox}>No SEL questions configured.</Text>
                ) : (
                  <ScrollView
                    style={[styles.listCard, { maxHeight: 420 }]}
                    nestedScrollEnabled
                  >
                    {templates.selQuestions.map((question) => (
                      <View key={question.id} style={styles.listRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.listRowTitle}>
                            Q{question.order}. {question.questionText}
                          </Text>
                          <Text style={styles.listRowMeta}>
                            {(question.options || []).join(", ")}
                          </Text>
                        </View>
                        <View style={styles.iconRow}>
                          <TouchableOpacity
                            onPress={() => openEditor("sel-question", question)}
                            style={styles.iconButton}
                          >
                            <MaterialIcons
                              name="edit"
                              size={15}
                              color={EDU.onSurfaceVariant}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              setDeleteTarget({
                                type: "sel-question",
                                id: question.id,
                                label: question.questionText,
                              })
                            }
                            style={styles.iconButton}
                          >
                            <MaterialIcons name="delete" size={15} color={EDU.error} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </View>
            ) : null}

            {activeTab === "subjects"
              ? (() => {
                  const activeSubjects = templates.subjectTemplates.filter(
                    (subject) => !subject.archived,
                  );
                  const archivedSubjects = templates.subjectTemplates.filter(
                    (subject) => subject.archived,
                  );
                  return (
                    <View style={{ gap: 16 }}>
                      <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Subject Templates</Text>
                        <TouchableOpacity
                          onPress={() =>
                            openEditor("subject", null, {
                              order: activeSubjects.length + 1,
                            })
                          }
                          style={styles.inlineAddButton}
                        >
                          <MaterialIcons name="add" size={14} color={EDU.primary} />
                          <Text style={styles.inlineAddText}>Add Subject</Text>
                        </TouchableOpacity>
                      </View>
                      {activeSubjects.length === 0 ? (
                        <Text style={styles.emptyBox}>
                          No subject templates configured.
                        </Text>
                      ) : (
                        <View style={styles.listCard}>
                          {activeSubjects.map((subject) => (
                            <View key={subject.id} style={styles.listRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.listRowTitle}>{subject.name}</Text>
                                <Text style={styles.listRowMeta}>
                                  {(subject.options || []).join(", ")}
                                </Text>
                              </View>
                              <View style={styles.iconRow}>
                                <TouchableOpacity
                                  onPress={() => openEditor("subject", subject)}
                                  style={styles.iconButton}
                                >
                                  <MaterialIcons
                                    name="edit"
                                    size={15}
                                    color={EDU.onSurfaceVariant}
                                  />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  onPress={() =>
                                    setDeleteTarget({
                                      type: "subject",
                                      id: subject.id,
                                      label: subject.name,
                                    })
                                  }
                                  style={styles.iconButton}
                                >
                                  <MaterialIcons
                                    name="archive"
                                    size={15}
                                    color={EDU.error}
                                  />
                                </TouchableOpacity>
                              </View>
                            </View>
                          ))}
                        </View>
                      )}

                      {archivedSubjects.length > 0 ? (
                        <View style={{ gap: 8 }}>
                          <View style={styles.sectionHeader}>
                            <Text style={[styles.sectionTitle, { color: EDU.onSurfaceVariant }]}>
                              Archived Subjects
                            </Text>
                            <Text style={styles.archivedCount}>
                              {archivedSubjects.length} archived
                            </Text>
                          </View>
                          <View style={[styles.listCard, { backgroundColor: "rgba(243,244,245,0.3)" }]}>
                            {archivedSubjects.map((subject) => (
                              <View key={subject.id} style={styles.listRow}>
                                <View style={{ flex: 1 }}>
                                  <Text
                                    style={[
                                      styles.listRowTitle,
                                      {
                                        color: EDU.onSurfaceVariant,
                                        textDecorationLine: "line-through",
                                      },
                                    ]}
                                  >
                                    {subject.name}
                                  </Text>
                                  <Text style={styles.listRowMeta}>
                                    Hidden from new assessment forms. Past data is kept.
                                  </Text>
                                </View>
                                <TouchableOpacity
                                  onPress={() => void handleRestore(subject)}
                                  style={styles.inlineAddButton}
                                >
                                  <MaterialIcons
                                    name="unarchive"
                                    size={15}
                                    color={EDU.primary}
                                  />
                                  <Text style={styles.inlineAddText}>Restore</Text>
                                </TouchableOpacity>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })()
              : null}
          </>
        )}
      </WebModal>

      <ConfirmDialog
        visible={removeOptionIndex !== null}
        title="Remove Option"
        message="Remove this dropdown option?"
        confirmText="Remove"
        onClose={() => setRemoveOptionIndex(null)}
        onConfirm={() => {
          if (removeOptionIndex !== null) {
            updateEditor({
              options: (editor?.options || []).filter(
                (_, entryIndex) => entryIndex !== removeOptionIndex,
              ),
            });
          }
          setRemoveOptionIndex(null);
        }}
      />

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title={deleteTarget?.type === "subject" ? "Archive Subject" : "Delete Template Item"}
        message={
          deleteTarget?.type === "subject"
            ? `Archive "${deleteTarget?.label || "this subject"}"? It will no longer appear in new assessment forms. Existing assessment data is kept and can be restored later.`
            : `Delete "${deleteTarget?.label || "this item"}"? This cannot be undone.`
        }
        confirmText={deleteTarget?.type === "subject" ? "Archive" : "Delete"}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    paddingBottom: 8,
    marginBottom: 20,
  },
  tab: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: EDU.surfaceContainerLow,
  },
  tabActive: { backgroundColor: EDU.primary },
  tabText: { fontSize: 12, fontWeight: "600", color: EDU.onSurfaceVariant },
  tabTextActive: { color: "#ffffff" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: EDU.onSurface },
  inlineAddButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  inlineAddText: { fontSize: 12, fontWeight: "600", color: EDU.primary },
  emptyBox: {
    fontSize: 12,
    color: EDU.onSurfaceVariant,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    borderRadius: 16,
  },
  listCard: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: EDU.surfaceContainerLowest,
  },
  listCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: EDU.surfaceContainerLow,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.1)",
  },
  listCardTitle: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  listCardMeta: {
    marginTop: 2,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconButton: {
    padding: 5,
    borderRadius: 999,
  },
  iconButtonSmall: { padding: 3 },
  iconDanger: { padding: 8, borderRadius: 999 },
  smallRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  smallRowText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.1)",
  },
  listRowTitle: { fontSize: 12, fontWeight: "500", color: EDU.onSurface },
  listRowMeta: {
    marginTop: 4,
    fontSize: 10,
    lineHeight: 14,
    color: EDU.onSurfaceVariant,
  },
  archivedCount: {
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: EDU.onSurfaceVariant,
  },
  optionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 2,
  },
  optionHeaderLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: EDU.onSurfaceVariant,
  },
  optionEditRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  optionInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    backgroundColor: EDU.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
    color: EDU.onSurface,
  },
  footerError: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.error,
    textAlign: "center",
    marginBottom: 2,
  },
  primaryButton: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  primaryButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  secondaryButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  secondaryButtonText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
});
