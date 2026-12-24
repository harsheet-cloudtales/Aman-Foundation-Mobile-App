import { KpiCard } from "@/components/dashboard/KpiCard";
import { Card, ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { getDashboardKpiConfig } from "@/lib/navigation";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const EDUCATION_KEYS = ["fellows", "students", "schools", "afterSchoolStudents", "afterSchools"];
const MODULES = [
  { key: "fellows", route: "/education_fellows_module", icon: "groups", color: "#006857", title: "Fellows Module", description: "Track professional development and monitor the placement and performance of our educational fellows across all operating regions." },
  { key: "students", route: "/education_students_module", icon: "face-3", color: "#964900", title: "Students Module", description: "Analyze student learning outcomes, track attendance metrics, and evaluate the long-term impact of our interventions on individual student trajectories." },
  { key: "schools", route: "/education_schools_module", icon: "domain", color: "#006857", title: "Schools Module", description: "Maintain institutional profiles, assess infrastructure improvements, and manage relationships with partner schools and local educational authorities." },
  { key: "after-school-students", route: "/after-school-students", icon: "groups-2", color: "#964900", title: "After School Students", description: "Manage after school learners enrolled at our community learning centres — track attendance, learning outcomes, and centre linkages." },
  { key: "after-school-centres", route: "/after-school-centres", icon: "meeting-room", color: "#565d5f", title: "After School Centres", description: "Oversee community learning centres, monitor infrastructure, and coordinate after-school programs and local staff." },
  { key: "pta", route: "/education_pta_programs", icon: "handshake", color: "#006857", title: "PTA & Programs", description: "Coordinate parent-teacher associations, long-running education programs and community meetings across all schools and centres." },
];

export default function EducationHubScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [kpis, setKpis] = useState<Record<string, number> | null>(null);
  const [kpiKeys, setKpiKeys] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [kpiResponse, configResponse] = await Promise.all([
        api.get<{ success: boolean; data: { kpis: Record<string, number> } }>("/api/dashboard/kpis"),
        api.get<{ success: boolean; data: { kpiKeys?: string[] | null } }>("/api/dashboard/config").catch(() => ({ success: false, data: {} as any })),
      ]);
      setKpis(kpiResponse.data?.kpis || {});
      setKpiKeys(configResponse.data?.kpiKeys ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to load education KPIs."); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const isFellow = String(user?.roleName || "").toUpperCase() === "FELLOW";
  const config = getDashboardKpiConfig(user?.roleName, kpiKeys).filter((kpi) => EDUCATION_KEYS.includes(kpi.key));
  const modules = MODULES.map((module) => module.key === "fellows" && isFellow
    ? { ...module, route: "/profile", icon: "account-circle", title: "My Profile", description: "View your school assignment, classroom performance evaluations, and manage your teaching goals." }
    : module);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}>
      <TouchableOpacity onPress={() => router.push("/" as never)} style={styles.backLink}>
        <MaterialIcons name="arrow-back" size={15} color={UI.primary} />
        <Text style={styles.backText}>BACK TO DASHBOARD</Text>
      </TouchableOpacity>
      <View style={styles.hero}>
        <View style={styles.heroBadge}><MaterialIcons name="hub" size={15} color={UI.primary} /><Text style={styles.heroBadgeText}>CENTRAL HUB</Text></View>
        <Text style={styles.title}>Education Management</Text>
        <Text style={styles.description}>Oversee, evaluate, and scale our educational initiatives. This central module provides a unified view of our impact across fellows, students, institutional partnerships, and community programs.</Text>
      </View>

      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading && !kpis ? <LoadingState label="Loading education overview..." /> : null}
      {config.length ? (
        <View style={styles.kpiGrid}>
          {config.map((kpi) => <View key={kpi.key} style={styles.kpiCell}><KpiCard kpi={kpi} value={kpis?.[kpi.key]} /></View>)}
        </View>
      ) : null}

      {modules.map((module) => (
        <Card key={module.title} style={styles.moduleCard} onPress={() => router.push(module.route as never)}>
          <View style={[styles.cornerBlob, { backgroundColor: `${module.color}0D` }]} />
          <View style={[styles.moduleIcon, { backgroundColor: `${module.color}14` }]}><MaterialIcons name={module.icon as never} size={27} color={module.color} /></View>
          <Text style={styles.moduleTitle}>{module.title}</Text>
          <Text style={styles.moduleDescription}>{module.description}</Text>
          <View style={styles.moduleAction}><Text style={[styles.moduleActionText, { color: module.color }]}>Access Module</Text><MaterialIcons name="arrow-forward" size={17} color={module.color} /></View>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 12 },
  backText: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7, color: UI.primary },
  hero: { marginBottom: 16 },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", backgroundColor: "#e6f2ef", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10 },
  heroBadgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6, color: UI.primary },
  title: { fontSize: 26, fontWeight: "800", color: UI.text, letterSpacing: -0.4, lineHeight: 32 },
  description: { fontSize: 13.5, color: "#475569", lineHeight: 21, marginTop: 8 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginBottom: 4 },
  kpiCell: { width: "48%" },
  moduleCard: { padding: 18, minHeight: 205, overflow: "hidden", marginBottom: 14 },
  cornerBlob: { position: "absolute", width: 120, height: 120, borderRadius: 60, right: -48, top: -48 },
  moduleIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 13 },
  moduleTitle: { fontSize: 18, fontWeight: "700", color: UI.text, marginBottom: 6 },
  moduleDescription: { fontSize: 13, color: "#475569", lineHeight: 20, flex: 1 },
  moduleAction: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 14 },
  moduleActionText: { fontSize: 13, fontWeight: "700" },
});
