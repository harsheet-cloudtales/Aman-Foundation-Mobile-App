import { AssessmentQuestionsTab } from "@/components/admin/AssessmentQuestionsTab";
import {
  UserDirectoryTab,
  type UserSortState,
} from "@/components/admin/UserDirectoryTab";
import { AdminButton, AdminSheet } from "@/components/admin/AdminUI";
import { ADMIN } from "@/components/admin/theme";
import { CreateUserModal } from "@/components/admin/CreateUserModal";
import { RoleFormModal } from "@/components/admin/RoleFormModal";
import { RolesTab } from "@/components/admin/RolesTab";
import { SurveyTemplatesTab } from "@/components/admin/SurveyTemplatesTab";
import { useAuth } from "@/lib/useAuth";
import { errorMessage } from "@/lib/format";
import { isAdminRole } from "@/lib/roles";
import { adminApi, type AdminRole, type AdminUser } from "@/lib/services/admin";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type AdminTab = "users" | "deactivated" | "approvals" | "roles" | "surveys" | "assessments";

const ADMIN_SECTIONS: { value: AdminTab; label: string; icon: string }[] = [
  { value: "users", label: "Active Users", icon: "group" },
  { value: "deactivated", label: "Deactivated", icon: "person-off" },
  { value: "approvals", label: "Approvals Queue", icon: "how-to-reg" },
  { value: "roles", label: "Role Switches", icon: "shield" },
  { value: "surveys", label: "Survey Templates", icon: "assignment" },
  { value: "assessments", label: "Assessment Questions", icon: "quiz" },
];

