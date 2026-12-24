import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Pagination } from "@/components/ui/Pagination";
import { UI } from "@/components/ui/kit";
import { formatDate } from "@/lib/format";
import { displayAttributeValue, formatInr, typeLabel } from "@/lib/livelihood";
import {
  resolveAssetUrl,
  type ActivityEvent,
  type Assignment,
  type LivelihoodType,
  type ProgramComponent,
} from "@/lib/services/livelihood";
import { IconButton, PillButton, SectionCard, Tag } from "./ui";

const PAGE_SIZE = 10;

function eventTone(eventType: string) {
  const palette = [
    { bg: "#dbeafe", fg: "#1d4ed8" },
    { bg: "#d1fae5", fg: "#047857" },
    { bg: "#fef3c7", fg: "#b45309" },
    { bg: "#ede9fe", fg: "#6d28d9" },
    { bg: "#ffe4e6", fg: "#be123c" },
  ];
  let hash = 0;
  for (let i = 0; i < eventType.length; i += 1) hash = (hash + eventType.charCodeAt(i)) % palette.length;
  return palette[hash];
}

export function ProgramComponentPanel({
  component,
  config,
  assignments,
  canManage,
  onLogEvent,
  onEditAssignment,
  onRemoveAssignment,
  onEditEvent,
  onDeleteEvent,
  onPhoto,
}: {
  component: ProgramComponent;
  config: LivelihoodType | null;
  assignments: Assignment[];
  canManage: boolean;
  onLogEvent: (assignment: Assignment) => void;
  onEditAssignment: (assignment: Assignment) => void;
  onRemoveAssignment: (assignment: Assignment) => void;
  onEditEvent: (event: ActivityEvent) => void;
  onDeleteEvent: (event: ActivityEvent) => void;
  onPhoto: (url: string) => void;
}) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const columns = config?.tableColumns || [];
  const kpis = useMemo(() => config?.kpiCards || [], [config]);

  const totalPages = Math.max(1, Math.ceil(assignments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = assignments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const kpiValues = useMemo(() => {
    return kpis.map((kpi) => {
      const numbers = assignments
        .map((assignment) => Number(assignment.attributes?.[kpi.key]))
        .filter((value) => Number.isFinite(value));
      if (numbers.length === 0) return { kpi, value: 0 };
      const sum = numbers.reduce((acc, value) => acc + value, 0);
      const value = kpi.aggregate === "avg" ? sum / numbers.length : sum;
      return { kpi, value };
    });
  }, [assignments, kpis]);

  const formatKpi = (value: number, format?: string, unit?: string) => {
    if (format === "currency") return formatInr(value);
    if (format === "percent") return `${Math.round(value)}%`;
    const base = value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    return unit ? `${base} ${unit}` : base;
  };

  return (
    <SectionCard>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <View style={styles.iconTile}>
            <MaterialIcons name={(config?.icon || "category") as never} size={20} color={UI.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>{config?.label || component.typeKey}</Text>
            <Text style={styles.subtitle}>
              {assignments.length} participant{assignments.length === 1 ? "" : "s"}
              {component.target ? ` · Target ${component.target} ${config?.programTargetUnit || ""}` : ""}
            </Text>
          </View>
        </View>
      </View>

      {kpis.length > 0 ? (
        <View style={styles.kpiGrid}>
          {kpiValues.map(({ kpi, value }) => (
            <View key={kpi.key} style={styles.kpiCard}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                <Text style={styles.kpiLabel}>{kpi.label}</Text>
                {kpi.icon ? <MaterialIcons name={kpi.icon as never} size={16} color={UI.primary} /> : null}
              </View>
              <Text style={styles.kpiValue}>{formatKpi(value, kpi.format, kpi.unit)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {assignments.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialIcons name="groups" size={28} color="#cbd5e1" />
          <Text style={styles.emptyText}>
            No participants enrolled in {typeLabel(component.typeKey, config ? [config] : [])} yet.
          </Text>
        </View>
      ) : (
        paged.map((assignment, index) => {
          const beneficiary = assignment.beneficiary || { id: "" };
          const expanded = expandedId === assignment.id;
          const events = assignment.events || [];
          return (
            <View key={assignment.id} style={styles.participantCard}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 9 }}>
                <View style={styles.avatar}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: UI.text }}>
                    {beneficiary.name?.[0]?.toUpperCase() || "?"}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.participantName}>
                    {(safePage - 1) * PAGE_SIZE + index + 1}. {beneficiary.name || "—"}
                  </Text>
                  <Text style={styles.participantMeta}>
                    {[beneficiary.enrolmentId, beneficiary.address].filter(Boolean).join(" · ") || "—"}
                  </Text>
                  <Text style={styles.enrolledText}>
                    Enrolled {assignment.enrolledAt ? formatDate(assignment.enrolledAt) : "—"}
                  </Text>
                  {assignment.notes ? <Text style={styles.notesText}>{assignment.notes}</Text> : null}
                </View>
              </View>

              {columns.length > 0 ? (
                <View style={styles.attributesBox}>
                  {columns.map((column) => {
                    const value = assignment.attributes?.[column.key];
                    if (column.type === "badge") {
                      return (
                        <View key={column.key} style={styles.attributeRow}>
                          <Text style={styles.attributeLabel}>{column.label}</Text>
                          <Tag label={value ? String(value) : "—"} bg="#eef2f7" color="#475569" tiny />
                        </View>
                      );
                    }
                    return (
                      <View key={column.key} style={styles.attributeRow}>
                        <Text style={styles.attributeLabel}>{column.label}</Text>
                        <Text style={styles.attributeValue}>
                          {displayAttributeValue(value, column.type, column.unit)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                {(config?.eventTypes?.length || 0) > 0 && canManage ? (
                  <PillButton
                    label="Log Event"
                    icon="add-circle-outline"
                    variant="soft"
                    small
                    onPress={() => onLogEvent(assignment)}
                  />
                ) : null}
                <PillButton
                  label={`Events (${events.length})`}
                  icon={expanded ? "expand-less" : "expand-more"}
                  variant="secondary"
                  small
                  onPress={() => setExpandedId((prev) => (prev === assignment.id ? null : assignment.id))}
                />
                {canManage ? (
                  <>
                    <IconButton
                      icon="edit"
                      color="#b45309"
                      backgroundColor="#fffbeb"
                      onPress={() => onEditAssignment(assignment)}
                      accessibilityLabel="Edit assignment"
                    />
                    <IconButton
                      icon="close"
                      color="#b91c1c"
                      backgroundColor="#fef2f2"
                      onPress={() => onRemoveAssignment(assignment)}
                      accessibilityLabel="Remove assignment"
                    />
                  </>
                ) : null}
                {beneficiary.id ? (
                  <IconButton
                    icon="open-in-new"
                    color="#475569"
                    backgroundColor="#f1f5f9"
                    onPress={() => router.push(`/participant/${beneficiary.id}` as never)}
                    accessibilityLabel="View participant profile"
                  />
                ) : null}
              </View>

              {expanded ? (
                <View style={styles.eventsBox}>
                  <Text style={styles.eventsTitle}>Events</Text>
                  {events.length === 0 ? (
                    <Text style={styles.noEvents}>No events logged yet.</Text>
                  ) : (
                    events.map((event) => {
                      const tone = eventTone(event.eventType);
                      const photoUrl = resolveAssetUrl(event.photoUrl);
                      return (
                        <View key={event.id} style={styles.eventRow}>
                          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                            <Tag label={event.eventType} bg={tone.bg} color={tone.fg} tiny />
                            <Text style={styles.eventDate}>{formatDate(event.eventDate)}</Text>
                            {event.quantity != null ? (
                              <Text style={styles.eventQuantity}>x{event.quantity}</Text>
                            ) : null}
                          </View>
                          {event.notes ? <Text style={styles.eventNotes}>{event.notes}</Text> : null}
                          {event.recordedBy ? (
                            <Text style={styles.recordedBy}>Recorded by {event.recordedBy}</Text>
                          ) : null}
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                            {photoUrl ? (
                              <TouchableOpacity onPress={() => onPhoto(photoUrl)} activeOpacity={0.8}>
                                <Image source={{ uri: photoUrl }} style={styles.eventPhoto} />
                              </TouchableOpacity>
                            ) : null}
                            <View style={{ flex: 1 }} />
                            {canManage ? (
                              <>
                                <IconButton
                                  icon="edit"
                                  size={16}
                                  color="#b45309"
                                  onPress={() => onEditEvent(event)}
                                  accessibilityLabel="Edit event"
                                />
                                <IconButton
                                  icon="delete-outline"
                                  size={16}
                                  color="#b91c1c"
                                  onPress={() => onDeleteEvent(event)}
                                  accessibilityLabel="Delete event"
                                />
                              </>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              ) : null}
            </View>
          );
        })
      )}

      <Pagination
        currentPage={safePage}
        totalItems={assignments.length}
        perPage={PAGE_SIZE}
        onPageChange={setPage}
      />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#e6f2ef",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15.5, fontWeight: "800", color: UI.text },
  subtitle: { fontSize: 11.5, color: "#64748b", marginTop: 2 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  kpiCard: {
    width: "48%",
    flexGrow: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  kpiLabel: { fontSize: 9.5, fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4, flex: 1 },
  kpiValue: { fontSize: 18, fontWeight: "800", color: UI.text, marginTop: 4 },
  emptyBox: { alignItems: "center", gap: 7, paddingVertical: 22, paddingHorizontal: 10 },
  emptyText: { fontSize: 12.5, color: "#64748b", textAlign: "center", fontStyle: "italic" },
  participantCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 11,
    marginBottom: 10,
    backgroundColor: "#fbfdfc",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  participantName: { fontSize: 14, fontWeight: "800", color: UI.text },
  participantMeta: { fontSize: 11.5, color: "#64748b", marginTop: 2, lineHeight: 16 },
  enrolledText: { fontSize: 11, color: "#64748b", marginTop: 3 },
  notesText: { fontSize: 12, color: "#475569", fontStyle: "italic", marginTop: 4, lineHeight: 17 },
  attributesBox: {
    borderTopWidth: 1,
    borderTopColor: "#eef2f7",
    marginTop: 9,
    paddingTop: 7,
    gap: 5,
  },
  attributeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  attributeLabel: { fontSize: 11, fontWeight: "700", color: "#64748b", flexShrink: 1 },
  attributeValue: { fontSize: 12.5, fontWeight: "700", color: UI.text, flexShrink: 1, textAlign: "right" },
  actionsRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 10 },
  eventsBox: {
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    marginTop: 10,
    paddingTop: 9,
  },
  eventsTitle: { fontSize: 10.5, fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  noEvents: { fontSize: 12, color: "#64748b", fontStyle: "italic" },
  eventRow: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 9,
    backgroundColor: "#fff",
    padding: 9,
    marginBottom: 6,
  },
  eventDate: { fontSize: 11.5, color: "#64748b" },
  eventQuantity: { fontSize: 12, fontWeight: "800", color: UI.text },
  eventNotes: { fontSize: 12, color: "#475569", marginTop: 4, lineHeight: 17 },
  recordedBy: { fontSize: 11, color: "#64748b", marginTop: 2 },
  eventPhoto: { width: 46, height: 46, borderRadius: 7, backgroundColor: "#f1f5f9" },
});
