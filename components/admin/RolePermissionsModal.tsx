import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { PERMISSION_GROUPS_WITH_PAGES } from "@/lib/permissionCatalog";
import { formatRoleLabel } from "@/lib/roles";
import { adminApi, type AdminRole, type Permission } from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminLoading,
  AdminNotice,
  AdminPill,
  AdminSheet,
  AdminSwitch,
} from "./AdminUI";

interface PermissionState {
  hasPermission: boolean;
}

export function RolePermissionsModal({
  role,
  onClose,
}: {
  role: AdminRole | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [localState, setLocalState] = useState<Record<string, PermissionState>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (target: AdminRole) => {
    setLoading(true);
    setError(null);
    setAllPermissions([]);
    setLocalState({});
    try {
      const [permsRes, rolePermsRes] = await Promise.all([
        adminApi.permissions(),
        adminApi.rolePermissions(target.id),
      ]);
      const perms = permsRes.data || [];
      const rolePerms = rolePermsRes.data || [];
      const rolePermMap: Record<string, boolean> = {};
      rolePerms.forEach((permission) => {
        rolePermMap[permission.id] = true;
      });
      const next: Record<string, PermissionState> = {};
      perms.forEach((permission) => {
        next[permission.id] = { hasPermission: Boolean(rolePermMap[permission.id]) };
      });
      setAllPermissions(perms);
      setLocalState(next);
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch permissions"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!role) return;
    setQuery("");
    void load(role);
    // Only reload when a different role opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role?.id]);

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

  const allReadEnabled = useMemo(() => {
    const readPerms = allPermissions.filter((permission) => permission.action === "READ");
    if (readPerms.length === 0) return false;
    return readPerms.every((permission) => localState[permission.id]?.hasPermission === true);
  }, [allPermissions, localState]);

  const allWriteEnabled = useMemo(() => {
    const writePerms = allPermissions.filter((permission) => permission.action === "WRITE");
    if (writePerms.length === 0) return false;
    return writePerms.every((permission) => localState[permission.id]?.hasPermission === true);
  }, [allPermissions, localState]);

  const canWrite = (permissionId: string) => localState[permissionId]?.hasPermission === true;

  const handleToggle = (permissionId: string, action: string, currentValue: boolean) => {
    const permission = allPermissions.find((candidate) => candidate.id === permissionId);
    if (!permission) return;
    setLocalState((prev) => {
      const next = { ...prev };
      next[permissionId] = { hasPermission: !currentValue };
      if (action === "READ") {
        const writePerm = allPermissions.find(
          (candidate) => candidate.page === permission.page && candidate.action === "WRITE",
        );
        if (writePerm && !next[permissionId].hasPermission) {
          next[writePerm.id] = { hasPermission: false };
        }
      } else if (action === "WRITE") {
        const readPerm = allPermissions.find(
          (candidate) => candidate.page === permission.page && candidate.action === "READ",
        );
        if (readPerm) {
          next[readPerm.id] = { hasPermission: next[permissionId].hasPermission };
        }
      }
      return next;
    });
  };

  const handleToggleAllRead = () => {
    const nextValue = !allReadEnabled;
    setLocalState((prev) => {
      const next = { ...prev };
      allPermissions.forEach((permission) => {
        if (permission.action === "READ") {
          next[permission.id] = { hasPermission: nextValue };
        }
        if (permission.action === "WRITE" && !nextValue) {
          next[permission.id] = { hasPermission: false };
        }
      });
      return next;
    });
  };

  const handleToggleAllWrite = () => {
    const nextValue = !allWriteEnabled;
    setLocalState((prev) => {
      const next = { ...prev };
      allPermissions.forEach((permission) => {
        if (permission.action === "WRITE") {
          next[permission.id] = { hasPermission: nextValue };
        }
        if (permission.action === "READ" && nextValue) {
          next[permission.id] = { hasPermission: true };
        }
      });
      return next;
    });
  };

  const groupReadEnabled = (pageKeys: string[]) =>
    pageKeys.some((key) => permsByPage[key]?.READ) &&
    pageKeys.every((key) => {
      const permission = permsByPage[key]?.READ;
      return !permission || localState[permission.id]?.hasPermission === true;
    });

  const groupWriteEnabled = (pageKeys: string[]) =>
    pageKeys.some((key) => permsByPage[key]?.WRITE) &&
    pageKeys.every((key) => {
      const permission = permsByPage[key]?.WRITE;
      return !permission || localState[permission.id]?.hasPermission === true;
    });

  const handleToggleGroup = (pageKeys: string[], action: "READ" | "WRITE") => {
    const currentlyEnabled =
      action === "READ" ? groupReadEnabled(pageKeys) : groupWriteEnabled(pageKeys);
    const nextValue = !currentlyEnabled;
    setLocalState((prev) => {
      const next = { ...prev };
      pageKeys.forEach((key) => {
        const readPerm = permsByPage[key]?.READ;
        const writePerm = permsByPage[key]?.WRITE;
        if (action === "READ") {
          if (readPerm) next[readPerm.id] = { hasPermission: nextValue };
          if (!nextValue && writePerm) next[writePerm.id] = { hasPermission: false };
        } else {
          if (writePerm) next[writePerm.id] = { hasPermission: nextValue };
          if (nextValue && readPerm) next[readPerm.id] = { hasPermission: true };
        }
      });
      return next;
    });
  };

  const save = async () => {
    if (!role) return;
    setSaving(true);
    setError(null);
    try {
      const permissionIds = Object.entries(localState)
        .filter(([, state]) => state.hasPermission)
        .map(([permissionId]) => permissionId);
      await adminApi.saveRolePermissions(role.id, permissionIds);
      toast.success("Role permissions saved successfully!");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to save permissions"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={Boolean(role)}
      title={role ? formatRoleLabel(role) : "Role"}
      subtitle="Edit Role Permissions"
      icon="verified-user"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Save Changes"
            icon="save"
            onPress={save}
            loading={saving}
            disabled={loading}
            style={{ flex: 1.4 }}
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
              onRetry={role ? () => void load(role) : undefined}
            />
          ) : null}

          <Text style={styles.helper}>
            READ controls page access. WRITE controls create, edit, delete, approve and upload
            actions. A WRITE grant automatically includes READ.
          </Text>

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

          <View style={styles.tableHead}>
            <Text style={[styles.th, { flex: 1, textAlign: "left" }]}>Page</Text>
            <View style={styles.globalCell}>
              <Text style={styles.th}>Read</Text>
              <AdminSwitch
                value={allReadEnabled}
                onChange={handleToggleAllRead}
                label="Toggle READ for all pages"
              />
            </View>
            <View style={styles.globalCell}>
              <Text style={styles.th}>Write</Text>
              <AdminSwitch
                value={allWriteEnabled}
                onChange={handleToggleAllWrite}
                label="Toggle WRITE for all pages"
              />
            </View>
          </View>

          {groups.map((group) => {
            const pageKeys = group.pages.map((page) => page.key);
            const readOn = groupReadEnabled(pageKeys);
            const writeOn = groupWriteEnabled(pageKeys);
            return (
              <View key={group.id} style={{ marginBottom: 14 }}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupLabel}>{group.label}</Text>
                  <View style={styles.groupActions}>
                    <AdminPill
                      label="Read all"
                      tone="emerald"
                      active={readOn}
                      onPress={() => handleToggleGroup(pageKeys, "READ")}
                    />
                    <AdminPill
                      label="Write all"
                      tone="emerald"
                      active={writeOn}
                      onPress={() => handleToggleGroup(pageKeys, "WRITE")}
                    />
                  </View>
                </View>

                {group.pages.map((page) => {
                  const readPerm = permsByPage[page.key]?.READ;
                  const writePerm = permsByPage[page.key]?.WRITE;
                  const readOnPage = readPerm ? canWrite(readPerm.id) : false;
                  const writeOnPage = writePerm ? canWrite(writePerm.id) : false;
                  return (
                    <View key={page.key} style={styles.pageRow}>
                      <Text style={styles.pageLabel}>{page.label}</Text>
                      <View style={styles.cell}>
                        {readPerm ? (
                          <AdminSwitch
                            value={readOnPage}
                            onChange={() => handleToggle(readPerm.id, "READ", readOnPage)}
                            label={`READ ${page.label}`}
                          />
                        ) : null}
                      </View>
                      <View style={styles.cell}>
                        {writePerm ? (
                          <AdminSwitch
                            value={writeOnPage}
                            disabled={readPerm ? !readOnPage : false}
                            onChange={() => handleToggle(writePerm.id, "WRITE", writeOnPage)}
                            label={`WRITE ${page.label}`}
                          />
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            );
          })}

          {visibleCount === 0 ? (
            <Text style={styles.noResults}>No pages match your search.</Text>
          ) : null}
        </>
      ) : null}
    </AdminSheet>
  );
}

const styles = StyleSheet.create({
  helper: { color: ADMIN.dim, fontSize: 11.5, lineHeight: 18, marginBottom: 12 },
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
  tableHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: ADMIN.divider,
    marginBottom: 4,
  },
  th: {
    color: ADMIN.dim,
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  globalCell: { width: 62, alignItems: "center", gap: 5 },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 6,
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
  groupActions: { flexDirection: "row", gap: 6 },
  pageRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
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
  cell: { width: 62, alignItems: "center", justifyContent: "center" },
  noResults: { color: ADMIN.dim, fontSize: 12, textAlign: "center", paddingVertical: 24 },
});
