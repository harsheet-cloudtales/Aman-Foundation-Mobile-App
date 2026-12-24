import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import { currentSession } from "@/lib/education/assessmentOptions";
import type { InstitutionKind } from "@/lib/education/institutions";
import { formatRoleLabel } from "@/lib/roles";
import { EDU } from "../educationTheme";

export type ManageMode = "students" | "fellows" | "programs" | "managers";

interface Candidate {
  id: string;
  name?: string;
  title?: string;
  email?: string;
  studentId?: string;
  grade?: string;
  schoolId?: string | null;
  centreId?: string | null;
  status?: string;
  duration?: string;
  fellow?: { name?: string | null } | null;
  role?: { name?: string | null; displayName?: string | null } | null;
  assessmentSummary?: {
    phases?: {
      BASELINE?: { level?: string | null; scorePercent?: number | null } | null;
    } | null;
    currentLevel?: { level?: string | null } | null;
  } | null;
}

/**
 * Web-parity Manage Students / Fellows / Programs / Staff modal. Candidate
 * lists come from the same endpoints and use the same row wording/actions.
 */
export function InstitutionManageModal({
  visible,
  mode,
  kind,
  assignedIds,
  currentUserId,
  onClose,
  onToggle,
}: {
  visible: boolean;
  mode: ManageMode;
  kind: InstitutionKind;
  assignedIds: string[];
  currentUserId?: string;
  onClose: () => void;
  onToggle: (id: string) => Promise<void>;
}) {
  const isSchool = kind === "school";
  const locationWord = isSchool ? "school" : "centre";
  const [items, setItems] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Candidate | null>(null);
  const requestRef = useRef(0);

  const assignedSet = useMemo(() => new Set(assignedIds), [assignedIds]);

  const endpoint = useMemo(() => {
    if (mode === "students") {
      const params = new URLSearchParams({
        assessments: "1",
        session: currentSession(),
      }).toString();
      return `${isSchool ? "/api/students" : "/api/after-school-students"}?${params}`;
    }
    if (mode === "fellows") return "/api/fellows";
    if (mode === "programs") return "/api/programs";
    return "/api/users?permission=education";
  }, [isSchool, mode]);

  const loadCandidates = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data?: Candidate[] }>(endpoint);
      if (requestRef.current !== requestId) return;
      setItems(response.data || []);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : "Failed to load records.");
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (!visible) return;
    setSearchQ("");
    setBusyId(null);
    setRemoveTarget(null);
    void loadCandidates();
  }, [visible, loadCandidates]);

  const title =
    mode === "students"
      ? "Manage Students"
      : mode === "fellows"
        ? "Manage Fellows"
        : mode === "programs"
          ? "Manage Programs"
          : "Manage Assigned Staff";

  const description =
    mode === "students"
      ? isSchool
        ? "Assign or remove students from this school. Unassigned students are highlighted."
        : "Assign or remove after school students from this centre. Unassigned students are highlighted."
      : mode === "fellows"
        ? isSchool
          ? "Assign or remove fellows from this school. A fellow can be in multiple schools."
          : "Assign or remove fellows from this centre. A fellow can be assigned to multiple centres."
        : mode === "programs"
          ? `Assign or remove programs from this ${locationWord}.`
          : `Assign or remove staff for this ${locationWord}. Assigned staff can manage the fellows and students of this ${locationWord}.`;

  const searchPlaceholder =
    mode === "students"
      ? "Search students..."
      : mode === "fellows"
        ? "Search fellows..."
        : mode === "programs"
          ? "Search programs..."
          : "Search staff...";

  const filtered = useMemo(() => {
    const term = searchQ.trim().toLowerCase();
    return items.filter((item) => {
      if (mode === "managers" && currentUserId && item.id === currentUserId) {
        return false;
      }
      if (!term) return true;
      if (mode === "students") {
        return (
          (item.name || "").toLowerCase().includes(term) ||
          (item.studentId || "").includes(searchQ.trim())
        );
      }
      if (mode === "fellows") return (item.name || "").toLowerCase().includes(term);
      if (mode === "programs") return (item.title || "").toLowerCase().includes(term);
      return (
        (item.name || "").toLowerCase().includes(term) ||
        (item.email || "").toLowerCase().includes(term)
      );
    });
  }, [currentUserId, items, mode, searchQ]);

  const removeCopy = useMemo(() => {
    if (mode === "students") {
      return {
        title: "Remove Student",
        message: `Remove this student from the ${locationWord}?`,
      };
    }
    if (mode === "fellows") {
      return {
        title: "Remove Fellow",
        message: `Remove this fellow from the ${locationWord}?`,
      };
    }
    if (mode === "programs") {
      return {
        title: "Remove Program",
        message: `Remove this program from the ${locationWord}?`,
      };
    }
    return {
      title: "Remove Staff Member",
      message: `Remove this staff member from the ${locationWord}?`,
    };
  }, [locationWord, mode]);

  const performToggle = async (id: string) => {
    setBusyId(id);
    try {
      await onToggle(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <WebModal visible={visible} title={title} icon="group-add" onClose={onClose}>
        <Text style={styles.description}>{description}</Text>
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={18} color={EDU.onSurfaceVariant} />
          <TextInput
            value={searchQ}
            onChangeText={setSearchQ}
            placeholder={searchPlaceholder}
            placeholderTextColor="rgba(61,73,69,0.6)"
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void loadCandidates()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={EDU.primary} />
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <Text style={styles.emptyText}>
            {mode === "managers" ? "No staff accounts found." : "No matching records found."}
          </Text>
        ) : null}

        {!loading
          ? filtered.map((item) => {
              const isAssigned = assignedSet.has(item.id);
              const isBusy = busyId === item.id;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.row,
                    mode === "students" && styles.studentRow,
                    isAssigned && styles.rowAssigned,
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    {mode === "students" ? (
                      <StudentInfo
                        student={item}
                        isAssigned={isAssigned}
                        isSchool={isSchool}
                      />
                    ) : null}
                    {mode === "fellows" ? (
                      <View style={styles.identityRow}>
                        <View style={styles.fellowAvatar}>
                          <Text style={styles.fellowAvatarText}>
                            {(item.name || "?").charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.itemTitle}>{item.name}</Text>
                          <Text style={styles.itemSub}>{item.email || "—"}</Text>
                        </View>
                      </View>
                    ) : null}
                    {mode === "programs" ? (
                      <>
                        <Text style={styles.itemTitle}>{item.title}</Text>
                        <Text style={styles.itemSub}>
                          {item.status || "—"} • {item.duration || "—"}
                        </Text>
                      </>
                    ) : null}
                    {mode === "managers" ? (
                      <>
                        <Text style={styles.itemTitle}>{item.name}</Text>
                        <Text style={styles.itemSub}>{item.email}</Text>
                        {item.role?.name ? (
                          <View style={styles.roleBadge}>
                            <Text style={styles.roleBadgeText}>
                              {formatRoleLabel(item.role)}
                            </Text>
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.78}
                    disabled={isBusy}
                    onPress={() => {
                      if (isAssigned) {
                        setRemoveTarget(item);
                      } else {
                        void performToggle(item.id);
                      }
                    }}
                    style={[
                      styles.actionButton,
                      isAssigned ? styles.removeButton : styles.assignButton,
                      mode === "students" && styles.studentActionButton,
                      isBusy && { opacity: 0.55 },
                    ]}
                  >
                    {isBusy ? (
                      <ActivityIndicator
                        size="small"
                        color={isAssigned ? EDU.onErrorContainer : EDU.primary}
                      />
                    ) : (
                      <Text
                        style={[
                          styles.actionButtonText,
                          { color: isAssigned ? EDU.onErrorContainer : EDU.primary },
                        ]}
                      >
                        {isAssigned ? "Remove" : "Assign"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })
          : null}
      </WebModal>

      <ConfirmDialog
        visible={Boolean(removeTarget)}
        title={removeCopy.title}
        message={removeCopy.message}
        confirmText="Remove"
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) void performToggle(removeTarget.id);
        }}
      />
    </>
  );
}

function StudentInfo({
  student,
  isAssigned,
  isSchool,
}: {
  student: Candidate;
  isAssigned: boolean;
  isSchool: boolean;
}) {
  const locationLabel = isSchool ? "School" : "Centre";
  const hasLocation = isSchool ? Boolean(student.schoolId) : Boolean(student.centreId);
  const baseline = student.assessmentSummary?.phases?.BASELINE;
  const baselineText = baseline
    ? [baseline.level, baseline.scorePercent != null ? `${baseline.scorePercent}%` : null]
        .filter(Boolean)
        .join(" · ")
    : "Not assessed";
  const currentLevel = student.assessmentSummary?.currentLevel?.level || "—";

  return (
    <>
      <Text style={styles.itemTitle}>{student.name}</Text>
      <Text style={styles.itemSub}>
        {student.studentId} • {student.grade} •{" "}
        {hasLocation ? (isAssigned ? `This ${locationLabel}` : `Other ${locationLabel}`) : "Unassigned"}
      </Text>
      <View style={styles.badgeRow}>
        <View style={styles.baselineBadge}>
          <Text style={styles.baselineBadgeText}>Baseline: {baselineText}</Text>
        </View>
        <View style={styles.currentBadge}>
          <Text style={styles.currentBadgeText}>Current: {currentLevel}</Text>
        </View>
      </View>
      {!isSchool ? (
        <Text style={styles.fellowLine}>
          Fellow: {student.fellow?.name || "Unassigned"}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  description: {
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
    marginBottom: 14,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 8,
    paddingHorizontal: 11,
    marginBottom: 14,
    backgroundColor: EDU.surface,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: EDU.onSurface, paddingVertical: 8 },
  loadingBox: { alignItems: "center", paddingVertical: 28, gap: 8 },
  loadingText: { fontSize: 12.5, color: EDU.onSurfaceVariant },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: EDU.errorContainer,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12, color: EDU.onErrorContainer },
  retryText: { fontSize: 12, fontWeight: "700", color: EDU.error },
  emptyText: {
    textAlign: "center",
    paddingVertical: 20,
    fontSize: 13,
    color: EDU.onSurfaceVariant,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    marginBottom: 8,
  },
  studentRow: { flexDirection: "column", alignItems: "stretch", gap: 10 },
  rowAssigned: {
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  fellowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: EDU.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  fellowAvatarText: { fontSize: 12, fontWeight: "700", color: EDU.onPrimaryContainer },
  itemTitle: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  itemSub: { marginTop: 2, fontSize: 11.5, lineHeight: 16, color: EDU.onSurfaceVariant },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 5 },
  baselineBadge: {
    borderRadius: 999,
    backgroundColor: "#dbeafe",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  baselineBadgeText: { fontSize: 10, color: "#1d4ed8" },
  currentBadge: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  currentBadgeText: { fontSize: 10, fontWeight: "600", color: EDU.primary },
  fellowLine: { marginTop: 4, fontSize: 10.5, color: EDU.onSurfaceVariant },
  roleBadge: {
    alignSelf: "flex-start",
    marginTop: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.3,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  actionButton: {
    minHeight: 32,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  assignButton: { backgroundColor: "rgba(0,104,87,0.1)" },
  removeButton: { backgroundColor: EDU.errorContainer },
  studentActionButton: { alignSelf: "stretch" },
  actionButtonText: { fontSize: 12, fontWeight: "700" },
});
