import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import {
  adminApi,
  type AdminRole,
  type AdminUser,
  type DashboardConfig,
  type DashboardSectionOption,
  type UserDashboardOptions,
} from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminCheckBox,
  AdminLoading,
  AdminNotice,
  AdminSheet,
} from "./AdminUI";

const KPI_GROUPS = [
  { id: "education", title: "Education Hub KPIs" },
  { id: "livelihood", title: "Livelihood Hub KPIs" },
];

const EMPTY_OPTIONS: UserDashboardOptions = {
  kpis: [],
  sections: [],
  defaults: {},
  config: null,
};

export function DashboardConfigModal({
  user = null,
  role = null,
  onClose,
}: {
  user?: AdminUser | null;
  role?: AdminRole | null;
  onClose: () => void;
}) {
  const scope = role ? "role" : "user";
  const entityId = role?.id || user?.id || "";
  const [options, setOptions] = useState<UserDashboardOptions>(EMPTY_OPTIONS);
  const [kpiKeys, setKpiKeys] = useState<string[]>([]);
  const [linkKeys, setLinkKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entityId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOptions(EMPTY_OPTIONS);
    setKpiKeys([]);
    setLinkKeys([]);

    const request =
      scope === "role"
        ? adminApi.roleDashboardOptions(entityId)
        : adminApi.userDashboardOptions(entityId);
    request
      .then((response) => {
        if (cancelled) return;
        const data: UserDashboardOptions = response.data || EMPTY_OPTIONS;
        setOptions(data);

        const knownKpiKeys = (data.kpis || []).map((kpi) => kpi.key);
        const knownLinkKeys = (data.sections || []).flatMap((section) =>
          (section.links || []).map((link) => link.key),
        );
        const allowedKpiKeys = (data.kpis || [])
          .filter((kpi) => kpi.allowed !== false)
          .map((kpi) => kpi.key);
        const allowedLinkKeys = (data.sections || []).flatMap((section) =>
          (section.links || [])
            .filter((link) => link.allowed !== false)
            .map((link) => link.key),
        );

        const saved = data.config;
        // Saved selections persist exactly as chosen. Without a saved config,
        // start from the role defaults and leave unavailable items unmarked.
        const desiredKpiKeys =
          saved && Array.isArray(saved.kpiKeys)
            ? saved.kpiKeys.filter((key) => knownKpiKeys.includes(key))
            : (data.defaults?.kpiKeys || []).filter((key) => allowedKpiKeys.includes(key));
        const desiredLinkKeys =
          saved && Array.isArray(saved.linkKeys)
            ? saved.linkKeys.filter((key) => knownLinkKeys.includes(key))
            : (data.defaults?.linkKeys || []).filter((key) => allowedLinkKeys.includes(key));

        setKpiKeys(desiredKpiKeys);
        setLinkKeys(desiredLinkKeys);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load dashboard settings"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entityId, scope]);

  const kpiGroups = useMemo(() => {
    const knownGroupIds = new Set(KPI_GROUPS.map((group) => group.id));
    const groups = KPI_GROUPS.map((group) => ({
      ...group,
      kpis: (options.kpis || []).filter((kpi) => kpi.group === group.id),
    }));
    const ungrouped = (options.kpis || []).filter(
      (kpi) => !knownGroupIds.has(kpi.group || ""),
    );
    return [
      ...groups,
      ...(ungrouped.length ? [{ id: "other", title: "Other KPIs", kpis: ungrouped }] : []),
    ].filter((group) => group.kpis.length > 0);
  }, [options.kpis]);

  const hasItems =
    (options.kpis || []).length > 0 || (options.sections || []).length > 0;

  const toggleKpi = (key: string) => {
    setKpiKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const toggleKpiGroup = (keys: string[], selectAll: boolean) => {
    if (!keys.length) return;
    setKpiKeys((prev) =>
      selectAll ? [...new Set([...prev, ...keys])] : prev.filter((key) => !keys.includes(key)),
    );
  };

  const toggleLink = (key: string) => {
    setLinkKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const toggleSection = (section: DashboardSectionOption) => {
    const keys = (section.links || []).map((link) => link.key);
    if (!keys.length) return;
    const allSelected = keys.every((key) => linkKeys.includes(key));
    setLinkKeys((prev) =>
      allSelected
        ? prev.filter((key) => !keys.includes(key))
        : [...new Set([...prev, ...keys])],
    );
  };

  const save = async () => {
    if (!entityId) return;
    setSaving(true);
    setError(null);
    try {
      const config: DashboardConfig = { kpiKeys, linkKeys };
      if (scope === "role") await adminApi.saveRoleDashboard(entityId, config);
      else await adminApi.saveUserDashboard(entityId, config);
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to save dashboard settings"));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!entityId) return;
    setSaving(true);
    setError(null);
    try {
      if (scope === "role") await adminApi.resetRoleDashboard(entityId);
      else await adminApi.resetUserDashboard(entityId);
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to reset dashboard settings"));
    } finally {
      setSaving(false);
    }
  };

  const displayName = role
    ? formatRoleLabel(role)
    : user?.name || user?.username || "this user";

  return (
    <AdminSheet
      visible={Boolean(entityId)}
      title={`Dashboard for ${displayName}`}
      subtitle="Checked KPIs appear on the matching hub page (Education or Livelihood). Checked quick links appear on the dashboard."
      icon="dashboard"
      onClose={onClose}
      footer={
        <>
          <AdminButton
            title="Reset to default"
            icon="restart-alt"
            variant="ghost"
            onPress={reset}
            disabled={saving || loading}
            style={{ flex: 1.2, paddingHorizontal: 4 }}
          />
          <AdminButton
            title="Cancel"
            variant="secondary"
            onPress={onClose}
            disabled={saving}
            style={{ flex: 0.8 }}
          />
          <AdminButton
            title="Save"
            onPress={save}
            loading={saving}
            disabled={loading || !hasItems}
            style={{ flex: 0.8 }}
          />
        </>
      }
    >
      {loading ? <AdminLoading label="Loading dashboard settings..." /> : null}

      {!loading ? (
        <>
          {error ? <AdminNotice message={error} /> : null}

          {!hasItems ? (
            <View style={styles.nothing}>
              <Text style={styles.nothingTitle}>Nothing to configure</Text>
              <Text style={styles.nothingText}>
                This {scope} does not have access to any hub KPIs or quick links yet.
              </Text>
            </View>
          ) : (
            <>
              {(options.kpis || []).length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Hub KPIs</Text>
                  {kpiGroups.map((group) => {
                    const keys = group.kpis.map((kpi) => kpi.key);
                    return (
                      <View key={group.id} style={styles.groupCard}>
                        <View style={styles.groupTop}>
                          <Text style={styles.groupTitle}>{group.title}</Text>
                          <View style={styles.groupActions}>
                            <TouchableOpacity onPress={() => toggleKpiGroup(keys, true)}>
                              <Text style={styles.linkPrimary}>All</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => toggleKpiGroup(keys, false)}>
                              <Text style={styles.linkMuted}>None</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={styles.grid}>
                          {group.kpis.map((kpi) => (
                            <View key={kpi.key} style={styles.gridItem}>
                              <AdminCheckBox
                                checked={kpiKeys.includes(kpi.key)}
                                onPress={() => toggleKpi(kpi.key)}
                                label={kpi.label}
                              />
                            </View>
                          ))}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {(options.sections || []).length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Quick Links</Text>
                  {(options.sections || []).map((section) => {
                    const links = section.links || [];
                    const allSelected =
                      links.length > 0 && links.every((link) => linkKeys.includes(link.key));
                    return (
                      <View key={section.id} style={styles.groupCard}>
                        <View style={styles.groupTop}>
                          <Text style={styles.groupTitle}>{section.title}</Text>
                          {links.length > 0 ? (
                            <TouchableOpacity onPress={() => toggleSection(section)}>
                              <Text style={styles.linkPrimary}>
                                {allSelected ? "Clear" : "Select all"}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                        <View style={styles.grid}>
                          {links.map((link) => (
                            <View key={link.key} style={styles.gridItem}>
                              <AdminCheckBox
                                checked={linkKeys.includes(link.key)}
                                onPress={() => toggleLink(link.key)}
                                label={link.label}
                              />
                            </View>
                          ))}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <Text style={styles.helper}>
                Role settings apply to everyone with that role. User settings override the role
                settings. Resetting a user returns them to the role defaults.
              </Text>
            </>
          )}
        </>
      ) : null}
    </AdminSheet>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  sectionTitle: {
    color: ADMIN.muted,
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  groupCard: {
    borderRadius: 15,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    padding: 11,
    marginBottom: 10,
  },
  groupTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  groupTitle: { flex: 1, color: ADMIN.text, fontSize: 12, fontWeight: "800" },
  groupActions: { flexDirection: "row", gap: 12 },
  linkPrimary: { color: ADMIN.mint, fontSize: 10, fontWeight: "800" },
  linkMuted: { color: ADMIN.dim, fontSize: 10, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  gridItem: { width: "48.6%" },
  nothing: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: ADMIN.borderStrong,
    padding: 22,
    alignItems: "center",
  },
  nothingTitle: { color: ADMIN.textSoft, fontSize: 13, fontWeight: "800" },
  nothingText: {
    color: ADMIN.dim,
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 4,
  },
  helper: { color: ADMIN.dim, fontSize: 10.5, lineHeight: 17 },
});
