import { FieldList, RecordListSection, dateText, nameOf, text, type ListRowModel } from "@/components/records/RecordSections";
import { Card, ErrorNotice, LoadingState, StackScreen, UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { recordsApi } from "@/lib/services/records";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

export default function AssetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try { setRecord((await recordsApi.get(`/api/assets/${id}`)).data as Record<string, any>); }
    catch (err) { setError(errorMessage(err, "Could not load asset.")); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <StackScreen title="Asset" onBack={() => router.back()}><LoadingState /></StackScreen>;
  if (!record || error) return <StackScreen title="Asset" onBack={() => router.back()}><ErrorNotice message={error || "Asset not found."} onRetry={() => void load()} /></StackScreen>;

  const history: ListRowModel[] = (record.assignments || record.assignmentHistory || []).map((entry: any) => ({
    id: entry.id, title: nameOf(entry.user || entry.assignedTo || entry, "Assignment"),
    subtitle: [entry.assignedAt ? dateText(entry.assignedAt) : "", entry.returnedAt ? `Returned ${dateText(entry.returnedAt)}` : entry.status].filter(Boolean).join(" · "),
    badge: entry.status || (entry.returnedAt ? "RETURNED" : undefined),
  }));
  const ledger: ListRowModel[] = (record.ledger || record.ledgerEntries || []).map((entry: any) => ({ id: entry.id, title: text(entry.action || entry.type || "Ledger entry"), subtitle: [dateText(entry.createdAt || entry.date), entry.notes].filter(Boolean).join(" · ") }));

  return (
    <StackScreen title="Asset Details" subtitle={record.name} onBack={() => router.back()} onRefresh={() => void load()}>
      <Card>
        <Text style={styles.name}>{record.name}</Text>
        <FieldList fields={[
          { label: "Asset ID", value: text(record.assetCode) },
          { label: "Category", value: text(record.category) },
          { label: "Status", value: text(record.status) },
          { label: "Serial number", value: text(record.serialNumber) },
          { label: "Model", value: text(record.model) },
          { label: "Manufacturer", value: text(record.manufacturer || record.brand) },
          { label: "Location", value: text(record.location) },
          { label: "Purchase date", value: dateText(record.purchaseDate) },
          { label: "Purchase cost", value: record.purchaseCost !== undefined && record.purchaseCost !== null ? `₹${Number(record.purchaseCost).toLocaleString("en-IN")}` : "" },
          { label: "Condition", value: text(record.condition) },
          { label: "Notes", value: text(record.notes || record.description) },
        ]} />
      </Card>
      <RecordListSection title="Assignment History" items={history} />
      <RecordListSection title="Inventory Ledger" items={ledger} />
    </StackScreen>
  );
}

const styles = StyleSheet.create({ name: { fontSize: 20, fontWeight: "800", color: UI.text, marginBottom: 8 } });
