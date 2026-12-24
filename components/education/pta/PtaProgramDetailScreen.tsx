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
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { Pagination } from "@/components/ui/Pagination";
import { ErrorNotice, LoadingState, StackScreen } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage, formatDate, todayInput } from "@/lib/format";
import { usePagination } from "@/lib/usePagination";
import {
  normalizePtaTimeInput,
  ptaIsoDateTime,
  statusPillColors,
  type PtaProgramDetail,
} from "@/lib/education/pta";
import { EDU, EDU_SHADOW } from "../educationTheme";
import { PtaAssignInstitutionModal } from "./PtaAssignInstitutionModal";
import {
  PtaActionPill,
  PtaBackLink,
  PtaBadge,
  PtaCard,
  PtaEmpty,
  PtaSectionHeader,
} from "./PtaUI";

const PAGE_SIZE = 6;

interface EditProgramForm {
  title: string;
  description: string;
  duration: string;
  participantsText: string;
  status: string;
}

interface ProgramEventForm {
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  status: string;
}

const EMPTY_EVENT_FORM: ProgramEventForm = {
  title: "",
  description: "",
  date: todayInput(),
  time: "",
  location: "",
  status: "Scheduled",
};

type ToastTone = "success" | "error" | "info";

/**
 * Web-parity PTA Program detail page
 * (aman_foundation/src/app/education/pta/program/[id]/page.js), arranged in a
 * more compact single-column mobile layout.
 */
