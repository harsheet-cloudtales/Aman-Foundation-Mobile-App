import { Button, ErrorNotice, UI } from "@/components/ui/kit";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  HOLIDAY_TYPE_LABELS,
  HOLIDAY_TYPE_OPTIONS,
  holidaysApi,
  type Holiday,
} from "@/lib/services/holidays";
import { getISTDateKey } from "@/lib/time";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const EMPTY_FORM = {
  id: null as string | null,
  dateKey: "",
  name: "",
  description: "",
  type: "PUBLIC",
};

function formatHolidayDate(dateKey: string) {
  if (!dateKey) return "—";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  try {
    return date.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  } catch {
    return dateKey;
  }
}

export function HolidayManagerModal({
  open,
  onClose,
  canManage,
}: {
  open: boolean;
  onClose: () => void;
  canManage: boolean;
}) {
  const toast = useToast();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);

  const today = getISTDateKey();

  const loadHolidays = useCallback(async (targetYear = year) => {
    setLoading(true);
    setError("");
    try {
      const response = await holidaysApi.list(targetYear);
      setHolidays(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Failed to load holidays"));
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    if (open) void loadHolidays(year);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, year]);

  useEffect(() => {
    if (!open) {
      setForm(EMPTY_FORM);
      setError("");
      setDeleteTarget(null);
    }
  }, [open]);

  const upcoming = useMemo(
    () => holidays.filter((holiday) => holiday.dateKey >= today),
    [holidays, today],
  );
  const past = useMemo(
    () => holidays.filter((holiday) => holiday.dateKey < today).reverse(),
    [holidays, today],
  );

  const setField = (field: "dateKey" | "name" | "description" | "type", value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const resetForm = () => setForm(EMPTY_FORM);

  const handleSubmit = async () => {
    if (!canManage) return;
    if (!form.dateKey) {
      toast.error("Select a holiday date.");
      return;
    }
    if (!form.name.trim()) {
      toast.error("Enter the holiday name.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        dateKey: form.dateKey,
        name: form.name.trim(),
        description: form.description.trim(),
        type: form.type,
      };
      if (form.id) await holidaysApi.update(form.id, payload);
      else await holidaysApi.create(payload);
      toast.success(form.id ? "Holiday updated." : "Holiday added.");
      const nextYear = Number(form.dateKey.slice(0, 4)) || year;
      resetForm();
      if (nextYear !== year) {
        setYear(nextYear);
      } else {
        await loadHolidays(nextYear);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save holiday"));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (holiday: Holiday) => {
    setForm({
      id: holiday.id,
      dateKey: holiday.dateKey,
      name: holiday.name || "",
      description: holiday.description || "",
      type: holiday.type || "PUBLIC",
    });
  };

  const handleDelete = async (holiday: Holiday) => {
    if (!canManage) return;
    try {
      await holidaysApi.remove(holiday.id);
      toast.success("Holiday deleted.");
      if (form.id === holiday.id) resetForm();
      await loadHolidays(year);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete holiday"));
    }
  };

  const footer = canManage ? (
    <View style={styles.footerRow}>
      {form.id ? (
        <Button title="Cancel edit" variant="secondary" compact onPress={resetForm} style={{ flex: 1 }} />
      ) : null}
      <Button
        title={saving ? "Saving..." : form.id ? "Save changes" : "Add holiday"}
        compact
        loading={saving}
        onPress={() => void handleSubmit()}
        style={{ flex: 1 }}
      />
    </View>
  ) : undefined;

  return (
    <>
      <WebModal
        visible={open}
        title="Holiday Calendar"
        subtitle={
          canManage
            ? "Add and manage the organisation's holiday dates."
            : "Holiday dates published by the admin."
        }
        icon="event"
        onClose={onClose}
        footer={footer}
      >
        <View style={{ gap: 16 }}>
          <View style={styles.yearRow}>
            <View style={styles.yearStepper}>
              <TouchableOpacity
                onPress={() => setYear((value) => value - 1)}
                style={styles.yearButton}
                accessibilityLabel="Previous year"
              >
                <MaterialIcons name="chevron-left" size={20} color={UI.text} />
              </TouchableOpacity>
              <Text style={styles.yearText}>{year}</Text>
              <TouchableOpacity
                onPress={() => setYear((value) => value + 1)}
                style={styles.yearButton}
                accessibilityLabel="Next year"
              >
                <MaterialIcons name="chevron-right" size={20} color={UI.text} />
              </TouchableOpacity>
            </View>
            {canManage ? (
              <View style={styles.adminPill}>
                <Text style={styles.adminPillText}>Admin mode</Text>
              </View>
            ) : null}
          </View>

          {canManage ? (
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>{form.id ? "Edit holiday" : "Add holiday"}</Text>
              <View style={styles.formGrid}>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <WebDateField
                    label="Date"
                    required
                    value={form.dateKey}
                    onChange={(value) => setField("dateKey", value)}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <WebSelectField
                    label="Type"
                    value={form.type}
                    options={HOLIDAY_TYPE_OPTIONS}
                    onChange={(value) => setField("type", value)}
                    searchable={false}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <WebTextField
                    label="Name"
                    required
                    value={form.name}
                    onChangeText={(value) => setField("name", value)}
                    placeholder="e.g. Republic Day"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <WebTextField
                    label="Description (optional)"
                    value={form.description}
                    onChangeText={(value) => setField("description", value)}
                  />
                </View>
              </View>
            </View>
          ) : null}

          {error ? <ErrorNotice message={error} onRetry={() => void loadHolidays(year)} /> : null}

          {loading ? (
            <Text style={styles.loadingText}>Loading holidays...</Text>
          ) : (
            <>
              <View>
                <Text style={styles.sectionLabel}>Upcoming holidays</Text>
                {upcoming.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>No upcoming holidays for {year}.</Text>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {upcoming.map((holiday) => (
                      <HolidayRow
                        key={holiday.id}
                        holiday={holiday}
                        isToday={holiday.dateKey === today}
                        canManage={canManage}
                        onEdit={handleEdit}
                        onDelete={setDeleteTarget}
                      />
                    ))}
                  </View>
                )}
              </View>

              {past.length > 0 ? (
                <View>
                  <Text style={styles.sectionLabel}>Past holidays</Text>
                  <View style={{ gap: 8 }}>
                    {past.map((holiday) => (
                      <HolidayRow
                        key={holiday.id}
                        holiday={holiday}
                        isToday={false}
                        canManage={canManage}
                        onEdit={handleEdit}
                        onDelete={setDeleteTarget}
                        muted
                      />
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          )}
        </View>
      </WebModal>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Holiday"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}" on ${formatHolidayDate(deleteTarget.dateKey)}?`
            : "Delete this holiday?"
        }
        confirmText="Delete"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
      />
    </>
  );
}

function HolidayRow({
  holiday,
  isToday,
  canManage,
  onEdit,
  onDelete,
  muted = false,
}: {
  holiday: Holiday;
  isToday: boolean;
  canManage: boolean;
  onEdit: (holiday: Holiday) => void;
  onDelete: (holiday: Holiday) => void;
  muted?: boolean;
}) {
  return (
    <View
      style={[
        styles.row,
        isToday && styles.rowToday,
        muted && !isToday && styles.rowMuted,
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.rowTitleWrap}>
          <Text style={styles.rowTitle}>{holiday.name}</Text>
          <View style={styles.typePill}>
            <Text style={styles.typePillText}>
              {HOLIDAY_TYPE_LABELS[holiday.type] || holiday.type}
            </Text>
          </View>
          {isToday ? (
            <View style={styles.todayPill}>
              <Text style={styles.todayPillText}>Today</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.rowDate}>{formatHolidayDate(holiday.dateKey)}</Text>
        {holiday.description ? <Text style={styles.rowDescription}>{holiday.description}</Text> : null}
      </View>
      {canManage ? (
        <View style={styles.rowActions}>
          <TouchableOpacity onPress={() => onEdit(holiday)} style={styles.rowEdit} hitSlop={6}>
            <Text style={styles.rowEditText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onDelete(holiday)} style={styles.rowDelete} hitSlop={6}>
            <Text style={styles.rowDeleteText}>Delete</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  footerRow: { flexDirection: "row", gap: 10 },
  yearRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  yearStepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  yearButton: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 999, padding: 6 },
  yearText: { fontSize: 14, fontWeight: "800", color: UI.text, minWidth: 42, textAlign: "center" },
  adminPill: { backgroundColor: "rgba(0,104,87,0.1)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  adminPillText: { fontSize: 10, fontWeight: "800", color: UI.primary, textTransform: "uppercase" },
  formCard: { borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#f8fafc", borderRadius: 14, padding: 12 },
  formTitle: { fontSize: 12, fontWeight: "800", color: "#475569", textTransform: "uppercase", marginBottom: 10 },
  formGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, alignItems: "flex-start" },
  loadingText: { textAlign: "center", color: UI.muted, fontSize: 13, paddingVertical: 28 },
  sectionLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, color: UI.muted, textTransform: "uppercase", marginBottom: 8 },
  emptyBox: { borderWidth: 1, borderStyle: "dashed", borderColor: "#e2e8f0", borderRadius: 10, paddingVertical: 20, paddingHorizontal: 12 },
  emptyText: { textAlign: "center", fontSize: 13, color: UI.muted },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#fff", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  rowToday: { borderColor: "#6ee7b7", backgroundColor: "#ecfdf5" },
  rowMuted: { borderColor: "#f1f5f9", backgroundColor: "#f8fafc" },
  rowTitleWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  rowTitle: { fontSize: 13.5, fontWeight: "800", color: UI.text, flexShrink: 1 },
  typePill: { backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  typePillText: { fontSize: 9, fontWeight: "800", color: "#475569", textTransform: "uppercase" },
  todayPill: { backgroundColor: "#059669", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  todayPillText: { fontSize: 9, fontWeight: "800", color: "#fff", textTransform: "uppercase" },
  rowDate: { fontSize: 11.5, color: UI.muted, marginTop: 3 },
  rowDescription: { fontSize: 11.5, color: UI.muted, marginTop: 4, lineHeight: 16 },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  rowEdit: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 7 },
  rowEditText: { fontSize: 11.5, fontWeight: "800", color: UI.primary },
  rowDelete: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 7 },
  rowDeleteText: { fontSize: 11.5, fontWeight: "800", color: UI.danger },
});
