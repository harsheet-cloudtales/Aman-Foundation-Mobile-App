import { KpiCard } from "@/components/dashboard/KpiCard";
import { ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { getDashboardKpiConfig } from "@/lib/navigation";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

// Mirrors KPI_DEFINITIONS where group === "livelihood" in the web app:
// Participants, Farm Programs, Non-Farm Programs, Integrated Programs.
const LIVELIHOOD_KPI_KEYS = [
  "beneficiaries",
  "farmPrograms",
  "nonFarmPrograms",
  "integratedPrograms",
];

const TONES: Record<
  string,
  { color: string; soft: string }
> = {
  emerald: { color: "#047857", soft: "#d1fae5" },
  amber: { color: "#b45309", soft: "#fef3c7" },
  primary: { color: "#006857", soft: "#e6f2ef" },
  indigo: { color: "#4338ca", soft: "#e0e7ff" },
};

const CARDS = [
  {
    key: "farm",
    icon: "agriculture",
    title: "Farm Programs",
    description:
      "Cultivation-based initiatives: sugarcane, maize, rice, and other crops. Track land allocation, crop stages, yields, and revenue per participant.",
    action: "Manage Farm Programs",
    tone: "emerald",
    route: "/livelihood_sugarcane_cultivation",
  },
  {
    key: "non-farm",
    icon: "pets",
    title: "Non-Farm Programs",
    description:
      "Livestock and allied activities: goat rearing, fish farming, poultry, and more. Track asset distribution, ROI, health events, and growth metrics.",
    action: "Manage Non-Farm Programs",
    tone: "amber",
    route: "/livelihood_goat_rearing_1",
  },
  {
    key: "integrated",
    icon: "account-tree",
    title: "Integrated Programs",
    description:
      "Programs that combine Farm and Non-Farm activities — for example sugarcane cultivation with goat rearing — and enrol a household in several components at once.",
    action: "Manage Integrated Programs",
    tone: "indigo",
    route: "/livelihood_integrated_programs",
  },
  {
    key: "participants",
    icon: "diversity-3",
    title: "Participant Master",
    description:
      "Central database for all program participants. View complete profiles, program history, resilience scoring, and cross-module engagement data.",
    action: "Open Registry",
    tone: "primary",
    route: "/beneficiary_master_profile",
  },
];

export function LivelihoodHubScreen() {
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
        api
          .get<{ success: boolean; data: { kpiKeys?: string[] | null } }>("/api/dashboard/config")
          .catch(() => ({ success: false, data: {} as { kpiKeys?: string[] | null } })),
      ]);
      setKpis(kpiResponse.data?.kpis || {});
      setKpiKeys(configResponse.data?.kpiKeys ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load livelihood KPIs.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const config = getDashboardKpiConfig(user?.roleName, kpiKeys).filter((kpi) =>
    LIVELIHOOD_KPI_KEYS.includes(kpi.key),
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load(true);
          }}
          colors={[UI.primary]}
        />
      }
    >
      <TouchableOpacity onPress={() => router.push("/" as never)} style={styles.backLink} activeOpacity={0.7}>
        <MaterialIcons name="arrow-back" size={15} color="#64748b" />
        <Text style={styles.backText}>BACK TO DASHBOARD</Text>
      </TouchableOpacity>

      <View style={styles.hero}>
        <View style={styles.heroBadge}>
          <MaterialIcons name="agriculture" size={15} color={UI.primary} />
          <Text style={styles.heroBadgeText}>LIVELIHOOD HUB</Text>
        </View>
        <Text style={styles.title}>Livelihood Management</Text>
        <Text style={styles.description}>
          Oversee and optimize community economic development programs across Farm (cultivation-based) and
          Non-Farm (livestock &amp; allied) categories, with a central registry for all program participants.
        </Text>
      </View>

      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading && !kpis ? <LoadingState label="Loading livelihood overview..." /> : null}
      {config.length > 0 ? (
        <View style={styles.kpiGrid}>
          {config.map((kpi) => (
            <View key={kpi.key} style={styles.kpiCell}>
              <KpiCard kpi={kpi} value={kpis?.[kpi.key]} />
            </View>
          ))}
        </View>
      ) : null}

      {CARDS.map((card) => {
        const tone = TONES[card.tone] || TONES.primary;
        return (
          <TouchableOpacity
            key={card.key}
            activeOpacity={0.8}
            style={styles.card}
            onPress={() => router.push(card.route as never)}
          >
            <View style={[styles.cardGlow, { backgroundColor: `${tone.color}0D` }]} />
            <View style={[styles.cardIcon, { backgroundColor: tone.soft }]}>
              <MaterialIcons name={card.icon as never} size={27} color={tone.color} />
            </View>
            <Text style={[styles.cardTitle, { color: tone.color }]}>{card.title}</Text>
            <Text style={styles.cardDescription}>{card.description}</Text>
            <View style={styles.cardAction}>
              <Text style={[styles.cardActionText, { color: tone.color }]}>{card.action}</Text>
              <MaterialIcons name="arrow-forward" size={17} color={tone.color} />
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 32 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 12 },
  backText: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7, color: "#64748b" },
  hero: { marginBottom: 16 },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    backgroundColor: "#e6f2ef",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 10,
  },
  heroBadgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6, color: UI.primary },
  title: { fontSize: 26, fontWeight: "800", color: UI.text, letterSpacing: -0.4, lineHeight: 32 },
  description: { fontSize: 13.5, color: "#475569", lineHeight: 21, marginTop: 8 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 0, marginBottom: 4 },
  kpiCell: { width: "48.5%" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 18,
    minHeight: 205,
    overflow: "hidden",
    marginBottom: 14,
  },
  cardGlow: { position: "absolute", width: 120, height: 120, borderRadius: 60, right: -48, top: -48 },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  cardTitle: { fontSize: 18, fontWeight: "700", marginBottom: 6 },
  cardDescription: { fontSize: 13, color: "#475569", lineHeight: 20, flex: 1 },
  cardAction: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 14 },
  cardActionText: { fontSize: 13, fontWeight: "700" },
});