export default function AdminAccessControlScreen() {
  const { user: currentUser } = useAuth();
  const isAdmin = isAdminRole(currentUser?.roleName);

  const [tab, setTab] = useState<AdminTab>("users");
  const [sectionOpen, setSectionOpen] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [userSort, setUserSort] = useState<UserSortState>({ key: "name", dir: "asc" });
  const [createOpen, setCreateOpen] = useState(false);
  // undefined = closed, null = create, role = edit
  const [roleFormTarget, setRoleFormTarget] = useState<AdminRole | null | undefined>(
    undefined,
  );

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [userResponse, roleResponse] = await Promise.all([
        adminApi.users(),
        adminApi.roles(),
      ]);
      setUsers(userResponse.data || []);
      setRoles(roleResponse.data || []);
    } catch (err) {
      setError(errorMessage(err, "Could not load administration data."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const activeCount = users.filter((person) => person.status === "ACTIVE").length;
  const pendingCount = users.filter((person) => person.status === "PENDING").length;
  const activeSection =
    ADMIN_SECTIONS.find((section) => section.value === tab) || ADMIN_SECTIONS[0];

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    setSectionOpen(false);
  };

  const handleRoleSaved = (savedRole: AdminRole) => {
    if (!savedRole?.id) return;
    setRoles((prev) => {
      const exists = prev.some((role) => role.id === savedRole.id);
      return exists
        ? prev.map((role) => (role.id === savedRole.id ? savedRole : role))
        : [...prev, savedRole];
    });
    void load(true);
  };

  const handleRoleDeleted = (roleId: string) => {
    setRoles((prev) => prev.filter((role) => role.id !== roleId));
    void load(true);
  };

  if (!isAdmin) {
    return (
      <View style={styles.deniedRoot}>
        <View style={styles.deniedIcon}>
          <MaterialIcons name="shield" size={34} color={ADMIN.rose} />
        </View>
        <Text style={styles.deniedTitle}>Access Denied</Text>
        <Text style={styles.deniedText}>
          Administrator authorization is required to access this system.
        </Text>
      </View>
    );
  }

  return (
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
          colors={[ADMIN.mint]}
          tintColor={ADMIN.mint}
          progressBackgroundColor={ADMIN.elevated}
        />
      }
    >
      <View style={styles.headerTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Admin Portal</Text>
          <Text style={styles.subtitle}>
            Dynamic access parameters &amp; user authorization dashboard
          </Text>
        </View>
      </View>

      <View style={styles.headerActions}>
        {tab === "roles" ? (
          <AdminButton
            title="Add Role"
            icon="add"
            compact
            onPress={() => setRoleFormTarget(null)}
          />
        ) : tab === "surveys" ? null : (
          <AdminButton
            title="Create User"
            icon="person-add"
            compact
            onPress={() => setCreateOpen(true)}
          />
        )}

        <View style={styles.activeChip}>
          <MaterialIcons name="group" size={14} color={ADMIN.mint} />
          <Text style={styles.activeChipText}>{activeCount} Active</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => selectTab("approvals")}
          style={[styles.pendingChip, tab === "approvals" && styles.pendingChipActive]}
        >
          <Text
            style={[
              styles.pendingChipText,
              tab === "approvals" && { color: ADMIN.amber },
            ]}
          >
            Pending Approvals
          </Text>
          <MaterialIcons
            name="arrow-forward"
            size={14}
            color={tab === "approvals" ? ADMIN.amber : ADMIN.textSoft}
          />
          {pendingCount > 0 ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>{pendingCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionPickerLabel}>Admin section</Text>
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.sectionPicker}
        onPress={() => setSectionOpen(true)}
      >
        <MaterialIcons
          name={activeSection.icon as never}
          size={17}
          color={ADMIN.muted}
        />
        <Text style={styles.sectionPickerText}>{activeSection.label}</Text>
        <MaterialIcons name="expand-more" size={21} color={ADMIN.muted} />
      </TouchableOpacity>

      {tab === "roles" ? (
        <RolesTab
          roles={roles}
          loading={loading}
          error={error}
          onRetry={() => void load()}
          onEditRole={(role) => setRoleFormTarget(role)}
          onRoleDeleted={handleRoleDeleted}
          onReload={load}
        />
      ) : tab === "surveys" ? (
        <SurveyTemplatesTab />
      ) : tab === "assessments" ? (
        <AssessmentQuestionsTab />
      ) : (
        <UserDirectoryTab
          key={tab}
          mode={
            tab === "users"
              ? "active"
              : tab === "deactivated"
                ? "deactivated"
                : "approvals"
          }
          users={users}
          roles={roles}
          currentUserId={currentUser?.id}
          loading={loading}
          error={error}
          search={search}
          onSearchChange={setSearch}
          sort={userSort}
          onSortChange={setUserSort}
          onRetry={() => void load()}
          onLocalPatch={(userId, patch) =>
            setUsers((prev) =>
              prev.map((person) =>
                person.id === userId ? { ...person, ...patch } : person,
              ),
            )
          }
          onLocalRemove={(userId) =>
            setUsers((prev) => prev.filter((person) => person.id !== userId))
          }
          onReload={load}
        />
      )}

      <AdminSheet
        visible={sectionOpen}
        title="Admin section"
        onClose={() => setSectionOpen(false)}
      >
        {ADMIN_SECTIONS.map((section) => {
          const active = section.value === tab;
          return (
            <TouchableOpacity
              key={section.value}
              style={styles.sectionOption}
              onPress={() => selectTab(section.value)}
            >
              <View style={styles.sectionOptionIcon}>
                <MaterialIcons
                  name={section.icon as never}
                  size={18}
                  color={active ? ADMIN.mint : ADMIN.muted}
                />
              </View>
              <Text
                style={[
                  styles.sectionOptionText,
                  active && { color: ADMIN.mint, fontWeight: "800" },
                ]}
              >
                {section.label}
              </Text>
              {active ? (
                <MaterialIcons name="check" size={19} color={ADMIN.mint} />
              ) : null}
            </TouchableOpacity>
          );
        })}
      </AdminSheet>

      <CreateUserModal
        visible={createOpen}
        roles={roles}
        users={users}
        onClose={() => setCreateOpen(false)}
        onCreated={(newUser) => {
          setUsers((prev) => [newUser, ...prev]);
          void load(true);
        }}
      />

      <RoleFormModal
        visible={roleFormTarget !== undefined}
        role={roleFormTarget ?? null}
        onClose={() => setRoleFormTarget(undefined)}
        onSaved={handleRoleSaved}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ADMIN.bg },
  content: { padding: 16, paddingBottom: 34 },
  headerTop: { flexDirection: "row", alignItems: "flex-start" },
  title: { color: ADMIN.text, fontSize: 25, fontWeight: "900", letterSpacing: -0.4 },
  subtitle: {
    color: ADMIN.mint,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    lineHeight: 15,
    marginTop: 7,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 16,
    marginBottom: 18,
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(4,120,87,0.20)",
    backgroundColor: "rgba(4,120,87,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  activeChipText: { color: ADMIN.mint, fontSize: 10.5, fontWeight: "800" },
  pendingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.surface,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pendingChipActive: {
    borderColor: "rgba(180,83,9,0.25)",
    backgroundColor: "rgba(180,83,9,0.08)",
  },
  pendingChipText: { color: ADMIN.textSoft, fontSize: 10.5, fontWeight: "800" },
  pendingBadge: {
    position: "absolute",
    top: -7,
    right: -7,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#ef4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  pendingBadgeText: { color: "#fff", fontSize: 8.5, fontWeight: "900" },
  sectionPickerLabel: {
    color: ADMIN.muted,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 7,
  },
  sectionPicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    backgroundColor: ADMIN.card,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  sectionPickerText: { flex: 1, color: ADMIN.text, fontSize: 13, fontWeight: "800" },
  sectionOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  sectionOptionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ADMIN.surfaceMuted,
  },
  sectionOptionText: { flex: 1, color: ADMIN.textSoft, fontSize: 13.5, fontWeight: "600" },
  deniedRoot: {
    flex: 1,
    backgroundColor: ADMIN.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  deniedIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(190,18,60,0.08)",
    borderWidth: 1,
    borderColor: "rgba(190,18,60,0.18)",
    marginBottom: 16,
  },
  deniedTitle: {
    color: ADMIN.rose,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  deniedText: {
    color: ADMIN.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 7,
    textAlign: "center",
  },
});