export default function PtaProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const programId = String(id || "");

  const [program, setProgram] = useState<PtaProgramDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assignTarget, setAssignTarget] = useState<"school" | "centre" | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<EditProgramForm>({
    title: "",
    description: "",
    duration: "",
    participantsText: "",
    status: "Planning",
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const [eventOpen, setEventOpen] = useState(false);
  const [eventForm, setEventForm] = useState<ProgramEventForm>(EMPTY_EVENT_FORM);
  const [eventError, setEventError] = useState<string | null>(null);
  const [eventSaving, setEventSaving] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    target: "school" | "centre";
    id: string;
  } | null>(null);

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

  const loadProgram = useCallback(
    async (silent = false) => {
      if (!programId) return;
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await api.get<{ success: boolean; data?: PtaProgramDetail }>(
          `/api/programs/${programId}`,
        );
        if (loadRequestRef.current !== requestId) return;
        const data = response.data || null;
        setProgram(data);
        if (data) {
          setEditForm({
            title: data.title || "",
            description: data.description || "",
            duration: data.duration || "",
            participantsText: data.participantsText || "",
            status: data.status || "Planning",
          });
        }
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(errorMessage(err, "Could not load program."));
      } finally {
        if (loadRequestRef.current === requestId) setLoading(false);
      }
    },
    [programId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadProgram();
    }, [loadProgram]),
  );

  const events = useMemo(() => program?.events || [], [program?.events]);
  const schools = useMemo(() => program?.schools || [], [program?.schools]);
  const centres = useMemo(
    () => program?.afterSchoolCentres || [],
    [program?.afterSchoolCentres],
  );
  const eventsPager = usePagination(events, PAGE_SIZE);

  const assignedSchoolIds = useMemo(
    () => schools.map((entry) => entry.schoolId),
    [schools],
  );
  const assignedCentreIds = useMemo(
    () => centres.map((entry) => entry.centreId),
    [centres],
  );

  const openEdit = () => {
    if (!program) return;
    setEditForm({
      title: program.title || "",
      description: program.description || "",
      duration: program.duration || "",
      participantsText: program.participantsText || "",
      status: program.status || "Planning",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!programId || editSaving) return;
    if (!editForm.title.trim() || !editForm.description.trim()) {
      setEditError("Title and Description are required.");
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await api.patch(`/api/programs/${programId}`, editForm);
      setEditOpen(false);
      await loadProgram(true);
      notify("Program saved", "success");
    } catch (err) {
      setEditError(errorMessage(err, "Failed to save"));
    } finally {
      setEditSaving(false);
    }
  };

  const openEventModal = () => {
    setEventForm({ ...EMPTY_EVENT_FORM, date: todayInput() });
    setEventError(null);
    setEventOpen(true);
  };

  const addEvent = async () => {
    if (!programId || eventSaving) return;
    setEventError(null);
    if (!eventForm.title.trim() || !eventForm.description.trim()) {
      setEventError("Event title and description are required.");
      return;
    }
    if (!eventForm.date) {
      setEventError("Event date is required.");
      return;
    }
    if (!normalizePtaTimeInput(eventForm.time)) {
      setEventError("Enter a valid event time in 24-hour format (e.g. 10:30).");
      return;
    }
    setEventSaving(true);
    try {
      const isoDate = ptaIsoDateTime(eventForm.date, eventForm.time);
      await api.post("/api/events", {
        title: eventForm.title.trim(),
        description: eventForm.description.trim(),
        date: isoDate,
        location: eventForm.location.trim() || "TBD",
        status: eventForm.status,
        programId,
      });
      setEventOpen(false);
      setEventForm({ ...EMPTY_EVENT_FORM, date: todayInput() });
      await loadProgram(true);
      notify("Event added", "success");
    } catch (err) {
      setEventError(errorMessage(err, "Failed to add event"));
    } finally {
      setEventSaving(false);
    }
  };

  const removeCopy = removeTarget
    ? removeTarget.target === "school"
      ? {
          title: "Remove School",
          message: "Remove this school from the program?",
        }
      : {
          title: "Remove After School Centre",
          message: "Remove this after school centre from the program?",
        }
    : { title: "", message: "" };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    try {
      if (target.target === "school") {
        await api.remove(`/api/schools/${target.id}/programs`, { programId });
        await loadProgram(true);
        notify("School removed from program", "success");
      } else {
        await api.remove(`/api/after-school-centres/${target.id}/programs`, {
          programId,
        });
        await loadProgram(true);
        notify("After school centre removed from program", "success");
      }
    } catch (err) {
      notify(
        errorMessage(
          err,
          `Failed to remove ${target.target === "school" ? "school" : "after school centre"}.`,
        ),
        "error",
      );
    }
  };

  if (loading && !program) {
    return (
      <StackScreen title="Education Program" onBack={() => router.back()}>
        <LoadingState label="Loading program..." />
      </StackScreen>
    );
  }

  if (!program || (error && !program)) {
    return (
      <StackScreen title="Education Program" onBack={() => router.back()}>
        <ErrorNotice
          message={error || "Program not found."}
          onRetry={() => void loadProgram()}
        />
      </StackScreen>
    );
  }

  const status = program.status || "Planning";
  const schoolCount = schools.length;
  const centreCount = centres.length;

  return (
    <>
      <StackScreen
        title="Education Program"
        subtitle={program.title}
        onBack={() => router.back()}
        onRefresh={() => void loadProgram(true)}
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
              <MaterialIcons
                name={String(program.icon || "campaign").replace(/_/g, "-") as never}
                size={26}
                color={EDU.primary}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroTitle}>{program.title}</Text>
                <PtaBadge
                  label={status}
                  colors={statusPillColors("detailProgram", status)}
                />
              </View>
              <View style={styles.heroMetaRow}>
                <MaterialIcons name="schedule" size={14} color={EDU.primary} />
                <Text style={styles.heroMetaText}>
                  {program.duration || "Duration TBD"} •{" "}
                  {program.participantsText || "Participants TBD"}
                </Text>
              </View>
            </View>
          </View>
          <Text style={styles.heroDescription}>
            {program.description || "No description provided."}
          </Text>
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={openEdit}
            style={styles.editButton}
          >
            <MaterialIcons name="edit" size={16} color={EDU.onSurface} />
            <Text style={styles.editButtonText}>Edit Program</Text>
          </TouchableOpacity>
        </View>

        {/* Schools */}
        <PtaCard>
          <PtaSectionHeader
            icon="school"
            title={`Schools in this Program (${schoolCount})`}
            action={
              <PtaActionPill
                label="Add School"
                onPress={() => setAssignTarget("school")}
              />
            }
          />
          {schoolCount === 0 ? (
            <PtaEmpty message="No schools assigned to this program yet." />
          ) : (
            schools.map((entry) => {
              const school = entry.school || {};
              return (
                <View key={entry.schoolId} style={styles.linkCard}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.linkTitle}>{school.name || "—"}</Text>
                    <Text style={styles.linkSub}>{school.location || "—"}</Text>
                  </View>
                  <View style={styles.linkActions}>
                    <TouchableOpacity
                      onPress={() =>
                        router.push(`/school/${entry.schoolId}` as never)
                      }
                    >
                      <Text style={styles.viewLink}>View School</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      hitSlop={6}
                      onPress={() =>
                        setRemoveTarget({ target: "school", id: entry.schoolId })
                      }
                    >
                      <MaterialIcons
                        name="remove-circle-outline"
                        size={18}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </PtaCard>

        {/* After School Centres */}
        <PtaCard>
          <PtaSectionHeader
            icon="meeting-room"
            iconColor={EDU.tertiary}
            title={`After School Centres in this Program (${centreCount})`}
            action={
              <PtaActionPill
                label="Add Centre"
                tone="tertiary"
                onPress={() => setAssignTarget("centre")}
              />
            }
          />
          {centreCount === 0 ? (
            <PtaEmpty message="No after school centres assigned to this program yet." />
          ) : (
            centres.map((entry) => {
              const centre = entry.centre || {};
              return (
                <View key={entry.centreId} style={styles.linkCard}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.linkTitle}>{centre.name || "—"}</Text>
                    <Text style={styles.linkSub}>{centre.location || "—"}</Text>
                  </View>
                  <View style={styles.linkActions}>
                    <TouchableOpacity
                      onPress={() =>
                        router.push(`/centre/${entry.centreId}` as never)
                      }
                    >
                      <Text style={styles.viewLink}>View Centre</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      hitSlop={6}
                      onPress={() =>
                        setRemoveTarget({ target: "centre", id: entry.centreId })
                      }
                    >
                      <MaterialIcons
                        name="remove-circle-outline"
                        size={18}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </PtaCard>

        {/* Program Events */}
        <PtaCard>
          <PtaSectionHeader
            icon="event"
            iconColor={EDU.secondary}
            title="Program Events"
            action={<PtaActionPill label="Add Event" onPress={openEventModal} />}
          />
          {events.length === 0 ? (
            <PtaEmpty message="No events scheduled for this program yet." />
          ) : (
            eventsPager.pageItems.map((event) => {
              const eventStatus = event.status || "Scheduled";
              return (
                <TouchableOpacity
                  key={event.id}
                  activeOpacity={0.78}
                  onPress={() => router.push(`/pta-event/${event.id}` as never)}
                  style={styles.eventRow}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.eventTitle}>{event.title}</Text>
                    <Text style={styles.eventMeta} numberOfLines={1}>
                      {event.location || "—"} • {formatDate(event.date)}
                    </Text>
                  </View>
                  <PtaBadge
                    label={eventStatus}
                    colors={statusPillColors("programEvent", eventStatus)}
                  />
                </TouchableOpacity>
              );
            })
          )}
          {events.length > PAGE_SIZE ? (
            <Pagination
              currentPage={eventsPager.currentPage}
              totalPages={eventsPager.totalPages}
              totalItems={eventsPager.totalItems}
              perPage={PAGE_SIZE}
              onPageChange={eventsPager.setCurrentPage}
            />
          ) : null}
        </PtaCard>

        {/* Program Details — compact 2-column meta grid */}
        <PtaCard>
          <Text style={styles.detailsHeading}>Program Details</Text>
          <View style={styles.metaGrid}>
            <MetaCell label="Duration" value={program.duration || "—"} />
            <MetaCell
              label="Status"
              value={status}
              valueColor={status === "Active" ? EDU.primary : EDU.onSurface}
            />
            <MetaCell label="Schools Enrolled" value={String(schoolCount)} />
            <MetaCell label="After School Centres" value={String(centreCount)} />
            <MetaCell label="Events" value={String(events.length)} />
            <MetaCell label="Participants" value={program.participantsText || "—"} />
          </View>
          <View style={styles.createdRow}>
            <Text style={styles.createdLabel}>Created</Text>
            <Text style={styles.createdValue}>{formatDate(program.createdAt)}</Text>
          </View>
        </PtaCard>
      </StackScreen>

      {/* Edit Program */}
      <WebModal
        visible={editOpen}
        title="Edit Program"
        icon="edit"
        onClose={() => {
          if (!editSaving) setEditOpen(false);
        }}
        footer={
          <View style={{ gap: 8 }}>
            <TouchableOpacity
              disabled={editSaving}
              onPress={() => void saveEdit()}
              style={[styles.modalPrimary, editSaving && { opacity: 0.55 }]}
            >
              {editSaving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
              <Text style={styles.modalPrimaryText}>
                {editSaving ? "Saving..." : "Save Changes"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={editSaving}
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
          label="Title"
          required
          value={editForm.title}
          onChangeText={(title) => setEditForm((prev) => ({ ...prev, title }))}
        />
        <WebTextField
          label="Description"
          value={editForm.description}
          onChangeText={(description) =>
            setEditForm((prev) => ({ ...prev, description }))
          }
          multiline
          numberOfLines={3}
        />
        <WebTextField
          label="Duration"
          value={editForm.duration}
          onChangeText={(duration) => setEditForm((prev) => ({ ...prev, duration }))}
          placeholder="e.g. 6 Months"
        />
        <WebSelectField
          label="Status"
          value={editForm.status}
          options={["Planning", "Active", "On Hold", "Completed", "Cancelled"].map(
            (value) => ({ value, label: value }),
          )}
          onChange={(value) => setEditForm((prev) => ({ ...prev, status: value }))}
          searchable={false}
          presentation="inline"
        />
        <WebTextField
          label="Participants Text"
          value={editForm.participantsText}
          onChangeText={(participantsText) =>
            setEditForm((prev) => ({ ...prev, participantsText }))
          }
          placeholder="e.g. 200 Students enrolled"
        />
      </WebModal>

      {/* Schedule Program Event */}
      <WebModal
        visible={eventOpen}
        title="Schedule Program Event"
        icon="calendar-month"
        onClose={() => {
          if (!eventSaving) setEventOpen(false);
        }}
        footer={
          <View style={{ gap: 8 }}>
            <TouchableOpacity
              disabled={eventSaving}
              onPress={() => void addEvent()}
              style={[styles.modalPrimary, eventSaving && { opacity: 0.55 }]}
            >
              {eventSaving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
              <Text style={styles.modalPrimaryText}>
                {eventSaving ? "Scheduling..." : "Schedule Event"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={eventSaving}
              onPress={() => setEventOpen(false)}
              style={styles.modalSecondary}
            >
              <Text style={styles.modalSecondaryText}>Close</Text>
            </TouchableOpacity>
          </View>
        }
      >
        {eventError ? (
          <View style={styles.formErrorBox}>
            <Text style={styles.formErrorText}>{eventError}</Text>
          </View>
        ) : null}
        <WebTextField
          label="Event Title"
          required
          value={eventForm.title}
          onChangeText={(title) => setEventForm((prev) => ({ ...prev, title }))}
          placeholder="e.g. Kickoff Meeting"
        />
        <WebTextField
          label="Description / Agenda"
          required
          value={eventForm.description}
          onChangeText={(description) =>
            setEventForm((prev) => ({ ...prev, description }))
          }
          placeholder="Event description and agenda"
          multiline
          numberOfLines={3}
        />
        <WebDateField
          label="Event Date"
          required
          value={eventForm.date}
          onChange={(date) => setEventForm((prev) => ({ ...prev, date }))}
        />
        <WebTextField
          label="Event Time"
          required
          value={eventForm.time}
          onChangeText={(time) => setEventForm((prev) => ({ ...prev, time }))}
          placeholder="e.g. 10:30"
          hint="24-hour format (HH:MM)"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
        />
        <WebTextField
          label="Location / Venue"
          value={eventForm.location}
          onChangeText={(location) =>
            setEventForm((prev) => ({ ...prev, location }))
          }
          placeholder="e.g. Auditorium"
        />
        <WebSelectField
          label="Status"
          value={eventForm.status}
          options={["Scheduled", "Completed", "Cancelled"].map((value) => ({
            value,
            label: value,
          }))}
          onChange={(value) => setEventForm((prev) => ({ ...prev, status: value }))}
          searchable={false}
          presentation="inline"
        />
      </WebModal>

      <PtaAssignInstitutionModal
        visible={assignTarget !== null}
        target={assignTarget || "school"}
        programId={programId}
        assignedIds={assignTarget === "centre" ? assignedCentreIds : assignedSchoolIds}
        onClose={() => setAssignTarget(null)}
        onChanged={async (message) => {
          await loadProgram(true);
          notify(message, "success");
        }}
        onError={(message) => notify(message, "error")}
      />

      <ConfirmDialog
        visible={Boolean(removeTarget)}
        title={removeCopy.title}
        message={removeCopy.message}
        confirmText="Remove"
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </>
  );
}

function MetaCell({
  label,
  value,
  valueColor = EDU.onSurface,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={[styles.metaValue, { color: valueColor }]} numberOfLines={1}>
        {value}
      </Text>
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
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 7,
    marginBottom: 4,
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
    alignItems: "center",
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
  heroDescription: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
  },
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
  linkCard: {
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 8,
    padding: 11,
    marginBottom: 9,
    gap: 8,
  },
  linkTitle: { fontSize: 13.5, fontWeight: "700", color: EDU.onSurface },
  linkSub: { marginTop: 2, fontSize: 11.5, color: EDU.onSurfaceVariant },
  linkActions: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 12,
  },
  viewLink: { fontSize: 12, fontWeight: "500", color: EDU.primary },
  eventRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 8,
    padding: 11,
    marginBottom: 9,
  },
  eventTitle: { fontSize: 13.5, fontWeight: "700", color: EDU.onSurface },
  eventMeta: {
    marginTop: 2,
    fontSize: 11.5,
    color: EDU.onSurfaceVariant,
  },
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
