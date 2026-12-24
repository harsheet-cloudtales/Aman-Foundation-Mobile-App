import { FellowAssignmentsSection } from "@/components/fellows/FellowAssignmentsSection";
import { FellowBasicDetailsView } from "@/components/fellows/FellowBasicDetailsView";
import { FellowDebriefSection } from "@/components/fellows/FellowDebriefSection";
import { FellowHero } from "@/components/fellows/FellowHero";
import { FellowLdjcSection } from "@/components/fellows/FellowLdjcSection";
import { FellowSurveysSection } from "@/components/fellows/FellowSurveysSection";
import { IndividualFeedbackSection } from "@/components/fellows/IndividualFeedbackSection";
import { MonthlyPlanner } from "@/components/fellows/MonthlyPlanner";
import { PersonalDetailsForm } from "@/components/fellows/PersonalDetailsForm";
import { LeaveSummaryPanel } from "@/components/leaves/LeaveSummaryPanel";
import { WebSelectField } from "@/components/ui/FormFields";
import { ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { buildPersonDetails } from "@/lib/fellows";
import { errorMessage } from "@/lib/format";
import { getManagerCandidates } from "@/lib/roleHierarchy";
import { ASSIGNMENT_ROLES, isProgramStaffRole } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TABS = [
  { label: "Personal Details", value: "personal-details" },
  { label: "Monthly Planner", value: "monthly-planner" },
  { label: "Assignments", value: "assignments" },
  { label: "LDJC", value: "ldjc" },
  { label: "Observational Debrief Conversation", value: "observational-debrief" },
  { label: "Engagement Survey", value: "engagement-survey" },
  { label: "Post Fellowship Survey", value: "post-fellowship-survey" },
  { label: "Individual Feedback Tracking", value: "individual-feedback" },
  { label: "Leave Details", value: "leave-details" },
];
export default function FellowDetailScreen() {
  const { id, tab: requestedTabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, can, token } = useAuth();
  const role = String(user?.roleName || "").toUpperCase();
  const isAdmin = role === "ADMIN";
  const canViewLeaves = can("leaves", "READ");
  const canWriteFellows = can("education-fellows", "WRITE");
  const canReadEmployees = can("employees", "READ");

  const [record, setRecord] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(() =>
    requestedTabParam && TABS.some((entry) => entry.value === requestedTabParam)
      ? String(requestedTabParam)
      : "personal-details",
  );

  const [showPersonalDetailsForm, setShowPersonalDetailsForm] = useState(false);
  const [managers, setManagers] = useState<any[]>([]);

  const activeTab = tab === "leave-details" && !canViewLeaves ? "personal-details" : tab;

  useEffect(() => {
    if (requestedTabParam && TABS.some((entry) => entry.value === requestedTabParam)) {
      setTab(String(requestedTabParam));
    }
  }, [requestedTabParam]);

  useEffect(() => {
    if (role === "FELLOW") {
      router.replace("/profile" as never);
    }
  }, [role, router]);

  const load = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data: Record<string, any> }>(`/api/fellows/${id}`);
      setRecord(response.data);
    } catch (err) {
      setError(errorMessage(err, "Could not load fellow profile."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!token) return;
    if (!(role === "ADMIN" || role === "HR" || canReadEmployees)) return;
    let cancelled = false;
    api.get<{ success: boolean; data: any[] }>("/api/users")
      .then((response) => {
        if (!cancelled && response?.success) setManagers(response.data || []);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, role, canReadEmployees]);

  const personDetails = useMemo(() => buildPersonDetails(record), [record]);
  const managerOptions = useMemo(
    () =>
      getManagerCandidates(managers, personDetails?.role?.name || personDetails?.role, {
        excludeUserId: personDetails?.id,
      }),
    [managers, personDetails?.role, personDetails?.id],
  );

  const canEditPersonalDetails =
    role === "ADMIN" ||
    role === "HR" ||
    (isProgramStaffRole(role) && canWriteFellows) ||
    (canWriteFellows && personDetails?.managerId === user?.id);
  const canEditAssignments =
    role === "ADMIN" || (ASSIGNMENT_ROLES.includes(role) && canWriteFellows);
  const canEditLivelihoodPrograms = role === "ADMIN";
  const fallbackLdjcAccess =
    role === "ADMIN" ||
    personDetails?.managerId === user?.id ||
    isProgramStaffRole(role);
  const canManageLdjc =
    canWriteFellows &&
    (record?.ldjcAccess
      ? Boolean(record.ldjcAccess.canContribute)
      : fallbackLdjcAccess);
  const canFinalizeLdjc =
    canWriteFellows &&
    (record?.ldjcAccess
      ? Boolean(record.ldjcAccess.canFinalize)
      : fallbackLdjcAccess);
  const canAddDebrief = role === "ADMIN" || isProgramStaffRole(role);
  const canManageFeedback = role === "ADMIN" || isProgramStaffRole(role);

  const handlePersonalDetailsSaved = async (payload: Record<string, any>) => {
    const fellowId = record?.id || id;
    const response = await api.patch<{ success: boolean; data: Record<string, any> }>(`/api/fellows/${fellowId}`, payload);
    if (!response.success || !response.data) {
      throw new Error("Failed to update personal details");
    }
    setRecord((prev) =>
      prev
        ? {
            ...prev,
            ...response.data,
            ldjcRecords: prev.ldjcRecords ?? response.data.ldjcRecords,
            ldjcAccess: response.data.ldjcAccess ?? prev.ldjcAccess,
          }
        : response.data,
    );
    setShowPersonalDetailsForm(false);
    toast.success("Personal details updated successfully");
  };

  const handleAvatarUpdated = (url: string) => {
    setRecord((prev) =>
      prev
        ? { ...prev, avatar: url, user: { ...(prev.user || {}), avatar: url } }
        : prev,
    );
  };

  const handleLdjcSaved = (updatedLdjc: any) => {
    setRecord((prev) => {
      if (!prev) return prev;
      const list = Array.isArray(prev.ldjcRecords) ? prev.ldjcRecords : [];
      const idx = list.findIndex((sheet: any) => sheet.id === updatedLdjc.id);
      const next =
        idx >= 0
          ? list.map((sheet: any, index: number) => (index === idx ? updatedLdjc : sheet))
          : [updatedLdjc, ...list];
      return { ...prev, ldjcRecords: next };
    });
  };

  const handleLdjcDeleted = (ldjcId: string) => {
    setRecord((prev) =>
      prev
        ? {
            ...prev,
            ldjcRecords: (Array.isArray(prev.ldjcRecords) ? prev.ldjcRecords : []).filter(
              (sheet: any) => sheet.id !== ldjcId,
            ),
          }
        : prev,
    );
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.push("/education_fellows_module" as never);
  };

  const backLink = (
    <TouchableOpacity activeOpacity={0.7} onPress={goBack} style={styles.backLink}>
      <MaterialIcons name="arrow-back" size={15} color="#64748b" />
      <Text style={styles.backLinkText}>Back to Fellows</Text>
    </TouchableOpacity>
  );

  if (loading && !record) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          {backLink}
          <LoadingState label="Loading fellow profile..." />
        </View>
      </View>
    );
  }
  if (!record) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          {backLink}
          <ErrorNotice message={error || "Fellow not found."} onRetry={() => void load()} />
        </View>
      </View>
    );
  }
  if (role === "FELLOW") {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          <LoadingState label="Redirecting..." />
        </View>
      </View>
    );
  }

  const visibleTabs = TABS.filter((entry) => entry.value !== "leave-details" || canViewLeaves);

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 12) + 4,
            paddingBottom: Math.max(insets.bottom, 24) + 40,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void load(true); }}
            colors={[UI.primary]}
          />
        }
      >
        {backLink}

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        <FellowHero fellow={record} personDetails={personDetails} />

        <WebSelectField
          label="Profile section"
          labelVariant="selector"
          value={activeTab}
          options={visibleTabs.map((entry) => ({ value: entry.value, label: entry.label }))}
          onChange={(value) => setTab(value)}
          placeholder="Select section"
          searchable={false}
          presentation="sheet"
          containerStyle={{ marginBottom: 24 }}
        />

        {activeTab === "personal-details" ? (
          <View>
            {canEditPersonalDetails ? (
              <View style={styles.actionsTop}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.editButton}
                  onPress={() => setShowPersonalDetailsForm(true)}
                >
                  <MaterialIcons name="edit" size={16} color="#ffffff" />
                  <Text style={styles.editButtonText}>Edit Profile Info</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <FellowBasicDetailsView person={personDetails} />
          </View>
        ) : null}

        {activeTab === "assignments" ? (
          <FellowAssignmentsSection
            title="Assignments"
            isFellow
            fellowId={record.id || String(id)}
            userId={record.userId}
            schools={(record.schools || []).map((entry: any) => entry?.school).filter(Boolean)}
            centres={(record.afterSchoolCentres || []).map((entry: any) => entry?.centre).filter(Boolean)}
            programs={(record.livelihoodPrograms || []).map((entry: any) => entry?.program).filter(Boolean)}
            canEdit={canEditAssignments}
            canEditLivelihoodPrograms={canEditLivelihoodPrograms}
            onChanged={() => void load(true)}
          />
        ) : null}

        {activeTab === "monthly-planner" ? <MonthlyPlanner fellowId={String(id)} /> : null}

        {activeTab === "ldjc" ? (
          <FellowLdjcSection
            fellowId={record.id || String(id)}
            records={Array.isArray(record.ldjcRecords) ? record.ldjcRecords : []}
            canManage={canManageLdjc}
            canFinalize={canFinalizeLdjc}
            canDelete={isAdmin}
            onSaved={handleLdjcSaved}
            onDeleted={handleLdjcDeleted}
          />
        ) : null}

        {activeTab === "observational-debrief" ? (
          <FellowDebriefSection
            fellowId={record.id || String(id)}
            canAdd={canAddDebrief}
            canDelete={isAdmin}
          />
        ) : null}

        {activeTab === "engagement-survey" ? (
          <FellowSurveysSection
            kind="ENGAGEMENT"
            variant="detail"
            fellowId={record.id || String(id)}
            fellowName={record.name || personDetails?.name}
            canDelete={isAdmin}
          />
        ) : null}

        {activeTab === "post-fellowship-survey" ? (
          <FellowSurveysSection
            kind="POST_FELLOWSHIP"
            variant="detail"
            fellowId={record.id || String(id)}
            fellowName={record.name || personDetails?.name}
            canDelete={isAdmin}
          />
        ) : null}

        {activeTab === "individual-feedback" ? (
          <IndividualFeedbackSection
            fellowId={record.id || String(id)}
            canManage={canManageFeedback}
          />
        ) : null}

        {activeTab === "leave-details" ? (
          <LeaveSummaryPanel userId={record.userId || personDetails?.id || null} />
        ) : null}
      </ScrollView>

      {showPersonalDetailsForm && canEditPersonalDetails ? (
        <PersonalDetailsForm
          visible
          person={personDetails}
          managerOptions={managerOptions}
          avatarUploadUrl={record.userId ? `/api/users/${record.userId}/avatar` : null}
          onClose={() => setShowPersonalDetailsForm(false)}
          onSubmit={handlePersonalDetailsSaved}
          onAvatarUpdated={handleAvatarUpdated}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { paddingHorizontal: 16 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16, alignSelf: "flex-start" },
  backLinkText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: "#64748b",
  },
  actionsTop: { alignItems: "flex-end", marginBottom: 16 },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: UI.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  editButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
});
