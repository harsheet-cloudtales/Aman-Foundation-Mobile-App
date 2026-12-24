import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { Pagination } from "@/components/ui/Pagination";
import { api } from "@/lib/api";
import { errorMessage, todayInput } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import {
  calendarCellsFor,
  canManagePtaEvents,
  eventsInMonth,
  eventsOnCell,
  formatPtaEventListDate,
  normalizePtaTimeInput,
  PTA_MONTH_NAMES,
  PTA_WEEKDAYS,
  ptaIsoDateTime,
  statusPillColors,
  type PtaCalendarCell,
  type PtaEvent,
  type PtaProgramSummary,
} from "@/lib/education/pta";
import { EDU, EDU_SHADOW, EDU_SHADOW_LG } from "../educationTheme";
import { PtaBackLink, PtaBadge, PtaCard, PtaEmpty, PtaSectionHeader } from "./PtaUI";

const PAGE_SIZE = 6;
type ModalType = "Program" | "Event" | null;
type ToastTone = "success" | "error" | "info";

interface ProgramForm {
  title: string;
  description: string;
  duration: string;
  participantsText: string;
}

interface EventForm {
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  programId: string;
}

const EMPTY_PROGRAM: ProgramForm = {
  title: "",
  description: "",
  duration: "",
  participantsText: "",
};

const EMPTY_EVENT: EventForm = {
  title: "",
  description: "",
  date: todayInput(),
  time: "",
  location: "",
  programId: "",
};

/**
 * Web-parity PTA & Programs Hub
 * (aman_foundation/src/app/education/pta/page.js).
 */
