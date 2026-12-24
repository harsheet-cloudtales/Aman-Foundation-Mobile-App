import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  InfoRow,
  LoadingState,
  SelectField,
  Sheet,
  StackScreen,
  TextField,
  UI,
  statusTone,
} from "@/components/ui/kit";
import { getApiBaseUrl } from "@/lib/api";
import { useAuth } from "@/lib/useAuth";
import { dateInput, errorMessage, formatDate, formatDateTime } from "@/lib/format";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  tasksApi,
  type Task,
  type TaskUser,
} from "@/lib/services/tasks";
import { MaterialIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, can } = useAuth();
  const canWrite = can("tasks", "WRITE");
  const isAdmin = String(user?.roleName || "").toUpperCase() === "ADMIN";

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "", description: "", assigneeId: "", plannedDate: "", deadline: "",
    priority: "Medium", status: "Pending", timeSlot: "",
  });
  const [assignees, setAssignees] = useState<TaskUser[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const [comment, setComment] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await tasksApi.get(id);
      setTask(response.data);
    } catch (err) {
      setError(errorMessage(err, "Could not load this task."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const openEdit = async () => {
    if (!task) return;
    setEditForm({
      title: task.title || "",
      description: task.description || "",
      assigneeId: task.assigneeId || "",
      plannedDate: dateInput(task.plannedDate),
      deadline: dateInput(task.deadline),
      priority: task.priority || "Medium",
      status: task.status || "Pending",
      timeSlot: task.timeSlot || "",
    });
    setEditError(null);
    setEditOpen(true);
    try {
      const response = await tasksApi.assignable();
      setAssignees(response.data || []);
    } catch {
      setAssignees([]);
    }
  };

  const saveEdit = async () => {
    if (!task) return;
    if (!editForm.title.trim()) return setEditError("Title is required.");
    if (!editForm.deadline.trim()) return setEditError("Deadline is required (YYYY-MM-DD).");
    setBusy(true);
    setEditError(null);
    try {
      await tasksApi.update(task.id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        assigneeId: editForm.assigneeId || undefined,
        plannedDate: editForm.plannedDate,
        deadline: editForm.deadline,
        priority: editForm.priority,
        status: editForm.status,
        timeSlot: editForm.timeSlot || undefined,
      });
      setEditOpen(false);
      await load(true);
    } catch (err) {
      setEditError(errorMessage(err, "Could not update the task."));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (status: string) => {
    if (!task || busy) return;
    setBusy(true);
    try {
      await tasksApi.update(task.id, { status });
      await load(true);
    } catch (err) {
      Alert.alert("Could not update status", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeTask = () => {
    if (!task) return;
    Alert.alert("Delete task?", "This permanently deletes the task, its comments and documents.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try {
            await tasksApi.remove(task.id);
            router.back();
          } catch (err) {
            Alert.alert("Could not delete task", errorMessage(err));
          }
        },
      },
    ]);
  };

  const addComment = async () => {
    if (!task || !comment.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      await tasksApi.addComment(task.id, comment.trim());
      setComment("");
      await load(true);
    } catch (err) {
      Alert.alert("Could not add comment", errorMessage(err));
    } finally {
      setCommentBusy(false);
    }
  };

  const removeComment = (commentId: string) => {
    if (!task) return;
    Alert.alert("Delete comment?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try {
            await tasksApi.removeComment(task.id, commentId);
            await load(true);
          } catch (err) {
            Alert.alert("Could not delete comment", errorMessage(err));
          }
        },
      },
    ]);
  };

  const uploadDocument = async () => {
    if (!task) return;
    const picked = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.length) return;
    const form = new FormData();
    picked.assets.forEach((asset) => {
      form.append("files", {
        uri: asset.uri,
        name: asset.name || "document",
        type: asset.mimeType || "application/octet-stream",
      } as never);
    });
    setBusy(true);
    try {
      await tasksApi.uploadDocuments(task.id, form);
      await load(true);
    } catch (err) {
      Alert.alert("Upload failed", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeDocument = (documentId: string) => {
    if (!task) return;
    Alert.alert("Delete document?", "The uploaded file will be removed from this task.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try {
            await tasksApi.removeDocument(task.id, documentId);
            await load(true);
          } catch (err) {
            Alert.alert("Could not delete document", errorMessage(err));
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <StackScreen title="Task" onBack={() => router.back()}>
        <LoadingState label="Loading task..." />
      </StackScreen>
    );
  }
  if (!task || error) {
    return (
      <StackScreen title="Task" onBack={() => router.back()}>
        <ErrorNotice message={error || "Task not found."} onRetry={() => void load()} />
      </StackScreen>
    );
  }

  const canDelete = isAdmin || task.assignedById === user?.id || (!task.assignedById && task.assigneeId === user?.id);
  const assigneeOptions = assignees.length
    ? assignees.map((person) => ({ label: person.name || person.email || "User", value: person.id, description: person.role?.displayName || person.role?.name || undefined }))
    : [{ label: task.assignee?.name || "Current assignee", value: task.assigneeId }];

  return (
    <StackScreen
      title="Task Details"
      subtitle={task.title}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(true); }}
      right={canWrite ? <Button title="Edit" icon="edit" compact variant="secondary" onPress={openEdit} /> : undefined}
    >
      <Card>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{task.title}</Text>
          <Badge label={task.status} tone={statusTone(task.status)} />
        </View>
        {task.description ? <Text style={styles.body}>{task.description}</Text> : <Text style={styles.muted}>No description provided.</Text>}
        <View style={{ marginTop: 8 }}>
          <InfoRow label="Assignee" value={task.assignee?.name || "—"} />
          <InfoRow label="Assigned by" value={task.assignedBy?.name || "Self"} />
          <InfoRow label="Priority" value={task.priority} />
          <InfoRow label="Planned date" value={formatDate(task.plannedDate)} />
          <InfoRow label="Deadline" value={formatDate(task.deadline)} />
          <InfoRow label="Time slot" value={task.timeSlot ? task.timeSlot.replace("_", " ").toLowerCase() : "Any time"} />
          {task.completionDate ? <InfoRow label="Completed" value={formatDateTime(task.completionDate)} /> : null}
        </View>
      </Card>

      {canWrite ? (
        <Card>
          <Text style={styles.sectionTitle}>Update status</Text>
          <View style={styles.chips}>
            {TASK_STATUSES.map((status) => (
              <Button
                key={status}
                title={status}
                compact
                variant={task.status === status ? "primary" : "secondary"}
                disabled={busy || task.status === status}
                onPress={() => void changeStatus(status)}
              />
            ))}
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Comments ({task.comments?.length || 0})</Text>
        {!task.comments?.length ? <Text style={styles.muted}>No comments yet.</Text> : null}
        {(task.comments || []).map((entry) => {
          const canRemove = isAdmin || entry.authorId === user?.id || task.assignedById === user?.id;
          return (
            <View key={entry.id} style={styles.comment}>
              <View style={{ flex: 1 }}>
                <Text style={styles.commentAuthor}>{entry.author?.name || "User"} <Text style={styles.commentDate}>· {formatDateTime(entry.createdAt)}</Text></Text>
                <Text style={styles.commentText}>{entry.text}</Text>
              </View>
              {canRemove && canWrite ? (
                <TouchableOpacity onPress={() => removeComment(entry.id)} hitSlop={8}>
                  <MaterialIcons name="delete-outline" size={19} color={UI.muted} />
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })}
        {canWrite ? (
          <View style={styles.commentBox}>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Write a comment..."
              placeholderTextColor="#94a3b8"
              style={styles.commentInput}
              multiline
            />
            <Button title="Post" compact onPress={addComment} loading={commentBusy} disabled={!comment.trim()} />
          </View>
        ) : null}
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Documents ({task.documents?.length || 0})</Text>
          {canWrite ? <Button title="Upload" icon="upload-file" compact variant="secondary" onPress={uploadDocument} loading={busy} /> : null}
        </View>
        {!task.documents?.length ? <Text style={styles.muted}>No documents attached.</Text> : null}
        {(task.documents || []).map((document) => (
          <View key={document.id} style={styles.documentRow}>
            <MaterialIcons name="insert-drive-file" size={20} color={UI.primary} />
            <TouchableOpacity style={{ flex: 1 }} onPress={() => void Linking.openURL(document.url.startsWith("http") ? document.url : `${getApiBaseUrl()}${document.url}`)}>
              <Text style={styles.documentName} numberOfLines={1}>{document.name}</Text>
              <Text style={styles.muted}>{formatDateTime(document.createdAt)}</Text>
            </TouchableOpacity>
            {canWrite ? (
              <TouchableOpacity onPress={() => removeDocument(document.id)} hitSlop={8}>
                <MaterialIcons name="delete-outline" size={19} color={UI.muted} />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
      </Card>

      {canDelete && canWrite ? (
        <Button title="Delete Task" icon="delete-outline" variant="danger" onPress={removeTask} />
      ) : null}

      <Sheet
        visible={editOpen}
        title="Edit Task"
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <Button title="Cancel" variant="secondary" onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
            <Button title="Save Changes" onPress={saveEdit} loading={busy} style={{ flex: 1 }} />
          </>
        }
      >
        {editError ? <ErrorNotice message={editError} /> : null}
        <TextField label="Title *" value={editForm.title} onChangeText={(title) => setEditForm({ ...editForm, title })} />
        <TextField label="Description" value={editForm.description} onChangeText={(description) => setEditForm({ ...editForm, description })} multiline />
        <SelectField label="Assignee" value={editForm.assigneeId} options={assigneeOptions} onChange={(assigneeId) => setEditForm({ ...editForm, assigneeId })} />
        <TextField label="Planned date *" value={editForm.plannedDate} onChangeText={(plannedDate) => setEditForm({ ...editForm, plannedDate })} placeholder="YYYY-MM-DD" />
        <TextField label="Deadline *" value={editForm.deadline} onChangeText={(deadline) => setEditForm({ ...editForm, deadline })} placeholder="YYYY-MM-DD" />
        <SelectField label="Priority" value={editForm.priority} options={TASK_PRIORITIES.map((value) => ({ label: value, value }))} onChange={(priority) => setEditForm({ ...editForm, priority })} />
        <SelectField label="Status" value={editForm.status} options={TASK_STATUSES.map((value) => ({ label: value, value }))} onChange={(status) => setEditForm({ ...editForm, status })} />
        <SelectField label="Time slot" value={editForm.timeSlot} options={[{ label: "Any time", value: "" }, { label: "First half", value: "FIRST_HALF" }, { label: "Second half", value: "SECOND_HALF" }]} onChange={(timeSlot) => setEditForm({ ...editForm, timeSlot })} />
      </Sheet>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", justifyContent: "space-between" },
  title: { flex: 1, fontSize: 19, fontWeight: "800", color: UI.text, lineHeight: 26 },
  body: { fontSize: 14, color: "#475569", lineHeight: 21, marginTop: 10 },
  muted: { fontSize: 13, color: UI.muted, lineHeight: 19 },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: UI.text, marginBottom: 10 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  comment: { flexDirection: "row", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  commentAuthor: { fontSize: 13, fontWeight: "700", color: UI.text },
  commentDate: { fontSize: 11, fontWeight: "400", color: UI.muted },
  commentText: { fontSize: 14, color: "#334155", marginTop: 3, lineHeight: 20 },
  commentBox: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 10 },
  commentInput: { flex: 1, borderWidth: 1, borderColor: "#dbe3ea", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, maxHeight: 110, fontSize: 14, color: UI.text },
  documentRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  documentName: { fontSize: 14, fontWeight: "600", color: UI.primary },
});
