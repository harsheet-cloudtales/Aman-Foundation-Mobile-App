import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { PERMISSION_GROUPS_WITH_PAGES } from "@/lib/permissionCatalog";
import { adminApi, type AdminUser, type Permission } from "@/lib/services/admin";
import { useAuth } from "@/lib/useAuth";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminLoading,
  AdminNotice,
  AdminSheet,
  AdminSwitch,
} from "./AdminUI";

type OverrideValue = "inherit" | "allow" | "deny";

export function UserPermissionsModal({
  user,
  onClose,
}: {
  user: AdminUser | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const { user: currentUser, refreshPermissions } = useAuth();
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [rolePermIds, setRolePermIds] = useState<Set<string>>(new Set());
  const [localState, setLocalState] = useState<Record<string, OverrideValue>>({});
  const [initialState, setInitialState] = useState<Record<string, OverrideValue>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (target: AdminUser) => {
    setLoading(true);
    setError(null);
    setAllPermissions([]);
    setRolePermIds(new Set());
    setLocalState({});
    setInitialState({});
    try {
      const roleId = target.roleId || target.role?.id || "";
      const rolePermissionsRequest: Promise<{ data?: Permission[] }> = roleId
        ? adminApi.rolePermissions(roleId)
        : Promise.resolve({ data: [] });
      const [permsRes, userPermsRes, rolePermsRes] = await Promise.all([
        adminApi.permissions(),
        adminApi.userPermissions(target.id),
        rolePermissionsRequest,
      ]);

      const perms = permsRes.data || [];
      const rolePerms = rolePermsRes.data || [];
      const overrides = userPermsRes.data || [];

      setAllPermissions(perms);
      setRolePermIds(new Set(rolePerms.map((permission) => permission.id)));

      const overrideMap: Record<string, OverrideValue> = {};
      overrides.forEach((override) => {
        overrideMap[override.permissionId] = override.type === "GRANT" ? "allow" : "deny";
      });
      const next: Record<string, OverrideValue> = {};
      perms.forEach((permission) => {
        next[permission.id] = overrideMap[permission.id] || "inherit";
      });
      setLocalState(next);
      setInitialState(next);
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch permissions"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    setQuery("");
    void load(user);
    // Only react to a different target user opening the modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const permsByPage = useMemo(() => {
    const map: Record<string, Record<string, Permission>> = {};
    allPermissions.forEach((permission) => {
      if (!map[permission.page]) map[permission.page] = {};
      map[permission.page][permission.action] = permission;
    });
    return map;
  }, [allPermissions]);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return PERMISSION_GROUPS_WITH_PAGES.map((group) => ({
      ...group,
      pages: group.pages.filter((page) => {
        if (!permsByPage[page.key]) return false;
        if (!needle) return true;
        return (
          page.label.toLowerCase().includes(needle) ||
          group.label.toLowerCase().includes(needle)
        );
      }),
    })).filter((group) => group.pages.length > 0);
  }, [permsByPage, query]);

  const visibleCount = useMemo(
    () => groups.reduce((total, group) => total + group.pages.length, 0),
    [groups],
  );

  const roleAllows = (permission: Permission) => {
    if (rolePermIds.has(permission.id)) return true;
    if (permission.action === "READ") {
      const writePerm = allPermissions.find(
        (candidate) => candidate.page === permission.page && candidate.action === "WRITE",
      );
      return Boolean(writePerm && rolePermIds.has(writePerm.id));
    }
    return false;
  };

  const handleChange = (permissionId: string, value: OverrideValue) => {
    const permission = allPermissions.find((candidate) => candidate.id === permissionId);
    setLocalState((prev) => {
      const next = { ...prev, [permissionId]: value };
      // Keep READ/WRITE relationships sensible when using the switches.
      if (permission?.action === "READ" && value === "deny") {
        const writePerm = allPermissions.find(
          (candidate) => candidate.page === permission.page && candidate.action === "WRITE",
        );
        if (writePerm) next[writePerm.id] = "deny";
      }
      if (permission?.action === "WRITE" && value === "allow") {
        const readPerm = allPermissions.find(
          (candidate) => candidate.page === permission.page && candidate.action === "READ",
        );
        if (readPerm) next[readPerm.id] = "allow";
      }
      return next;
    });
  };

  const resetPage = (permissions: Record<string, Permission>) => {
    setLocalState((prev) => {
      const next = { ...prev };
      Object.values(permissions).forEach((permission) => {
        next[permission.id] = "inherit";
      });
      return next;
    });
  };

  const resetGroup = (pageKeys: string[]) => {
    setLocalState((prev) => {
      const next = { ...prev };
      pageKeys.forEach((key) => {
        Object.values(permsByPage[key] || {}).forEach((permission) => {
          next[permission.id] = "inherit";
        });
      });
      return next;
    });
  };

  const resetAll = () => {
    setLocalState((prev) => {
      const next = { ...prev };
      allPermissions.forEach((permission) => {
        next[permission.id] = "inherit";
      });
      return next;
    });
  };

  const save = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      const requests: Promise<unknown>[] = [];
      allPermissions.forEach((permission) => {
        const next = localState[permission.id] || "inherit";
        const previous = initialState[permission.id] || "inherit";
        if (next === previous) return;
        if (next === "inherit") {
          requests.push(adminApi.removeUserPermission(user.id, permission.id));
        } else {
          requests.push(
            adminApi.setUserPermission(
              user.id,
              permission.id,
              next === "allow" ? "GRANT" : "DENY",
            ),
          );
        }
      });
      const results = await Promise.allSettled(requests);
      if (results.some((result) => result.status === "rejected")) {
        throw new Error("Some permission changes could not be saved");
      }
      if (currentUser?.id === user.id) {
        await refreshPermissions();
      }
      toast.success("Permission overrides saved successfully!");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to save permissions"));
    } finally {
      setSaving(false);
    }
  };

  const renderCell = (permission?: Permission) => {
    if (!permission) {
      return <Text style={styles.notAvailable}>—</Text>;
    }
    const value = localState[permission.id] || "inherit";
    const isOn = value === "allow" || (value === "inherit" && roleAllows(permission));
    return (
      <View style={styles.cell}>
        <AdminSwitch
          value={isOn}
          onChange={(next) => handleChange(permission.id, next ? "allow" : "deny")}
          label={`${permission.action} ${permission.page}`}
        />
        {value !== "inherit" ? (
          <TouchableOpacity onPress={() => handleChange(permission.id, "inherit")}>
            <Text style={styles.resetLink}>Reset</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <AdminSheet
      visible={Boolean(user)}
      title={user?.name || user?.username || "User"}
      subtitle="Custom Override Permissions"
      icon="shield"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Save Overrides"
            icon="save"
            onPress={save}
            loading={saving}
            disabled={loading}
            style={{ flex: 1.5 }}
          />
        </>
      }
    >
      {loading ? <AdminLoading label="Loading permissions..." /> : null}

      {!loading ? (
        <>
          {error ? (
            <AdminNotice
              message={error}
              onRetry={user ? () => void load(user) : undefined}
            />
          ) : null}

          <View style={styles.introRow}>
            <Text style={styles.introText}>
              Switches show the effective permission for each individual page. Changing a switch
              creates an explicit override; <Text style={styles.bold}>Reset</Text> returns that page
              to the role default. READ controls page access; WRITE controls create, edit, delete,
              approve and upload actions.
            </Text>
            <TouchableOpacity style={styles.resetAllButton} onPress={resetAll}>
              <MaterialIcons name="restart-alt" size={13} color={ADMIN.textSoft} />
              <Text style={styles.resetAllText}>Reset all to role</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <MaterialIcons name="search" size={16} color={ADMIN.dim} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search pages..."
              placeholderTextColor={ADMIN.dim}
              autoCorrect={false}
              style={styles.searchInput}
            />
          </View>

          {groups.map((group) => (
            <View key={group.id} style={{ marginBottom: 14 }}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <TouchableOpacity onPress={() => resetGroup(group.pages.map((page) => page.key))}>
                  <Text style={styles.groupReset}>Reset group</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.tableHead}>
                <Text style={[styles.th, { flex: 1, textAlign: "left" }]}>Page</Text>
                <Text style={[styles.th, styles.thCell]}>Read</Text>
                <Text style={[styles.th, styles.thCell]}>Write</Text>
                <Text style={[styles.th, { width: 74, textAlign: "center" }]}>Actions</Text>
              </View>

              {group.pages.map((page) => {
                const permissions = permsByPage[page.key] || {};
                return (
                  <View key={page.key} style={styles.pageRow}>
                    <Text style={styles.pageLabel}>{page.label}</Text>
                    {renderCell(permissions.READ)}
                    {renderCell(permissions.WRITE)}
                    <TouchableOpacity
                      style={styles.pageResetWrap}
                      onPress={() => resetPage(permissions)}
                    >
                      <Text style={styles.pageReset}>Reset page</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ))}

          {visibleCount === 0 ? (
            <Text style={styles.noResults}>No pages match your search.</Text>
          ) : null}
        </>
      ) : null}
    </AdminSheet>
  );
}

const styles = StyleSheet.create({
  introRow: { marginBottom: 12 },
  introText: { color: ADMIN.dim, fontSize: 11.5, lineHeight: 18 },
  bold: { color: ADMIN.textSoft, fontWeight: "800" },
  resetAllButton: {
    marginTop: 10,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  resetAllText: {
    color: ADMIN.textSoft,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    borderRadius: 11,
    backgroundColor: ADMIN.input,
    paddingHorizontal: 11,
    marginBottom: 12,
  },
  searchInput: { flex: 1, color: ADMIN.text, fontSize: 13, paddingVertical: 0 },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: ADMIN.surface,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  groupLabel: {
    color: ADMIN.textSoft,
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  groupReset: {
    color: ADMIN.dim,
    fontSize: 9,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  tableHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  th: {
    color: ADMIN.dim,
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  thCell: { width: 62, textAlign: "center" },
  pageRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  pageLabel: {
    flex: 1,
    color: ADMIN.text,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
    paddingRight: 4,
  },
  cell: { width: 62, alignItems: "center", justifyContent: "center", gap: 4 },
  resetLink: {
    color: ADMIN.dim,
    fontSize: 8,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  notAvailable: { width: 62, textAlign: "center", color: ADMIN.dim },
  pageResetWrap: { width: 74, alignItems: "center", justifyContent: "center" },
  pageReset: {
    color: ADMIN.dim,
    fontSize: 8.5,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    textAlign: "center",
  },
  noResults: { color: ADMIN.dim, fontSize: 12, textAlign: "center", paddingVertical: 24 },
});
