import { EmployeeEditForm } from "@/components/employee/EmployeeEditForm";
import { EmployeeHero } from "@/components/employee/EmployeeHero";
import { FellowAssignmentsSection } from "@/components/fellows/FellowAssignmentsSection";
import { FellowBasicDetailsView } from "@/components/fellows/FellowBasicDetailsView";
import { MonthlyPlanner } from "@/components/fellows/MonthlyPlanner";
import { LeaveSummaryPanel } from "@/components/leaves/LeaveSummaryPanel";
import { TeamCheckInSection } from "@/components/profile/TeamCheckInSection";
import { WebSelectField } from "@/components/ui/FormFields";
import { ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import {
  canEditEmployeeAssignments,
  canManageEmployeeExit,
  canViewEmployeeTeamCheckIn,
  extractEmployeeAssignments,
  shouldRedirectToFellow,
} from "@/lib/employeeProfile";
import { errorMessage } from "@/lib/format";
import { getEmployeeDetailTabs } from "@/lib/profileTabs";
import { normalizeRoleCode } from "@/lib/roles";
import { employeesApi, type EmployeeDetail, type EmployeeListUser } from "@/lib/services/employees";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const DEFAULT_TAB_SLUG = "personal-details";

/**
 * Employee profile, ported from aman_foundation/src/app/hr/[id]/page.js.
 * Tabs and their content are visibility-filtered exactly like the web page.
 */
export default function EmployeeDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; tab?: string }>();
  const employeeId = Array.isArray(params.id) ? params.id[0] : params.id;
  const requestedTab = typeof params.tab === "string" ? params.tab : undefined;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { can, user: currentUser } = useAuth();

  const isAdmin = normalizeRoleCode(currentUser?.roleName) === "ADMIN";
  const canManageExit = canManageEmployeeExit(currentUser?.roleName);
  const canWriteEmployees = can("employees", "WRITE");
  const canViewLeaves = can("leaves", "READ");
  const canViewFellows = can("education-fellows", "READ");
  const canWriteTasks = can("tasks", "WRITE") || isAdmin;

  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [managers, setManagers] = useState<EmployeeListUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tabSlug, setTabSlug] = useState(requestedTab || DEFAULT_TAB_SLUG);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (requestedTab) setTabSlug(requestedTab);
  }, [requestedTab]);

  const load = useCallback(
    async (silent = false) => {
      if (!employeeId) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await employeesApi.get(employeeId);
        if (!response.success || !response.data) {
          throw new Error("Employee not found.");
        }
        setEmployee(response.data);
      } catch (err) {
        setError(errorMessage(err, "Could not load employee details."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [employeeId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    employeesApi
      .list()
      .then((response) => {
        if (!cancelled && response.success) {
          setManagers((response.data || []).filter((entry) => entry.id !== employeeId));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin, employeeId]);

  const redirectToFellow = shouldRedirectToFellow(employee, canViewFellows);
  useEffect(() => {
    if (redirectToFellow && employee?.fellow?.id) {
      router.replace(`/fellow/${employee.fellow.id}` as never);
    }
  }, [redirectToFellow, employee?.fellow?.id, router]);

  const employeeTabs = useMemo(() => {
    const canViewTeamCheckIn = canViewEmployeeTeamCheckIn({
      employee,
      currentUserId: currentUser?.id,
      isAdmin,
    });
    return getEmployeeDetailTabs(employee?.role?.name).filter(
      (tab) =>
        (tab.slug !== "team-checkin" || canViewTeamCheckIn) &&
        (tab.slug !== "leave-details" || canViewLeaves),
    );
  }, [employee, currentUser?.id, isAdmin, canViewLeaves]);

  const activeTab =
    employeeTabs.find((tab) => tab.slug === tabSlug) ||
    employeeTabs.find((tab) => tab.slug === DEFAULT_TAB_SLUG) ||
    employeeTabs[0];

  const assignments = useMemo(() => extractEmployeeAssignments(employee), [employee]);
  const canEditAssignments = canEditEmployeeAssignments(
    isAdmin,
    employee?.role?.name,
  );

  const selectTab = (slug: string) => {
    setTabSlug(slug);
    router.setParams({ tab: slug } as never);
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.push("/hr_employee_management" as never);
  };

  const handleEmployeePatched = (updates: Partial<EmployeeDetail>) => {
    setEmployee((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  const handleSaved = (updates: Partial<EmployeeDetail>) => {
    handleEmployeePatched(updates);
    setEditing(false);
  };

  const backLink = (
    <TouchableOpacity activeOpacity={0.7} onPress={goBack} style={styles.backLink}>
      <MaterialIcons name="arrow-back" size={15} color="#64748b" />
      <Text style={styles.backLinkText}>BACK TO EMPLOYEES</Text>
    </TouchableOpacity>
  );

  if (loading && !employee) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          {backLink}
          <LoadingState label="Loading employee..." />
        </View>
      </View>
    );
  }

  if (!employee) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          {backLink}
          <ErrorNotice
            message={error || "Employee not found."}
            onRetry={() => void load()}
          />
        </View>
      </View>
    );
  }

  if (redirectToFellow) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ paddingHorizontal: 16 }}>
          {backLink}
          <LoadingState label="Opening fellow profile..." />
        </View>
      </View>
    );
  }

  const useTabPicker = width < 768;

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
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            colors={[UI.primary]}
          />
        }
      >
        {backLink}

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        <EmployeeHero
          employee={employee}
          canWrite={canWriteEmployees}
          onEdit={() => setEditing(true)}
        />

        {useTabPicker ? (
          <WebSelectField
            label="Profile section"
            labelVariant="selector"
            value={activeTab?.slug || DEFAULT_TAB_SLUG}
            options={employeeTabs.map((tab) => ({ value: tab.slug, label: tab.label }))}
            onChange={selectTab}
            placeholder="Select section"
            searchable={false}
            presentation="sheet"
            containerStyle={{ marginBottom: 20 }}
          />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBar}
            style={styles.tabBarWrap}
          >
            {employeeTabs.map((tab) => {
              const active = activeTab?.slug === tab.slug;
              return (
                <TouchableOpacity
                  key={tab.slug}
                  activeOpacity={0.75}
                  onPress={() => selectTab(tab.slug)}
                  style={[styles.tabItem, active && styles.tabItemActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.tabContent}>
          {activeTab?.label === "Personal Details" ? (
            <FellowBasicDetailsView person={employee} />
          ) : null}

          {activeTab?.slug === "monthly-planner" ? (
            <MonthlyPlanner
              userId={employee.id}
              title="Monthly Planner"
              canEdit={canWriteTasks}
            />
          ) : null}

          {activeTab?.slug === "assignments" && employee.role?.name !== "ADMIN" ? (
            <FellowAssignmentsSection
              title="Assignments"
              userId={employee.id}
              schools={assignments.schools}
              centres={assignments.centres}
              programs={assignments.programs}
              canEdit={canEditAssignments}
              canEditLivelihoodPrograms={canEditAssignments}
              onChanged={() => void load(true)}
            />
          ) : null}

          {activeTab?.slug === "leave-details" ? (
            <LeaveSummaryPanel userId={employee.id} />
          ) : null}

          {activeTab?.slug === "team-checkin" ? (
            <TeamCheckInSection
              userId={employee.id}
              memberName={employee.name || ""}
              memberRole={employee.role}
              memberManagerId={employee.managerId || null}
            />
          ) : null}
        </View>
      </ScrollView>

      <EmployeeEditForm
        visible={editing}
        employee={employee}
        managers={managers}
        isAdmin={isAdmin}
        canManageExit={canManageExit}
        onClose={() => setEditing(false)}
        onSaved={handleSaved}
        onEmployeePatched={handleEmployeePatched}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { paddingHorizontal: 16 },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginBottom: 14,
    paddingVertical: 4,
  },
  backLinkText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: "#64748b",
  },
  tabBarWrap: { marginBottom: 20 },
  tabBar: {
    borderBottomWidth: 1,
    borderBottomColor: "#e7e8e9",
    gap: 4,
  },
  tabItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabItemActive: { borderBottomColor: "#006857" },
  tabText: { fontSize: 13, fontWeight: "500", color: "#3d4945" },
  tabTextActive: { fontWeight: "700", color: "#006857" },
  tabContent: { minWidth: 0 },
});
