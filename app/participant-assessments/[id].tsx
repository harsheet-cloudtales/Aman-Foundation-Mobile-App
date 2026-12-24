import { RecordListSection, dateText, text, type ListRowModel } from "@/components/records/RecordSections";
import { Card, ErrorNotice, LoadingState, StackScreen, UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { recordsApi } from "@/lib/services/records";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

const ENDPOINTS: { key: string; label: string; suffix: string }[] = [
  { key: "vulnerability", label: "Vulnerability Assessments", suffix: "vulnerability-surveys" },
  { key: "adaptive", label: "Adaptive Capacity", suffix: "adaptive-surveys" },
  { key: "absorptive", label: "Absorptive Capacity", suffix: "absorptive-surveys" },
  { key: "transformative", label: "Transformative Capacity", suffix: "transformative-surveys" },
  { key: "resilience", label: "Resilience Surveys", suffix: "resilience-surveys" },
  { key: "plans", label: "Solution Plans", suffix: "solution-plans" },
];

export default function ParticipantAssessmentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Record<string, any[]>>({});
  const [participantName, setParticipantName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try {
      const [person, ...responses] = await Promise.all([
        recordsApi.get(`/api/beneficiaries/${id}`).catch(() => null),
        ...ENDPOINTS.map((endpoint) => recordsApi.list(`/api/beneficiaries/${id}/${endpoint.suffix}`).catch(() => ({ success: false, data: [] as any[] }))),
      ]);
      const next: Record<string, any[]> = {};
      ENDPOINTS.forEach((endpoint, index) => { next[endpoint.key] = Array.isArray(responses[index].data) ? responses[index].data : []; });
      setData(next);
      setParticipantName(text((person?.data as any)?.name));
      if (Object.values(next).every((list) => !list.length)) setError("No assessment or solution plan records are available for this participant.");
    } catch (err) { setError(errorMessage(err, "Could not load assessments.")); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <StackScreen title="Assessments" onBack={() => router.back()}><LoadingState /></StackScreen>;

  return (
    <StackScreen title="Assessments & Plans" subtitle={participantName || "Participant"} onBack={() => router.back()} onRefresh={() => void load()}>
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {ENDPOINTS.map((endpoint) => {
        const rows: ListRowModel[] = (data[endpoint.key] || []).map((entry: any, index: number) => {
          const plan = entry.planData && typeof entry.planData === "object" ? entry.planData : null;
          const responses = entry.responses && typeof entry.responses === "object" ? Object.keys(entry.responses).length : 0;
          return {
            id: entry.id || `${endpoint.key}-${index}`,
            title: text(entry.title || plan?.title || plan?.summary || `${endpoint.label.replace(/s$/, "")} record`),
            subtitle: [dateText(entry.surveyDate || entry.createdAt || entry.updatedAt), entry.overallScore !== undefined && entry.overallScore !== null ? `Score: ${entry.overallScore}` : "", entry.status ? text(entry.status) : "", responses ? `${responses} responses` : ""].filter(Boolean).join(" · "),
            badge: entry.status ? text(entry.status) : undefined,
          };
        });
        return <RecordListSection key={endpoint.key} title={endpoint.label} items={rows} empty="No records yet." />;
      })}
      <Card><Text style={styles.help}>Detailed survey responses remain available on the web application. Use the list above to review dates, scores and solution plan status for this participant.</Text></Card>
    </StackScreen>
  );
}

const styles = StyleSheet.create({ help: { fontSize: 12.5, color: UI.muted, lineHeight: 19 } });
