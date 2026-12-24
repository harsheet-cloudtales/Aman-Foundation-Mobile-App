import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { useLivelihoodTypes } from "@/hooks/useLivelihoodTypes";
import { errorMessage } from "@/lib/format";
import {
  CATEGORY_META,
  effectiveAssignmentType,
  formatRoleName,
  getLivelihoodAccess,
  programComponents,
  resolveTypeConfig,
  typeLabel,
} from "@/lib/livelihood";
import {
  livelihoodApi,
  type ActivityEvent,
  type Assignment,
  type LivelihoodProgram,
} from "@/lib/services/livelihood";
import { useAuth } from "@/lib/useAuth";
import { EditAssignmentModal, EnrollParticipantModal } from "./EnrollmentModals";
import { EditEventModal, LogEventModal } from "./EventModals";
import { ManagePeopleModal } from "./ManagePeopleModal";
import { MonthlyActivityPlan } from "./MonthlyActivityPlan";
import { ProgramComponentPanel } from "./ProgramComponentPanel";
import { ProgramFormModal } from "./ProgramFormModal";
import {
  EmptyHint,
  FormError,
  IconButton,
  PillButton,
  SectionCard,
  Tag,
  ToastBanner,
  useTransientToast,
} from "./ui";

export function ProgramDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { user, can } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 640;
  const { types } = useLivelihoodTypes();
  const { toast, notify, clear } = useTransientToast();

  const [program, setProgram] = useState<LivelihoodProgram | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showEditProgram, setShowEditProgram] = useState(false);
  const [enrollVisible, setEnrollVisible] = useState(false);
  const [editAssignment, setEditAssignment] = useState<Assignment | null>(null);
  const [logEventAssignment, setLogEventAssignment] = useState<Assignment | null>(null);
  const [editEvent, setEditEvent] = useState<ActivityEvent | null>(null);
  const [peopleModal, setPeopleModal] = useState<"staff" | "fellows" | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDeleteProgram, setConfirmDeleteProgram] = useState(false);
  const [removeAssignment, setRemoveAssignment] = useState<Assignment | null>(null);
  const [removeEvent, setRemoveEvent] = useState<ActivityEvent | null>(null);
  const [removeManagerId, setRemoveManagerId] = useState<string | null>(null);
  const [removeFellowId, setRemoveFellowId] = useState<string | null>(null);
  const programRef = useRef<LivelihoodProgram | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const next = await livelihoodApi.getProgram(id);
        programRef.current = next;
        setProgram(next);
      } catch (err) {
        setError(errorMessage(err, "Could not load livelihood program."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useFocusEffect(
    useCallback(() => {
      void load(Boolean(programRef.current));
    }, [load]),
  );

  const components = useMemo(() => programComponents(program), [program]);
  const assignments = useMemo(() => program?.assignments || [], [program]);
  const assignmentsByType = useMemo(() => {
    const map: Record<string, Assignment[]> = {};
    components.forEach((component) => {
      map[component.typeKey] = [];
    });
    assignments.forEach((assignment) => {
      const key = effectiveAssignmentType(assignment, program);
      if (!map[key]) map[key] = [];
      map[key].push(assignment);
    });
    return map;
  }, [assignments, components, program]);

  const access = getLivelihoodAccess(user, can, program);
  const meta = CATEGORY_META[program?.category || "FARM"] || CATEGORY_META.FARM;

  const logEventConfig = resolveTypeConfig(
    logEventAssignment && program ? effectiveAssignmentType(logEventAssignment, program) : "",
    types,
  );
  const deleteProgram = async () => {
    if (!program) return;
    try {
      await livelihoodApi.deleteProgram(program.id);
      notify("Program deleted", "success");
      router.dismissTo(meta.backRoute as never);
    } catch (err) {
      notify(errorMessage(err, "Failed to delete program"), "error");
    }
  };

  const deleteAssignment = async (assignment: Assignment) => {
    if (!program) return;
    try {
      await livelihoodApi.deleteAssignment(program.id, assignment.id);
      notify("Assignment removed", "success");
      await load(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to remove assignment"), "error");
    }
  };

  const deleteEvent = async (event: ActivityEvent) => {
    try {
      await livelihoodApi.deleteEvent(event.id);
      notify("Event deleted", "success");
      await load(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to delete event"), "error");
    }
  };

  const removeManager = async (userId: string) => {
    if (!program) return;
    try {
      await livelihoodApi.removeManager(program.id, userId);
      notify("Staff member removed", "success");
      await load(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to remove staff"), "error");
    }
  };

  const removeFellow = async (fellowId: string) => {
    if (!program) return;
    try {
      await livelihoodApi.removeFellow(program.id, fellowId);
      notify("Fellow removed", "success");
      await load(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to remove Fellow"), "error");
    }
  };

  if (loading && !program) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}>
          <TouchableOpacity style={styles.backLink} onPress={() => router.push("/livelihood_management_hub" as never)}>
            <MaterialIcons name="arrow-back" size={15} color="#64748b" />
            <Text style={styles.backText}>BACK TO LIVELIHOOD HUB</Text>
          </TouchableOpacity>
          <LoadingState label="Loading program..." />
        </View>
      </View>
    );
  }

  if (!program) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <TouchableOpacity style={styles.backLink} onPress={() => router.push("/livelihood_management_hub" as never)}>
            <MaterialIcons name="arrow-back" size={15} color="#64748b" />
            <Text style={styles.backText}>BACK TO LIVELIHOOD HUB</Text>
          </TouchableOpacity>
          <ErrorNotice message={error || "Program not found."} onRetry={() => void load()} />
        </ScrollView>
      </View>
    );
  }

  const assignedManagers = program.programManagers || [];
  const assignedFellows = program.fellows || [];

  return (
    <View style={{ flex: 1, backgroundColor: UI.background }}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            colors={[UI.primary]}
          />
        }
      >
        <TouchableOpacity
          style={styles.backLink}
          activeOpacity={0.7}
          onPress={() => router.dismissTo(meta.backRoute as never)}
        >
          <MaterialIcons name="arrow-back" size={15} color="#64748b" />
          <Text style={styles.backText}>BACK TO {meta.backLabel.toUpperCase()}</Text>
        </TouchableOpacity>

        <ToastBanner toast={toast} onClose={clear} />
        {error ? <FormError message={error} /> : null}

        <View style={[styles.headerRow, isWide && styles.headerRowWide]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, alignItems: "center", marginBottom: 7 }}>
              {components.map((component) => (
                <Tag
                  key={component.typeKey}
                  label={typeLabel(component.typeKey, types)}
                  bg={meta.detailBadgeBg}
                  color={meta.detailBadgeFg}
                  tiny
                />
              ))}
              <Text style={styles.categoryText}>
                {components.length > 1
                  ? program.category === "MIXED"
                    ? "Integrated Program"
                    : "Combined Program"
                  : meta.label}
              </Text>
            </View>
            <Text style={styles.programName}>{program.name}</Text>
            <Text style={styles.programDescription} numberOfLines={2}>
              {program.description || "No description"}
            </Text>
          </View>

          <View style={[styles.headerActions, isWide && styles.headerActionsWide]}>
            {access.canEditProgram ? (
              <PillButton
                label="Edit Program"
                icon="edit"
                variant="neutral"
                small
                onPress={() => setShowEditProgram(true)}
              />
            ) : null}
            {access.canDeleteProgram ? (
              <PillButton
                label="Delete Program"
                icon="delete-outline"
                variant="danger"
                small
                onPress={() => setConfirmDeleteProgram(true)}
              />
            ) : null}
            {access.canManageAssignments ? (
              <PillButton
                label="Add Participant"
                icon="person-add"
                small
                onPress={() => setEnrollVisible(true)}
              />
            ) : null}
          </View>
        </View>

        <View style={styles.statsRow}>
          <Text style={styles.statText}>
            <Text style={styles.statStrong}>{assignments.length}</Text> Enrollments
          </Text>
          <Text style={styles.statText}>
            <Text style={styles.statStrong}>{components.length}</Text> Activities
          </Text>
          {components.map((component) => {
            const config = resolveTypeConfig(component.typeKey, types);
            const count = (assignmentsByType[component.typeKey] || []).length;
            return (
              <Text key={component.typeKey} style={styles.statText}>
                {config?.label || component.typeKey}:{" "}
                <Text style={styles.statStrong}>{count}</Text>
                {component.target
                  ? ` / ${component.target} ${config?.programTargetUnit || ""}`
                  : ""}
              </Text>
            );
          })}
        </View>

        <MonthlyActivityPlan
          programId={program.id}
          components={components}
          types={types}
          canManagePlans={access.canManagePlans}
          currentUserId={user?.id}
          notify={notify}
        />

        <SectionCard
          title={`Assigned Staff (${assignedManagers.length})`}
          icon="supervisor-account"
          action={
            access.canManageStaff ? (
              <PillButton label="Manage" icon="edit" variant="ghost" small onPress={() => setPeopleModal("staff")} />
            ) : undefined
          }
        >
          {assignedManagers.length === 0 ? (
            <Text style={styles.emptyInline}>No staff assigned to this program yet.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {assignedManagers.map((manager) => (
                <View key={manager.id} style={styles.personChip}>
                  <View style={[styles.personAvatar, { backgroundColor: "#dbeafe" }]}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: "#1d4ed8" }}>
                      {manager.user?.name?.[0]?.toUpperCase() || "?"}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.personName}>{manager.user?.name || "—"}</Text>
                    <Text style={styles.personEmail} numberOfLines={1}>{manager.user?.email || ""}</Text>
                    {manager.user?.role?.name ? (
                      <Text style={styles.personRole}>{formatRoleName(manager.user.role)}</Text>
                    ) : null}
                  </View>
                  {access.isAdmin ? (
                    <IconButton
                      icon="close"
                      size={15}
                      color="#b91c1c"
                      onPress={() => setRemoveManagerId(manager.userId)}
                      accessibilityLabel="Remove staff"
                    />
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </SectionCard>

        <SectionCard
          title={`Fellows (${assignedFellows.length})`}
          icon="school"
          action={
            access.canManageFellows ? (
              <PillButton label="Manage" icon="edit" variant="ghost" small onPress={() => setPeopleModal("fellows")} />
            ) : undefined
          }
        >
          {assignedFellows.length === 0 ? (
            <Text style={styles.emptyInline}>No Fellows assigned to this program yet.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {assignedFellows.map((link) => (
                <View key={link.id} style={styles.personChip}>
                  <View style={[styles.personAvatar, { backgroundColor: "#e6f2ef" }]}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: UI.primary }}>
                      {link.fellow?.name?.[0]?.toUpperCase() || "?"}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.personName}>{link.fellow?.name || "—"}</Text>
                    <Text style={styles.personEmail} numberOfLines={1}>{link.fellow?.email || ""}</Text>
                  </View>
                  {access.canManageFellows ? (
                    <IconButton
                      icon="close"
                      size={15}
                      color="#b91c1c"
                      onPress={() => setRemoveFellowId(link.fellowId)}
                      accessibilityLabel="Remove fellow"
                    />
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </SectionCard>

        {components.length === 0 ? (
          <SectionCard>
            <EmptyHint
              icon="category"
              text="This program has no activity types configured. Edit the program to add one."
            />
          </SectionCard>
        ) : (
          components.map((component) => (
            <ProgramComponentPanel
              key={component.typeKey}
              component={component}
              config={resolveTypeConfig(component.typeKey, types)}
              assignments={assignmentsByType[component.typeKey] || []}
              canManage={access.canManageAssignments}
              onLogEvent={setLogEventAssignment}
              onEditAssignment={setEditAssignment}
              onRemoveAssignment={setRemoveAssignment}
              onEditEvent={setEditEvent}
              onDeleteEvent={setRemoveEvent}
              onPhoto={setLightboxUrl}
            />
          ))
        )}
      </ScrollView>

      <ProgramFormModal
        visible={showEditProgram}
        mode="edit"
        program={program}
        onClose={() => setShowEditProgram(false)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <EnrollParticipantModal
        visible={enrollVisible}
        program={program}
        types={types}
        onClose={() => setEnrollVisible(false)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <EditAssignmentModal
        visible={Boolean(editAssignment)}
        program={program}
        assignment={editAssignment}
        types={types}
        onClose={() => setEditAssignment(null)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <LogEventModal
        visible={Boolean(logEventAssignment)}
        programId={program.id}
        assignment={logEventAssignment}
        config={logEventConfig}
        onClose={() => setLogEventAssignment(null)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <EditEventModal
        visible={Boolean(editEvent)}
        event={editEvent}
        onClose={() => setEditEvent(null)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <ManagePeopleModal
        visible={peopleModal !== null}
        kind={peopleModal || "staff"}
        program={program}
        onClose={() => setPeopleModal(null)}
        onSaved={() => void load(true)}
        notify={notify}
      />
      <PhotoLightbox
        visible={Boolean(lightboxUrl)}
        src={lightboxUrl}
        alt="Event photo"
        onClose={() => setLightboxUrl(null)}
      />

      <ConfirmDialog
        visible={confirmDeleteProgram}
        title="Delete Program"
        message={`Delete "${program.name}" permanently? This removes all ${assignments.length} assignments and their events.`}
        confirmText="Delete Permanently"
        onClose={() => setConfirmDeleteProgram(false)}
        onConfirm={() => void deleteProgram()}
      />
      <ConfirmDialog
        visible={Boolean(removeAssignment)}
        title="Remove Assignment"
        message={`Remove ${removeAssignment?.beneficiary?.name || "this participant"} from this activity? Their recorded events will also be deleted.`}
        confirmText="Remove"
        onClose={() => setRemoveAssignment(null)}
        onConfirm={() => {
          if (removeAssignment) void deleteAssignment(removeAssignment);
        }}
      />
      <ConfirmDialog
        visible={Boolean(removeEvent)}
        title="Delete Event"
        message="Delete this event?"
        confirmText="Delete"
        onClose={() => setRemoveEvent(null)}
        onConfirm={() => {
          if (removeEvent) void deleteEvent(removeEvent);
        }}
      />
      <ConfirmDialog
        visible={Boolean(removeManagerId)}
        title="Remove Staff Member"
        message="Remove this staff member from the program?"
        confirmText="Remove"
        onClose={() => setRemoveManagerId(null)}
        onConfirm={() => {
          if (removeManagerId) void removeManager(removeManagerId);
        }}
      />
      <ConfirmDialog
        visible={Boolean(removeFellowId)}
        title="Remove Fellow"
        message="Remove this Fellow from the program?"
        confirmText="Remove"
        onClose={() => setRemoveFellowId(null)}
        onConfirm={() => {
          if (removeFellowId) void removeFellow(removeFellowId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 40 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 16 },
  backText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.7, color: "#64748b" },
  headerRow: { flexDirection: "column", gap: 14, marginBottom: 20 },
  headerRowWide: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 16 },
  categoryText: { fontSize: 11.5, color: "#64748b" },
  programName: { fontSize: 25, fontWeight: "800", color: UI.text, letterSpacing: -0.4, lineHeight: 31 },
  programDescription: { fontSize: 13, color: "#475569", lineHeight: 20, marginTop: 7 },
  headerActions: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  headerActionsWide: { justifyContent: "flex-end", flexShrink: 0, maxWidth: "55%" },
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 24,
    rowGap: 8,
    marginBottom: 20,
  },
  statText: { fontSize: 11.5, fontWeight: "600", color: "#64748b" },
  statStrong: { color: UI.text, fontWeight: "800" },
  emptyInline: { fontSize: 12.5, color: "#64748b", fontStyle: "italic" },
  personChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  personAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  personName: { fontSize: 13.5, fontWeight: "700", color: UI.text },
  personEmail: { fontSize: 11.5, color: "#64748b", marginTop: 1 },
  personRole: {
    alignSelf: "flex-start",
    fontSize: 9,
    fontWeight: "800",
    color: UI.primary,
    backgroundColor: "#e6f2ef",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 3,
    overflow: "hidden",
    textTransform: "uppercase",
  },
});
