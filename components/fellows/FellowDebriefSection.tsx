import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { Pagination } from "@/components/ui/Pagination";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { errorMessage, formatDate, todayInput } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
}

function FieldLabel({ label }: { label: string }) {
  return <Text style={styles.fieldLabel}>{label.toUpperCase()}</Text>;
}

/**
 * Observational Debrief Conversation tab: records list, add-record modal with
 * optional file upload, delete confirmation and attachment previews, ported
 * from the web fellow detail page.
 */
export function FellowDebriefSection({
  fellowId,
  canAdd,
  canDelete,
  variant = "detail",
  paginate = true,
}: {
  fellowId: string;
  canAdd: boolean;
  canDelete: boolean;
  variant?: "detail" | "profile";
  paginate?: boolean;
}) {
  const isProfile = variant === "profile";
  const toast = useToast();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pager = usePagination(records, 10);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    heading: "",
    date: todayInput(),
    feedback: "",
    observationNotes: "",
  });
  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!fellowId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data: any[] }>(
        `/api/fellows/${fellowId}/observational-debrief`,
      );
      setRecords(response.data || []);
    } catch (err) {
      console.error("Failed to load observational debrief records:", err);
      setError(errorMessage(err, "Could not load observational debrief records."));
    } finally {
      setLoading(false);
    }
  }, [fellowId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdd = () => {
    setForm({
      heading: "",
      date: todayInput(),
      feedback: "",
      observationNotes: "",
    });
    setPickedFile(null);
    setFormError(null);
    setAddOpen(true);
  };

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setPickedFile({
      uri: asset.uri,
      name: asset.name || `document-${Date.now()}`,
      mimeType: asset.mimeType || "application/octet-stream",
    });
  };

  const submitRecord = async () => {
    if (!form.heading.trim() || !form.date) {
      setFormError("Heading and date are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const formData = new FormData();
      formData.append("heading", form.heading);
      formData.append("date", form.date);
      formData.append("feedback", form.feedback);
      formData.append("observationNotes", form.observationNotes);
      if (pickedFile) {
        formData.append("file", {
          uri: pickedFile.uri,
          name: pickedFile.name,
          type: pickedFile.mimeType,
        } as unknown as Blob);
      }
      const response = await api.upload<{
        success: boolean;
        data?: any;
        error?: string;
      }>(`/api/fellows/${fellowId}/observational-debrief`, formData);
      if (!response.success || !response.data) {
        throw new Error(response.error || "Failed to add record");
      }
      setRecords((prev) => [response.data, ...prev]);
      setAddOpen(false);
      toast.success("Observational debrief conversation record added!");
    } catch (err) {
      console.error("Failed to add observational debrief record:", err);
      setFormError(errorMessage(err, "An error occurred"));
    } finally {
      setSaving(false);
    }
  };

  const deleteRecord = async (target: any) => {
    try {
      const response = await api.del<{ success: boolean }>(
        `/api/fellows/${fellowId}/observational-debrief?recordId=${target.id}`,
      );
      if (response.success === false) throw new Error("Failed to delete record");
      setRecords((prev) => prev.filter((record) => record.id !== target.id));
      toast.success("Record deleted");
    } catch (err) {
      console.error("Failed to delete observational debrief record:", err);
      toast.error(errorMessage(err, "Failed to delete record"));
    }
  };

  return (
    <View style={styles.outerCard}>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, isProfile && styles.profileSectionTitle]}>
          Observational Debrief Conversation Records
        </Text>
        {canAdd ? (
          <TouchableOpacity activeOpacity={0.8} style={styles.addButton} onPress={openAdd}>
            <MaterialIcons name="add" size={16} color="#ffffff" />
            <Text style={styles.addButtonText}>Add Record</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={{ gap: 24 }}>
        {loading ? <LoadingState label="Loading records..." /> : null}
        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        {!loading && !error ? (
          records.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyBoxText}>
                No observational debrief conversation records available yet.
              </Text>
            </View>
          ) : (
            (paginate ? pager.pageItems : records).map((record) => {
              const fileUrl = record.fileUrl as string | undefined;
              const resolvedFileUrl = fileUrl ? resolveMediaUrl(fileUrl) : null;
              const isImage = fileUrl
                ? /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(fileUrl)
                : false;

              return (
                <View key={record.id} style={styles.recordCard}>
                  <View style={styles.recordTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.recordHeading}>{record.heading}</Text>
                      <Text style={styles.recordDate}>{formatDate(record.date)}</Text>
                    </View>
                    {canDelete ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.deleteButton}
                        onPress={() => setDeleteTarget(record)}
                        accessibilityLabel="Delete record"
                      >
                        <MaterialIcons name="delete" size={18} color="#3d4945" />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {record.feedback ? (
                    <View style={styles.feedbackBox}>
                      <Text style={styles.feedbackLabel}>What went well?</Text>
                      <Text style={styles.feedbackText}>{record.feedback}</Text>
                    </View>
                  ) : null}

                  {record.observationNotes ? (
                    <View style={styles.observationBox}>
                      <Text style={styles.observationLabel}>Area of Development</Text>
                      <Text style={styles.feedbackText}>{record.observationNotes}</Text>
                    </View>
                  ) : null}

                  {fileUrl && resolvedFileUrl ? (
                    <View style={{ marginBottom: 16 }}>
                      {isImage ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setLightboxUrl(resolvedFileUrl)}
                        >
                          <Image
                            source={{ uri: resolvedFileUrl }}
                            accessibilityLabel={record.heading || "Attachment"}
                            resizeMode="contain"
                            style={styles.attachmentImage}
                          />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          activeOpacity={0.75}
                          style={styles.fileLink}
                          onPress={() => void WebBrowser.openBrowserAsync(resolvedFileUrl)}
                        >
                          <MaterialIcons name="attach-file" size={16} color="#2563eb" />
                          <Text style={styles.fileLinkText} numberOfLines={1}>
                            {fileUrl.split("/").pop()}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : null}

                  <View style={styles.authorRow}>
                    <MaterialIcons name="person" size={14} color="#94a3b8" />
                    <Text style={styles.authorText}>
                      Added by:{" "}
                      <Text style={styles.authorName}>
                        {record.author?.name || "Unknown"}
                      </Text>
                    </Text>
                  </View>
                </View>
              );
            })
          )
        ) : null}

        {paginate && !loading && !error ? (
          <Pagination
            currentPage={pager.currentPage}
            totalPages={pager.totalPages}
            totalItems={records.length}
            perPage={10}
            onPageChange={pager.setCurrentPage}
          />
        ) : null}
      </View>

      {addOpen ? (
        <WebModal
          visible
          title="Add Observational Debrief Conversation Record"
          onClose={() => {
            if (!saving) setAddOpen(false);
          }}
          footer={
            <View style={{ gap: 8 }}>
              {formError ? <ErrorNotice message={formError} /> : null}
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={saving}
                onPress={() => void submitRecord()}
                style={[styles.primaryButton, saving && { opacity: 0.6 }]}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? "Saving..." : "Save Record"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={saving}
                onPress={() => setAddOpen(false)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          }
        >
          <View style={{ gap: 16 }}>
            <View>
              <FieldLabel label="Heading / Title" />
              <TextInput
                value={form.heading}
                onChangeText={(heading) => setForm((prev) => ({ ...prev, heading }))}
                placeholder="e.g. Observational Debrief Conversation Q2"
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.formInput}
              />
            </View>

            <View>
              <FieldLabel label="Date" />
              <WebDateField
                compact
                value={form.date}
                onChange={(date) => setForm((prev) => ({ ...prev, date }))}
                containerStyle={{ marginBottom: 0 }}
              />
            </View>

            <View>
              <FieldLabel label="What went well?" />
              <TextInput
                value={form.feedback}
                onChangeText={(feedback) => setForm((prev) => ({ ...prev, feedback }))}
                placeholder="Highlight what went well..."
                placeholderTextColor="rgba(61,73,69,0.7)"
                multiline
                style={[styles.formInput, styles.formTextarea]}
              />
            </View>

            <View>
              <FieldLabel label="Area of Development" />
              <TextInput
                value={form.observationNotes}
                onChangeText={(observationNotes) =>
                  setForm((prev) => ({ ...prev, observationNotes }))
                }
                placeholder="Describe areas of development..."
                placeholderTextColor="rgba(61,73,69,0.7)"
                multiline
                style={[styles.formInput, styles.formTextarea]}
              />
            </View>

            <View>
              <FieldLabel label="Upload Document (optional)" />
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.filePickerBox}
                onPress={() => void pickFile()}
              >
                <MaterialIcons name="attach-file" size={16} color="#64748b" />
                <Text
                  style={[
                    styles.filePickerText,
                    pickedFile && { color: "#191c1d", fontWeight: "600" },
                  ]}
                  numberOfLines={1}
                >
                  {pickedFile ? pickedFile.name : "Choose File"}
                </Text>
                {pickedFile ? (
                  <TouchableOpacity
                    onPress={() => setPickedFile(null)}
                    hitSlop={8}
                    accessibilityLabel="Remove selected file"
                  >
                    <MaterialIcons name="close" size={16} color="#64748b" />
                  </TouchableOpacity>
                ) : null}
              </TouchableOpacity>
            </View>
          </View>
        </WebModal>
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Debrief Record"
        message="Delete this observational debrief record? This cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          if (target) void deleteRecord(target);
        }}
      />

      <PhotoLightbox
        visible={Boolean(lightboxUrl)}
        src={lightboxUrl}
        alt="Observational debrief attachment"
        onClose={() => setLightboxUrl(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outerCard: {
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
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#191c1d",
    flex: 1,
  },
  profileSectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
  },
  addButton: {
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
  addButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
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
  recordCard: {
    padding: 20,
    borderWidth: 1,
    borderColor: "#edeeef",
    borderRadius: 16,
    backgroundColor: "#ffffff",
  },
  recordTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  recordHeading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    color: "#191c1d",
  },
  recordDate: {
    fontSize: 12,
    lineHeight: 16,
    color: "#3d4945",
    marginTop: 4,
  },
  deleteButton: { padding: 4 },
  feedbackBox: {
    marginBottom: 16,
    padding: 16,
    backgroundColor: "rgba(239,246,255,0.5)",
    borderWidth: 1,
    borderColor: "#dbeafe",
    borderRadius: 16,
  },
  observationBox: {
    marginBottom: 16,
    padding: 16,
    backgroundColor: "rgba(255,251,235,0.5)",
    borderWidth: 1,
    borderColor: "#fef3c7",
    borderRadius: 16,
  },
  feedbackLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: "#1d4ed8",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
  },
  observationLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: "#b45309",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 22,
    color: "#334155",
  },
  attachmentImage: {
    width: "100%",
    height: 220,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#ffffff",
  },
  fileLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#f1f5f9",
  },
  fileLinkText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#2563eb",
    flexShrink: 1,
  },
  authorRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  authorText: { fontSize: 12, lineHeight: 16, color: "#94a3b8" },
  authorName: { fontWeight: "600", color: "#191c1d" },
  fieldLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  formInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  formTextarea: {
    minHeight: 78,
    textAlignVertical: "top",
    paddingTop: 8,
  },
  filePickerBox: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ffffff",
  },
  filePickerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: "#3d4945",
  },
  primaryButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  secondaryButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: "#191c1d", fontSize: 14, fontWeight: "600" },
});
