import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { ErrorNotice, LoadingState, StackScreen } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/format";
import {
  formatPtaDateOnly,
  formatPtaTime,
  normalizePtaTimeInput,
  ptaDateInput,
  ptaIsoDateTime,
  statusPillColors,
  timeInputFromDate,
  type PtaEventDetail,
} from "@/lib/education/pta";
import { EDU, EDU_SHADOW } from "../educationTheme";
import { PtaBackLink, PtaBadge, PtaCard, PtaEmpty, PtaSectionHeader } from "./PtaUI";

interface EditMeetingForm {
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  status: string;
}

type ToastTone = "success" | "error" | "info";

/**
 * Web-parity PTA Meeting / Event detail page
 * (aman_foundation/src/app/education/pta/event/[id]/page.js), with a compact
 * mobile layout.
 */
export default function PtaEventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const eventId = String(id || "");

  const [event, setEvent] = useState<PtaEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<EditMeetingForm>({
    title: "",
    description: "",
    date: "",
    time: "",
    location: "",
    status: "Scheduled",
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRequestRef = useRef(0);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const loadEvent = useCallback(
    async (silent = false) => {
      if (!eventId) return;
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await api.get<{ success: boolean; data?: PtaEventDetail }>(
          `/api/events/${eventId}`,
        );
        if (loadRequestRef.current !== requestId) return;
        const data = response.data || null;
        setEvent(data);
        if (data) {
          setForm({
            title: data.title || "",
            description: data.description || "",
            date: ptaDateInput(data.date),
            time: timeInputFromDate(data.date),
            location: data.location || "",
            status: data.status || "Scheduled",
          });
        }
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(errorMessage(err, "Could not load event."));
      } finally {
        if (loadRequestRef.current === requestId) setLoading(false);
      }
    },
    [eventId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadEvent();
    }, [loadEvent]),
  );

  const linkedSchools = useMemo(
    () => event?.program?.schools || [],
    [event?.program?.schools],
  );

  const openEdit = () => {
    if (!event) return;
    setForm({
      title: event.title || "",
      description: event.description || "",
      date: ptaDateInput(event.date),
      time: timeInputFromDate(event.date),
      location: event.location || "",
      status: event.status || "Scheduled",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const save = async () => {
    if (!eventId || saving) return;
    setEditError(null);
    if (!form.title.trim()) {
      setEditError("Meeting title is required.");
      return;
    }
    if (form.time.trim() && !normalizePtaTimeInput(form.time) && form.date) {
      setEditError("Enter a valid time in 24-hour format (e.g. 10:30).");
      return;
    }
    setSaving(true);
    try {
      const dateTime = form.date
        ? ptaIsoDateTime(form.date, form.time.trim() || null)
        : undefined;
      await api.patch(`/api/events/${eventId}`, {
        title: form.title.trim(),
        description: form.description,
        date: dateTime,
        location: form.location,
        status: form.status,
      });
      setEditOpen(false);
      await loadEvent(true);
      notify("Event saved", "success");
    } catch (err) {
      setEditError(errorMessage(err, "Failed to save"));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !event) {
    return (
      <StackScreen title="PTA Meeting" onBack={() => router.back()}>
        <LoadingState label="Loading meeting..." />
      </StackScreen>
    );
  }

  if (!event || (error && !event)) {
    return (
      <StackScreen title="PTA Meeting" onBack={() => router.back()}>
        <ErrorNotice
          message={error || "Meeting/Event not found."}
          onRetry={() => void loadEvent()}
        />
      </StackScreen>
    );
  }

  const status = event.status || "Scheduled";
  const statusColors = statusPillColors("detailEvent", status);
  const dateFormatted = formatPtaDateOnly(event.date);
  const timeFormatted = formatPtaTime(event.date);
  const program = event.program || null;
  const programId = event.programId || program?.id || "";

  return (
    <>
      <StackScreen
        title="PTA Meeting"
        subtitle={event.title}
        onBack={() => router.back()}
        onRefresh={() => void loadEvent(true)}
        overlay={
          toast ? (
            <View pointerEvents="none" style={styles.toastWrap}>
              <View style={styles.toast}>
                <MaterialIcons
                  name={toast.tone === "success" ? "check-circle" : "error-outline"}
                  size={18}
                  color={toast.tone === "success" ? "#7cf8da" : "#ffdad6"}
                />
                <Text style={styles.toastText}>{toast.message}</Text>
              </View>
            </View>
          ) : null
        }
      >
        <PtaBackLink
          label="Back to PTA Hub"
          onPress={() => router.push("/education_pta_programs" as never)}
        />

        {error ? <ErrorNotice message={error} /> : null}

        {/* Compact Hero */}
        <View style={styles.hero}>
          <View style={styles.heroBlob} pointerEvents="none" />
          <View style={styles.heroTopRow}>
            <View style={styles.heroIconCircle}>
              <MaterialIcons name="diversity-3" size={25} color={EDU.onSecondaryContainer} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroTitle}>{event.title}</Text>
                <PtaBadge label={status} colors={statusColors} />
              </View>
              <View style={styles.heroMetaRow}>
                <MaterialIcons name="calendar-today" size={14} color={EDU.primary} />
                <Text style={styles.heroMetaText}>
                  {dateFormatted}
                  {timeFormatted ? ` • ${timeFormatted}` : ""}
                  {event.location ? ` at ${event.location}` : ""}
                </Text>
              </View>
              {program ? (
                <View style={styles.heroProgramRow}>
                  <MaterialIcons name="campaign" size={14} color={EDU.secondary} />
                  <Text style={styles.heroProgramLabel}>Part of: </Text>
                  <TouchableOpacity
                    onPress={() =>
                      programId && router.push(`/pta-program/${programId}` as never)
                    }
                  >
                    <Text style={styles.heroProgramLink}>
                      {program.title || "Program"}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={openEdit}
            style={styles.editButton}
          >
            <MaterialIcons name="edit" size={16} color={EDU.onSurface} />
            <Text style={styles.editButtonText}>Edit Meeting</Text>
          </TouchableOpacity>
        </View>

        <PtaCard>
          <Text style={styles.agendaHeading}>Meeting Agenda &amp; Focus</Text>
          <Text style={styles.agendaBody}>
            {event.description || "No agenda recorded for this meeting."}
          </Text>
        </PtaCard>

        <PtaCard>
          <PtaSectionHeader icon="school" title="Schools Involved" />
          {linkedSchools.length === 0 ? (
            <PtaEmpty
              italic
              message="No schools linked to this event yet."
            />
          ) : (
            linkedSchools.map((entry) => {
              const school = entry.school || {};
              return (
                <TouchableOpacity
                  key={entry.schoolId}
                  activeOpacity={0.78}
                  onPress={() => router.push(`/school/${entry.schoolId}` as never)}
                  style={styles.schoolRow}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.schoolName}>{school.name || "—"}</Text>
                    <Text style={styles.schoolSub}>{school.location || "—"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={18} color={EDU.primary} />
                </TouchableOpacity>
              );
            })
          )}
        </PtaCard>

        <PtaCard>
          <Text style={styles.detailsHeading}>Event Details</Text>
          <View style={styles.metaGrid}>
            <MetaCell label="Date" value={dateFormatted} />
            {timeFormatted ? <MetaCell label="Time" value={timeFormatted} /> : null}
            <MetaCell label="Location" value={event.location || "TBD"} />
            <View style={styles.metaCell}>
              <Text style={styles.metaLabel}>Status</Text>
              <View style={{ marginTop: 3, alignSelf: "flex-start" }}>
                <PtaBadge label={status} colors={statusColors} />
              </View>
            </View>
            {program ? (
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.metaCell, styles.metaCellFull]}
                onPress={() =>
                  programId && router.push(`/pta-program/${programId}` as never)
                }
              >
                <Text style={styles.metaLabel}>Program</Text>
                <Text style={[styles.metaValue, { color: EDU.primary }]}>
                  {program.title || "—"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.createdRow}>
            <Text style={styles.createdLabel}>Created</Text>
            <Text style={styles.createdValue}>{formatDate(event.createdAt)}</Text>
          </View>
        </PtaCard>
      </StackScreen>

      <WebModal
        visible={editOpen}
        title="Edit Meeting"
        icon="edit"
        onClose={() => {
          if (!saving) setEditOpen(false);
        }}
        footer={
          <View style={{ gap: 8 }}>
            <TouchableOpacity
              disabled={saving}
              onPress={() => void save()}
              style={[styles.modalPrimary, saving && { opacity: 0.55 }]}
            >
              {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
              <Text style={styles.modalPrimaryText}>
                {saving ? "Saving..." : "Save Changes"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={saving}
              onPress={() => setEditOpen(false)}
              style={styles.modalSecondary}
            >
              <Text style={styles.modalSecondaryText}>Close</Text>
            </TouchableOpacity>
          </View>
        }
      >
        {editError ? (
          <View style={styles.formErrorBox}>
            <Text style={styles.formErrorText}>{editError}</Text>
          </View>
        ) : null}
        <WebTextField
          label="Meeting Title"
          required
          value={form.title}
          onChangeText={(title) => setForm((prev) => ({ ...prev, title }))}
          placeholder="Meeting title"
        />
        <WebTextField
          label="Description / Agenda"
          value={form.description}
          onChangeText={(description) =>
            setForm((prev) => ({ ...prev, description }))
          }
          placeholder="Meeting agenda and description"
          multiline
          numberOfLines={4}
        />
        <WebDateField
          label="Date"
          value={form.date}
          onChange={(date) => setForm((prev) => ({ ...prev, date }))}
        />
        <WebTextField
          label="Time"
          value={form.time}
          onChangeText={(time) => setForm((prev) => ({ ...prev, time }))}
          placeholder="e.g. 10:30"
          hint="24-hour format (HH:MM)"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
        />
        <WebTextField
          label="Location"
          value={form.location}
          onChangeText={(location) => setForm((prev) => ({ ...prev, location }))}
          placeholder="Location, e.g. Classroom 4A"
        />
        <WebSelectField
          label="Status"
          value={form.status}
          options={["Scheduled", "Completed", "Cancelled", "Postponed"].map(
            (value) => ({ value, label: value }),
          )}
          onChange={(value) => setForm((prev) => ({ ...prev, status: value }))}
          searchable={false}
          presentation="inline"
        />
      </WebModal>
    </>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerLow,
    padding: 16,
    marginBottom: 16,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  heroBlob: {
    position: "absolute",
    top: -50,
    right: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  heroTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  heroIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffdcc6",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 7,
    marginBottom: 5,
  },
  heroTitle: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "700",
    letterSpacing: -0.2,
    textTransform: "capitalize",
    color: EDU.onSurface,
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 5,
    marginTop: 2,
  },
  heroMetaText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "500",
    color: EDU.onSurfaceVariant,
  },
  heroProgramRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 6,
    gap: 4,
  },
  heroProgramLabel: { fontSize: 12.5, color: EDU.onSurfaceVariant },
  heroProgramLink: { fontSize: 12.5, fontWeight: "600", color: EDU.primary },
  editButton: {
    alignSelf: "flex-end",
    marginTop: 12,
    minHeight: 34,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  editButtonText: { fontSize: 12.5, fontWeight: "500", color: EDU.onSurface },
  agendaHeading: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: "700",
    color: EDU.onSurface,
    marginBottom: 8,
  },
  agendaBody: { fontSize: 13, lineHeight: 19.5, color: EDU.onSurfaceVariant },
  schoolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 8,
  },
  schoolName: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  schoolSub: { marginTop: 1, fontSize: 11.5, color: EDU.onSurfaceVariant },
  detailsHeading: {
    fontSize: 15.5,
    fontWeight: "700",
    color: EDU.onSurface,
    marginBottom: 10,
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 10,
    rowGap: 10,
  },
  metaCell: {
    width: "47.5%",
    flexGrow: 1,
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 0,
  },
  metaCellFull: { flexBasis: "100%", flexGrow: 0 },
  metaLabel: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "600",
    letterSpacing: 0.35,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  metaValue: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  createdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainer,
  },
  createdLabel: { fontSize: 12, color: EDU.onSurfaceVariant },
  createdValue: { fontSize: 12.5, fontWeight: "600", color: EDU.onSurface },
  modalPrimary: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 16,
  },
  modalPrimaryText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  modalSecondary: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  modalSecondaryText: { fontSize: 14, fontWeight: "500", color: EDU.onSurface },
  formErrorBox: {
    backgroundColor: EDU.errorContainer,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  formErrorText: { fontSize: 12, lineHeight: 17, color: EDU.onErrorContainer },
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 30,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#2e3132",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: { flexShrink: 1, color: "#ffffff", fontSize: 12.5, fontWeight: "600" },
});