export default function PtaHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isAdmin = String(user?.roleName || "").trim().toUpperCase() === "ADMIN";
  const canManageEvents = canManagePtaEvents(user?.roleName);

  const [programs, setPrograms] = useState<PtaProgramSummary[]>([]);
  const [events, setEvents] = useState<PtaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedCell, setSelectedCell] = useState<PtaCalendarCell | null>(null);

  const [modalType, setModalType] = useState<ModalType>(null);
  const [programForm, setProgramForm] = useState<ProgramForm>(EMPTY_PROGRAM);
  const [eventForm, setEventForm] = useState<EventForm>(EMPTY_EVENT);
  const [formError, setFormError] = useState<string | null>(null);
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

  const load = useCallback(async (silent = false) => {
    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [programResponse, eventResponse] = await Promise.all([
        api.get<{ success: boolean; data?: PtaProgramSummary[] }>("/api/programs"),
        api.get<{ success: boolean; data?: PtaEvent[] }>("/api/events"),
      ]);
      if (loadRequestRef.current !== requestId) return;
      setPrograms(programResponse.data || []);
      setEvents(eventResponse.data || []);
    } catch (err) {
      if (loadRequestRef.current !== requestId) return;
      setError(errorMessage(err, "Could not load PTA programs and events."));
    } finally {
      if (loadRequestRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const calendarCells = useMemo(
    () => calendarCellsFor(year, month),
    [year, month],
  );

  const displayedEvents = useMemo(
    () =>
      selectedCell
        ? eventsOnCell(events, selectedCell)
        : eventsInMonth(events, year, month),
    [events, month, selectedCell, year],
  );

  const programsPager = usePagination(programs, PAGE_SIZE);
  const eventsPager = usePagination(displayedEvents, PAGE_SIZE);

  const meetingsHeld = events.filter((event) => event.status === "Completed").length;

  const openModal = (type: Exclude<ModalType, null>) => {
    setModalType(type);
    setFormError(null);
    setProgramForm(EMPTY_PROGRAM);
    setEventForm({ ...EMPTY_EVENT, date: todayInput() });
  };

  const closeModal = () => {
    if (saving) return;
    setModalType(null);
    setFormError(null);
  };

  const submit = async () => {
    if (!modalType || saving) return;
    setFormError(null);

    if (modalType === "Program") {
      if (
        !programForm.title.trim() ||
        !programForm.description.trim() ||
        !programForm.duration.trim() ||
        !programForm.participantsText.trim()
      ) {
        setFormError("Title, Description, Duration and Expected participants are required.");
        return;
      }
    } else {
      const time = normalizePtaTimeInput(eventForm.time);
      if (
        !eventForm.title.trim() ||
        !eventForm.description.trim() ||
        !eventForm.date ||
        !eventForm.location.trim()
      ) {
        setFormError("Meeting title, description, date and location are required.");
        return;
      }
      if (!time) {
        setFormError("Enter a valid event time in 24-hour format (e.g. 10:30).");
        return;
      }
    }

    setSaving(true);
    try {
      if (modalType === "Program") {
        await api.post("/api/programs", {
          title: programForm.title.trim(),
          description: programForm.description.trim(),
          duration: programForm.duration.trim(),
          participantsText: programForm.participantsText.trim(),
          status: "Active",
          icon: "campaign",
          iconBg: "bg-primary/10 text-primary",
        });
        setModalType(null);
        await load(true);
        notify("Program launched successfully", "success");
      } else {
        const isoDate = ptaIsoDateTime(eventForm.date, eventForm.time);
        await api.post("/api/events", {
          title: eventForm.title.trim(),
          description: eventForm.description.trim(),
          date: isoDate,
          location: eventForm.location.trim(),
          status: "Scheduled",
          programId: eventForm.programId || "None",
        });
        setModalType(null);
        await load(true);
        notify("Meeting scheduled successfully", "success");
      }
    } catch (err) {
      setFormError(
        errorMessage(
          err,
          modalType === "Program"
            ? "Failed to launch program."
            : "Failed to schedule meeting.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const today = new Date();
  const monthLabelForEvents = selectedCell
    ? `Events on ${PTA_MONTH_NAMES[selectedCell.month]} ${selectedCell.day}, ${selectedCell.year}`
    : `Events in ${PTA_MONTH_NAMES[month]} ${year}`;

  const modalFooter = (
    <View style={{ gap: 8 }}>
      <TouchableOpacity
        activeOpacity={0.8}
        disabled={saving}
        onPress={() => void submit()}
        style={[styles.modalPrimary, saving && { opacity: 0.55 }]}
      >
        {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
        <Text style={styles.modalPrimaryText}>
          {saving ? "Saving..." : "Launch Now"}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={saving}
        onPress={closeModal}
        style={styles.modalSecondary}
      >
        <Text style={styles.modalSecondaryText}>Close</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) + 76 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            colors={[EDU.primary]}
            tintColor={EDU.primary}
          />
        }
      >
        <PtaBackLink
          label="Back to Education Hub"
          onPress={() => router.push("/education_management_hub" as never)}
        />

        <View style={styles.pageHeader}>
          <View>
            <Text style={styles.eyebrow}>EDUCATION MODULE</Text>
            <Text style={styles.pageTitle}>PTA &amp; Programs Hub</Text>
          </View>
          <View style={styles.headerActions}>
            {canManageEvents ? (
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => openModal("Event")}
                style={styles.scheduleButton}
              >
                <MaterialIcons name="calendar-month" size={17} color={EDU.onSurface} />
                <Text style={styles.scheduleButtonText}>Schedule Meeting</Text>
              </TouchableOpacity>
            ) : null}
            {isAdmin ? (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => openModal("Program")}
                style={styles.launchButtonWrap}
              >
                <LinearGradient
                  colors={[EDU.primary, EDU.primaryContainer]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.launchButton}
                >
                  <MaterialIcons name="add" size={17} color="#ffffff" />
                  <Text style={styles.launchButtonText}>Launch Program</Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void load()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading && programs.length === 0 && events.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={EDU.primary} />
            <Text style={styles.loadingText}>Loading PTA hub...</Text>
          </View>
        ) : (
          <>
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Running Programs</Text>
                <Text style={styles.statValue}>{programs.length} Active</Text>
                <Text style={styles.statHint}>Continuous impact assessment</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Meetings Held</Text>
                <Text style={styles.statValue}>{meetingsHeld}</Text>
                <Text style={styles.statHint}>Parent-Teacher linkages complete</Text>
              </View>
            </View>

            {/* Long-Running Programs */}
            <PtaCard>
              <PtaSectionHeader
                icon="workspace-premium"
                title="Long-Running Programs"
              />
              {programs.length === 0 ? (
                <PtaEmpty
                  icon="workspace-premium"
                  title="No programs yet"
                  message="There are no long-running PTA programs to display."
                />
              ) : (
                programsPager.pageItems.map((program) => {
                  const status = program.status || "Planning";
                  return (
                    <TouchableOpacity
                      key={program.id}
                      activeOpacity={0.78}
                      onPress={() => router.push(`/pta-program/${program.id}` as never)}
                      style={styles.programCard}
                    >
                      <View style={styles.itemTopRow}>
                        <Text style={styles.programTitle}>{program.title}</Text>
                        <PtaBadge
                          label={status}
                          colors={statusPillColors("hubProgram", status)}
                        />
                      </View>
                      <Text style={styles.programDescription}>
                        {program.description || "—"}
                      </Text>
                      <View style={styles.programFooter}>
                        <Text style={styles.programDuration} numberOfLines={1}>
                          Duration: {program.duration || "—"}
                        </Text>
                        <Text style={styles.programParticipants} numberOfLines={1}>
                          {program.participantsText || "—"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
              <Pagination
                currentPage={programsPager.currentPage}
                totalPages={programsPager.totalPages}
                totalItems={programsPager.totalItems}
                perPage={PAGE_SIZE}
                onPageChange={programsPager.setCurrentPage}
              />
            </PtaCard>

            {/* Events & Meetings Calendar */}
            <PtaCard>
              <PtaSectionHeader
                icon="calendar-month"
                iconColor={EDU.secondary}
                title="Events & Meetings Calendar"
              />

              <View style={styles.calendarHeader}>
                <Text style={styles.calendarMonth}>
                  {PTA_MONTH_NAMES[month]} {year}
                </Text>
                <View style={styles.calendarNav}>
                  <TouchableOpacity
                    hitSlop={8}
                    onPress={() => {
                      setCurrentDate(new Date(year, month - 1, 1));
                      setSelectedCell(null);
                      eventsPager.setCurrentPage(1);
                    }}
                    style={styles.calendarNavButton}
                  >
                    <MaterialIcons name="chevron-left" size={22} color={EDU.onSurface} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    hitSlop={8}
                    onPress={() => {
                      setCurrentDate(new Date(year, month + 1, 1));
                      setSelectedCell(null);
                      eventsPager.setCurrentPage(1);
                    }}
                    style={styles.calendarNavButton}
                  >
                    <MaterialIcons name="chevron-right" size={22} color={EDU.onSurface} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.weekRow}>
                {PTA_WEEKDAYS.map((dayName) => (
                  <Text key={dayName} style={styles.weekDay}>
                    {dayName}
                  </Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {calendarCells.map((cell, index) => {
                  const dayEvents = eventsOnCell(events, cell);
                  const isToday =
                    cell.day === today.getDate() &&
                    cell.month === today.getMonth() &&
                    cell.year === today.getFullYear();
                  const isSelected =
                    selectedCell?.day === cell.day &&
                    selectedCell?.month === cell.month &&
                    selectedCell?.year === cell.year;
                  const key = `${cell.year}-${cell.month}-${cell.day}-${index}`;
                  return (
                    <TouchableOpacity
                      key={key}
                      activeOpacity={0.75}
                      onPress={() => {
                        setSelectedCell(isSelected ? null : cell);
                        eventsPager.setCurrentPage(1);
                      }}
                      style={[
                        styles.calendarDay,
                        isSelected && styles.calendarDaySelected,
                        isToday && !isSelected && styles.calendarDayToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.calendarDayText,
                          !cell.isCurrentMonth && styles.calendarDayTextMuted,
                          isSelected && styles.calendarDayTextSelected,
                          isToday && !isSelected && { fontWeight: "700" },
                        ]}
                      >
                        {cell.day}
                      </Text>
                      {dayEvents.length > 0 ? (
                        <View
                          style={[
                            styles.eventDot,
                            {
                              backgroundColor: isSelected
                                ? "#ffffff"
                                : cell.isCurrentMonth
                                  ? EDU.primary
                                  : "rgba(0,104,87,0.45)",
                            },
                          ]}
                        />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.eventsListHeader}>
                <Text style={styles.eventsListTitle}>{monthLabelForEvents}</Text>
                {selectedCell ? (
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedCell(null);
                      eventsPager.setCurrentPage(1);
                    }}
                  >
                    <Text style={styles.showAllText}>Show All Month</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {displayedEvents.length === 0 ? (
                <Text style={styles.noEventsText}>
                  No events scheduled for this period.
                </Text>
              ) : (
                eventsPager.pageItems.map((event) => {
                  const status = event.status || "Scheduled";
                  return (
                    <TouchableOpacity
                      key={event.id}
                      activeOpacity={0.78}
                      onPress={() => router.push(`/pta-event/${event.id}` as never)}
                      style={styles.eventCard}
                    >
                      <View style={styles.itemTopRow}>
                        <Text style={styles.eventTitle}>{event.title}</Text>
                        <PtaBadge
                          tiny
                          label={status}
                          colors={statusPillColors("hubEvent", status)}
                        />
                      </View>
                      <Text style={styles.eventDescription}>
                        {event.description || "—"}
                      </Text>
                      <View style={styles.eventFooter}>
                        <Text style={styles.eventMeta} numberOfLines={1}>
                          {formatPtaEventListDate(event)}
                        </Text>
                        <Text style={[styles.eventMeta, { fontWeight: "500" }]} numberOfLines={1}>
                          {event.location || "—"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}

              <Pagination
                currentPage={eventsPager.currentPage}
                totalPages={eventsPager.totalPages}
                totalItems={eventsPager.totalItems}
                perPage={PAGE_SIZE}
                onPageChange={eventsPager.setCurrentPage}
              />
            </PtaCard>
          </>
        )}
      </ScrollView>

      <WebModal
        visible={modalType !== null}
        title={modalType ? `Launch New ${modalType}` : ""}
        icon={modalType === "Program" ? "add" : "calendar-month"}
        onClose={closeModal}
        footer={modalFooter}
      >
        {formError ? (
          <View style={styles.errorBox}>
            <MaterialIcons name="error-outline" size={17} color={EDU.error} />
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        ) : null}

        {modalType === "Program" ? (
          <>
            <WebTextField
              label="Program Title"
              required
              value={programForm.title}
              onChangeText={(title) => setProgramForm((prev) => ({ ...prev, title }))}
              placeholder="e.g. Vocational Training Camp"
            />
            <WebTextField
              label="Program Description"
              required
              value={programForm.description}
              onChangeText={(description) =>
                setProgramForm((prev) => ({ ...prev, description }))
              }
              placeholder="Program description, goals and outline"
              multiline
            />
            <WebTextField
              label="Planned Duration"
              required
              value={programForm.duration}
              onChangeText={(duration) =>
                setProgramForm((prev) => ({ ...prev, duration }))
              }
              placeholder="e.g. 4 Months"
            />
            <WebTextField
              label="Expected Participants"
              required
              value={programForm.participantsText}
              onChangeText={(participantsText) =>
                setProgramForm((prev) => ({ ...prev, participantsText }))
              }
              placeholder="e.g. 80 Enrolled"
            />
          </>
        ) : (
          <>
            <WebTextField
              label="Meeting Title"
              required
              value={eventForm.title}
              onChangeText={(title) => setEventForm((prev) => ({ ...prev, title }))}
              placeholder="e.g. PTA Special Assembly"
            />
            <WebTextField
              label="Meeting Agenda and Description"
              required
              value={eventForm.description}
              onChangeText={(description) =>
                setEventForm((prev) => ({ ...prev, description }))
              }
              placeholder="Meeting agenda and description"
              multiline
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
              required
              value={eventForm.location}
              onChangeText={(location) =>
                setEventForm((prev) => ({ ...prev, location }))
              }
              placeholder="e.g. Classroom 4A"
            />
            <WebSelectField
              label="Linked Program (Optional)"
              value={eventForm.programId}
              options={[
                { value: "", label: "No linked program (independent event)" },
                ...programs.map((program) => ({
                  value: program.id,
                  label: program.title,
                })),
              ]}
              onChange={(programId) =>
                setEventForm((prev) => ({ ...prev, programId }))
              }
              placeholder="No linked program (independent event)"
              searchable
              searchPlaceholder="Search programs..."
              emptyText="No programs found"
              presentation="sheet"
            />
          </>
        )}
      </WebModal>

      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.toastWrap, { bottom: Math.max(insets.bottom, 16) + 68 }]}
        >
          <View style={styles.toast}>
            <MaterialIcons
              name={
                toast.tone === "success"
                  ? "check-circle"
                  : toast.tone === "error"
                    ? "error-outline"
                    : "info-outline"
              }
              size={18}
              color={
                toast.tone === "success"
                  ? "#7cf8da"
                  : toast.tone === "error"
                    ? "#ffdad6"
                    : "#ffffff"
              }
            />
            <Text style={styles.toastText}>{toast.message}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EDU.surface },
  screen: { flex: 1, backgroundColor: EDU.surface },
  content: { paddingHorizontal: 16, paddingTop: 16 },
  pageHeader: { gap: 14, marginBottom: 20 },
  eyebrow: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  pageTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  scheduleButton: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.3)",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    ...EDU_SHADOW,
  },
  scheduleButtonText: { fontSize: 13, fontWeight: "500", color: EDU.onSurface },
  launchButtonWrap: { borderRadius: 999, overflow: "hidden", ...EDU_SHADOW_LG },
  launchButton: {
    minHeight: 38,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  launchButtonText: { fontSize: 13, fontWeight: "500", color: "#ffffff" },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: EDU.errorContainer,
    borderRadius: 10,
    padding: 11,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: EDU.onErrorContainer },
  retryText: { fontSize: 12, fontWeight: "700", color: EDU.error },
  loadingBox: { alignItems: "center", paddingVertical: 50, gap: 8 },
  loadingText: { fontSize: 13, color: EDU.onSurfaceVariant },
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  statCard: {
    flex: 1,
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    padding: 14,
    ...EDU_SHADOW,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  statValue: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: "700",
    letterSpacing: -0.2,
    color: EDU.onSurface,
  },
  statHint: {
    marginTop: 5,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  programCard: {
    backgroundColor: EDU.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.surfaceContainer,
    padding: 13,
    marginBottom: 12,
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 5,
  },
  programTitle: {
    flex: 1,
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  programDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
    marginBottom: 10,
  },
  programFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainer,
  },
  programDuration: { flex: 1, fontSize: 11.5, color: EDU.slate500 },
  programParticipants: {
    fontSize: 11.5,
    fontWeight: "600",
    color: EDU.primary,
    maxWidth: "48%",
    textAlign: "right",
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  calendarMonth: { fontSize: 15, fontWeight: "600", color: EDU.onSurface },
  calendarNav: { flexDirection: "row", alignItems: "center", gap: 2 },
  calendarNavButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: { flexDirection: "row", marginBottom: 2 },
  weekDay: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
    color: EDU.onSurfaceVariant,
    paddingVertical: 6,
  },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap", marginBottom: 12 },
  calendarDay: {
    width: "14.2857%",
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  calendarDaySelected: { backgroundColor: EDU.primary },
  calendarDayToday: { borderWidth: 1, borderColor: EDU.primary },
  calendarDayText: { fontSize: 12.5, color: EDU.onSurface },
  calendarDayTextMuted: { color: "rgba(61,73,69,0.4)" },
  calendarDayTextSelected: { color: "#ffffff" },
  eventDot: {
    position: "absolute",
    bottom: 5,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  eventsListHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHighest,
    marginBottom: 10,
  },
  eventsListTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  showAllText: { fontSize: 11.5, fontWeight: "600", color: EDU.primary },
  noEventsText: {
    textAlign: "center",
    paddingVertical: 18,
    fontSize: 12,
    color: EDU.slate500,
  },
  eventCard: {
    backgroundColor: EDU.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.surfaceContainer,
    padding: 11,
    marginBottom: 9,
  },
  eventTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  eventDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
    marginBottom: 7,
  },
  eventFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainer,
  },
  eventMeta: { flexShrink: 1, fontSize: 10.5, color: EDU.slate500 },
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
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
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
