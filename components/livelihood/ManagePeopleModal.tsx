import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { formatRoleName } from "@/lib/livelihood";
import {
  livelihoodApi,
  type FellowOption,
  type LivelihoodProgram,
  type StaffOption,
} from "@/lib/services/livelihood";
import { useAuth } from "@/lib/useAuth";
import { FormError, PillButton, ToastBanner, useTransientToast, type ToastTone } from "./ui";

type Person = StaffOption | FellowOption;

export function ManagePeopleModal({
  visible,
  kind,
  program,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  kind: "staff" | "fellows";
  program: LivelihoodProgram | null;
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const { user } = useAuth();
  const isStaff = kind === "staff";
  const [people, setPeople] = useState<Person[]>([]);
  const [assignedIds, setAssignedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Person | null>(null);
  const { toast: localToast, notify: localNotify, clear: clearLocalToast } = useTransientToast();
  const announce = (message: string, tone: ToastTone = "info") => {
    localNotify(message, tone);
    notify(message, tone);
  };

  const programId = program?.id;
  const programManagers = program?.programManagers;
  const programFellows = program?.fellows;

  useEffect(() => {
    if (!visible || !programId) return;
    setQuery("");
    setError(null);
    setLoading(true);
    (isStaff ? livelihoodApi.listManagers() : livelihoodApi.listFellows())
      .then((list) => setPeople(list as Person[]))
      .catch((err) => setError(errorMessage(err, isStaff ? "Failed to load staff" : "Failed to load fellows")))
      .finally(() => setLoading(false));
  }, [visible, programId, isStaff]);

  useEffect(() => {
    if (!visible) return;
    setAssignedIds(
      isStaff
        ? (programManagers || []).map((manager) => manager.userId)
        : (programFellows || []).map((fellow) => fellow.fellowId),
    );
  }, [visible, isStaff, programManagers, programFellows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((person) => {
      if (isStaff && person.id === user?.id) return false;
      if (!q) return true;
      return (
        (person.name || "").toLowerCase().includes(q) ||
        (person.email || "").toLowerCase().includes(q)
      );
    });
  }, [people, query, isStaff, user?.id]);

  const assign = async (person: Person) => {
    if (!program) return;
    setBusyId(person.id);
    setError(null);
    try {
      if (isStaff) await livelihoodApi.assignManager(program.id, person.id);
      else await livelihoodApi.assignFellow(program.id, person.id);
      setAssignedIds((prev) => [...new Set([...prev, person.id])]);
      announce(isStaff ? "Staff member assigned" : "Fellow assigned", "success");
      onSaved();
    } catch (err) {
      announce(errorMessage(err, isStaff ? "Failed to assign staff" : "Failed to assign Fellow"), "error");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (person: Person) => {
    if (!program) return;
    setBusyId(person.id);
    setError(null);
    try {
      if (isStaff) await livelihoodApi.removeManager(program.id, person.id);
      else await livelihoodApi.removeFellow(program.id, person.id);
      setAssignedIds((prev) => prev.filter((id) => id !== person.id));
      announce(isStaff ? "Staff member removed" : "Fellow removed", "success");
      onSaved();
    } catch (err) {
      announce(errorMessage(err, isStaff ? "Failed to remove staff" : "Failed to remove Fellow"), "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <WebModal
        visible={visible}
        title={isStaff ? "Manage Assigned Staff" : "Manage Fellows"}
        subtitle={
          isStaff
            ? "Assign or remove staff for this program. Assigned staff can manage the participants enrolled in it."
            : "Assign or remove Fellows for this program. Fellows can view the program and its participants."
        }
        icon={isStaff ? "supervisor-account" : "school"}
        onClose={onClose}
      >
        <ToastBanner toast={localToast} onClose={clearLocalToast} />
        <FormError message={error} />
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={19} color={UI.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={isStaff ? "Search staff..." : "Search fellows..."}
            placeholderTextColor="#94a3b8"
            style={styles.searchInput}
            autoCapitalize="none"
          />
        </View>
        {loading ? (
          <View style={{ paddingVertical: 26, alignItems: "center" }}>
            <ActivityIndicator color={UI.primary} />
          </View>
        ) : filtered.length === 0 ? (
          <Text style={styles.empty}>{isStaff ? "No staff accounts found." : "No Fellows found."}</Text>
        ) : (
          <ScrollView style={{ maxHeight: 390 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {filtered.map((person) => {
              const staff = person as StaffOption;
              const assigned = assignedIds.includes(person.id);
              const busy = busyId === person.id;
              return (
                <View key={person.id} style={[styles.personRow, assigned && styles.personRowAssigned]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.personName}>{person.name || "—"}</Text>
                    <Text style={styles.personEmail}>{person.email || ""}</Text>
                    {isStaff && staff.role?.name ? (
                      <Text style={styles.roleBadge}>{formatRoleName(staff.role)}</Text>
                    ) : null}
                  </View>
                  <PillButton
                    label={assigned ? "Remove" : "Assign"}
                    variant={assigned ? "danger" : "soft"}
                    small
                    loading={busy}
                    disabled={busy}
                    onPress={() => (assigned ? setPendingRemove(person) : void assign(person))}
                  />
                </View>
              );
            })}
          </ScrollView>
        )}
      </WebModal>
      <ConfirmDialog
        visible={Boolean(pendingRemove)}
        title={isStaff ? "Remove Staff Member" : "Remove Fellow"}
        message={
          isStaff
            ? "Remove this staff member from the program?"
            : "Remove this Fellow from the program?"
        }
        confirmText="Remove"
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) void remove(pendingRemove);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 11,
    marginBottom: 12,
  },
  searchInput: { flex: 1, height: 42, fontSize: 14, color: UI.text },
  empty: { textAlign: "center", color: UI.muted, fontSize: 13, paddingVertical: 22 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginBottom: 7,
  },
  personRowAssigned: { borderColor: "rgba(0,104,87,0.3)", backgroundColor: "rgba(0,104,87,0.04)" },
  personName: { fontSize: 14, fontWeight: "700", color: UI.text },
  personEmail: { fontSize: 12, color: "#64748b", marginTop: 1 },
  roleBadge: {
    alignSelf: "flex-start",
    fontSize: 9,
    fontWeight: "800",
    color: UI.primary,
    backgroundColor: "#e6f2ef",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 4,
    overflow: "hidden",
    textTransform: "uppercase",
  },
});
