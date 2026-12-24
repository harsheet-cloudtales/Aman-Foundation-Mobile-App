import { FieldList, RecordListSection, dateText, text, type ListRowModel } from "@/components/records/RecordSections";
import { Card, ErrorNotice, LoadingState, StackScreen, UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { recordsApi } from "@/lib/services/records";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

export default function VillageAssessmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try { setRecord((await recordsApi.get(`/api/village-assessments/${id}`)).data as Record<string, any>); }
    catch (err) { setError(errorMessage(err, "Could not load village assessment.")); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <StackScreen title="Village Assessment" onBack={() => router.back()}><LoadingState /></StackScreen>;
  if (!record || error) return <StackScreen title="Village Assessment" onBack={() => router.back()}><ErrorNotice message={error || "Assessment not found."} onRetry={() => void load()} /></StackScreen>;

  const data = record.data && typeof record.data === "object" ? record.data : {};
  const sections: ListRowModel[] = Object.entries(data).flatMap(([group, value]) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    return Object.entries(value as Record<string, unknown>).map(([key, entry]) => ({
      id: `${group}-${key}`,
      title: `${group.replace(/([A-Z])/g, " $1")} · ${key.replace(/([A-Z])/g, " $1")}`,
      subtitle: typeof entry === "object" && entry !== null ? "See full response on web" : text(entry, "—"),
    }));
  });

  return (
    <StackScreen title="Village Assessment" subtitle={text(record.villageName)} onBack={() => router.back()} onRefresh={() => void load()}>
      <Card>
        <Text style={styles.name}>{text(record.villageName, "Village")}</Text>
        <FieldList fields={[
          { label: "Block", value: text(record.block) },
          { label: "District", value: text(record.district) },
          { label: "State", value: text(record.state) },
          { label: "Status", value: text(record.status) },
          { label: "Updated", value: dateText(record.updatedAt || record.createdAt) },
        ]} />
      </Card>
      <RecordListSection title="Assessment Responses" items={sections} empty="No structured response data is available." />
    </StackScreen>
  );
}

const styles = StyleSheet.create({ name: { fontSize: 20, fontWeight: "800", color: UI.text, marginBottom: 8 } });
