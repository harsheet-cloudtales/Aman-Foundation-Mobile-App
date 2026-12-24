import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useState } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { getISTDateKey } from "@/lib/time";
import {
  livelihoodApi,
  type ActivityEvent,
  type Assignment,
  type EventPhotoFile,
  type LivelihoodType,
} from "@/lib/services/livelihood";
import { FormError, ModalFooter, PillButton, type ToastTone } from "./ui";

export function LogEventModal({
  visible,
  programId,
  assignment,
  config,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  programId: string;
  assignment: Assignment | null;
  config: LivelihoodType | null;
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const [eventType, setEventType] = useState("");
  const [eventDate, setEventDate] = useState(getISTDateKey());
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [photo, setPhoto] = useState<EventPhotoFile | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const typeOptions = useMemo(() => {
    const base = (config?.eventTypes || []).map((item) => ({ label: item, value: item }));
    if (!base.some((option) => option.value === "Other")) base.push({ label: "Other", value: "Other" });
    return base;
  }, [config]);

  useEffect(() => {
    if (!visible || !assignment) return;
    setEventType(config?.eventTypes?.[0] || "Other");
    setEventDate(getISTDateKey());
    setQuantity("");
    setNotes("");
    setRecordedBy("");
    setPhoto(null);
    setError(null);
  }, [visible, assignment, config]);

  const pickPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Photo library access is needed to attach an event photo.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      setPhoto({ uri: asset.uri, fileName: asset.fileName, mimeType: asset.mimeType });
    } catch (err) {
      setError(errorMessage(err, "Could not open the photo library"));
    }
  };

  const submit = async () => {
    if (!assignment || saving) return;
    setError(null);
    if (!eventType) {
      setError("Event type is required");
      return;
    }
    if (!eventDate) {
      setError("Event date is required");
      return;
    }
    setSaving(true);
    try {
      await livelihoodApi.logEvent(programId, {
        livelihoodId: assignment.id,
        eventType,
        eventDate,
        quantity: quantity.trim() || undefined,
        notes: notes.trim() || undefined,
        recordedBy: recordedBy.trim() || undefined,
        photo,
      });
      notify("Event logged", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to log event"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title="Log Event"
      subtitle={config?.label || ""}
      icon="event"
      onClose={onClose}
      footer={
        <ModalFooter>
          <PillButton label="Cancel" variant="secondary" onPress={onClose} />
          <PillButton label="Log Event" onPress={() => void submit()} loading={saving} disabled={saving} />
        </ModalFooter>
      }
    >
      <FormError message={error} />
      <WebSelectField
        label="Event Type"
        required
        value={eventType}
        options={typeOptions}
        onChange={setEventType}
        searchable={false}
        compact
      />
      <WebDateField label="Event Date" required value={eventDate} onChange={setEventDate} compact />
      <WebTextField
        label="Quantity"
        value={quantity}
        onChangeText={setQuantity}
        placeholder="Optional"
        keyboardType="decimal-pad"
        compact
      />
      <WebTextField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Optional notes..."
        multiline
        compact
      />
      <WebTextField
        label="Recorded By"
        value={recordedBy}
        onChangeText={setRecordedBy}
        placeholder="Name of recorder"
        compact
      />
      <Text style={styles.fieldLabel}>Photo</Text>
      {photo ? (
        <View style={styles.photoRow}>
          <Image source={{ uri: photo.uri }} style={styles.photoPreview} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: UI.text }} numberOfLines={1}>
              {photo.fileName || "Selected photo"}
            </Text>
            <TouchableOpacity onPress={() => setPhoto(null)} style={{ marginTop: 6 }}>
              <Text style={{ fontSize: 12, color: "#b91c1c", fontWeight: "700" }}>Remove photo</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.attachButton} onPress={() => void pickPhoto()}>
          <MaterialIcons name="add-photo-alternate" size={19} color={UI.primary} />
          <Text style={{ fontSize: 13, fontWeight: "700", color: UI.primary }}>Choose photo</Text>
        </TouchableOpacity>
      )}
    </WebModal>
  );
}

export function EditEventModal({
  visible,
  event,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  event: ActivityEvent | null;
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const [eventType, setEventType] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !event) return;
    setEventType(event.eventType || "");
    setEventDate(event.eventDate ? String(event.eventDate).slice(0, 10) : "");
    setQuantity(event.quantity != null ? String(event.quantity) : "");
    setNotes(event.notes || "");
    setRecordedBy(event.recordedBy || "");
    setError(null);
  }, [visible, event]);

  const submit = async () => {
    if (!event || saving) return;
    setSaving(true);
    setError(null);
    try {
      await livelihoodApi.updateEvent(event.id, {
        eventType: eventType.trim(),
        eventDate,
        quantity: quantity.trim() || null,
        notes: notes.trim() || null,
        recordedBy: recordedBy.trim() || null,
      });
      notify("Event updated", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update event"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title="Edit Event"
      icon="edit"
      onClose={onClose}
      footer={
        <ModalFooter>
          <PillButton label="Cancel" variant="secondary" onPress={onClose} />
          <PillButton
            label="Save Changes"
            onPress={() => void submit()}
            loading={saving}
            disabled={saving}
          />
        </ModalFooter>
      }
    >
      <FormError message={error} />
      <WebTextField
        label="Event Type"
        value={eventType}
        onChangeText={setEventType}
        placeholder="Event type"
        compact
      />
      <WebDateField label="Event Date" value={eventDate} onChange={setEventDate} compact />
      <WebTextField
        label="Quantity"
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="decimal-pad"
        compact
      />
      <WebTextField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        multiline
        compact
      />
      <WebTextField
        label="Recorded By"
        value={recordedBy}
        onChangeText={setRecordedBy}
        compact
      />
    </WebModal>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#475569",
    marginBottom: 6,
    textTransform: "uppercase",
  },
  attachButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#94a3b8",
    borderRadius: 10,
    paddingVertical: 14,
    marginBottom: 8,
  },
  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    padding: 9,
  },
  photoPreview: { width: 60, height: 60, borderRadius: 8, backgroundColor: "#f1f5f9" },
});
