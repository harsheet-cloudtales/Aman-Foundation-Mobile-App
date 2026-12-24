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
import { errorMessage } from "@/lib/format";
import { EDU } from "../educationTheme";

interface Candidate {
  id: string;
  name?: string | null;
  location?: string | null;
}

/**
 * Assign/remove schools or after-school centres on a PTA program.
 * Mirrors the two assignment modals in
 * aman_foundation/src/app/education/pta/program/[id]/page.js.
 */
export function PtaAssignInstitutionModal({
  visible,
  target,
  programId,
  assignedIds,
  onClose,
  onChanged,
  onError,
}: {
  visible: boolean;
  target: "school" | "centre";
  programId: string;
  assignedIds: string[];
  onClose: () => void;
  onChanged: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}) {
  const isSchool = target === "school";
  const [items, setItems] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Candidate | null>(null);
  const requestRef = useRef(0);

  const assignedSet = useMemo(() => new Set(assignedIds), [assignedIds]);

  const loadCandidates = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data?: Candidate[] }>(
        isSchool ? "/api/schools" : "/api/after-school-centres",
      );
      if (requestRef.current !== requestId) return;
      setItems(response.data || []);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(
        errorMessage(
          err,
          `Could not load ${isSchool ? "schools" : "centres"}.`,
        ),
      );
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [isSchool]);

  useEffect(() => {
    if (!visible) return;
    setSearch("");
    setBusyId(null);
    setRemoveTarget(null);
    void loadCandidates();
  }, [visible, loadCandidates]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) =>
      String(item.name || "").toLowerCase().includes(term),
    );
  }, [items, search]);

  const copy = isSchool
    ? {
        title: "Assign School to Program",
        placeholder: "Search schools...",
        empty: "No schools match your search.",
        assign: "School added to program",
        remove: "School removed from program",
        confirmTitle: "Remove School",
        confirmMessage: "Remove this school from the program?",
        assignBg: "rgba(0,104,87,0.1)",
        assignFg: EDU.primary,
      }
    : {
        title: "Assign After School Centre to Program",
        placeholder: "Search centres...",
        empty: "No centres match your search.",
        assign: "After school centre added to program",
        remove: "After school centre removed from program",
        confirmTitle: "Remove After School Centre",
        confirmMessage: "Remove this after school centre from the program?",
        assignBg: "rgba(86,93,95,0.1)",
        assignFg: EDU.tertiary,
      };

  const linkEndpoint = (id: string) =>
    isSchool
      ? `/api/schools/${id}/programs`
      : `/api/after-school-centres/${id}/programs`;

  const toggle = async (item: Candidate, isAssigned: boolean) => {
    setBusyId(item.id);
    try {
      if (isAssigned) {
        await api.remove(linkEndpoint(item.id), { programId });
        await onChanged(copy.remove);
      } else {
        await api.post(linkEndpoint(item.id), { programId });
        await onChanged(copy.assign);
      }
    } catch (err) {
      onError(
        errorMessage(
          err,
          isAssigned ? "Failed to remove from program." : "Failed to add to program.",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <WebModal
        visible={visible}
        title={copy.title}
        icon={isSchool ? "school" : "meeting-room"}
        onClose={onClose}
      >
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={18} color={EDU.onSurfaceVariant} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={copy.placeholder}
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
          </View>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <Text style={styles.emptyText}>{copy.empty}</Text>
        ) : null}

        {!loading
          ? filtered.map((item) => {
              const isAssigned = assignedSet.has(item.id);
              const busy = busyId === item.id;
              return (
                <View
                  key={item.id}
                  style={[styles.row, isAssigned && styles.rowAssigned]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name}>{item.name || "—"}</Text>
                    <Text style={styles.location}>{item.location || "—"}</Text>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.78}
                    disabled={busy}
                    onPress={() => {
                      if (isAssigned) setRemoveTarget(item);
                      else void toggle(item, false);
                    }}
                    style={[
                      styles.actionButton,
                      {
                        backgroundColor: isAssigned
                          ? EDU.errorContainer
                          : copy.assignBg,
                      },
                      busy && { opacity: 0.55 },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator
                        size="small"
                        color={isAssigned ? EDU.onErrorContainer : copy.assignFg}
                      />
                    ) : (
                      <Text
                        style={[
                          styles.actionText,
                          {
                            color: isAssigned
                              ? EDU.onErrorContainer
                              : copy.assignFg,
                          },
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
        title={copy.confirmTitle}
        message={copy.confirmMessage}
        confirmText="Remove"
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          const item = removeTarget;
          setRemoveTarget(null);
          if (item) void toggle(item, true);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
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
  loadingBox: { alignItems: "center", paddingVertical: 26 },
  emptyText: {
    textAlign: "center",
    paddingVertical: 20,
    fontSize: 12.5,
    color: EDU.onSurfaceVariant,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    marginBottom: 8,
  },
  rowAssigned: {
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  name: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  location: { marginTop: 2, fontSize: 11.5, color: EDU.onSurfaceVariant },
  actionButton: {
    minHeight: 32,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontSize: 12, fontWeight: "700" },
});
