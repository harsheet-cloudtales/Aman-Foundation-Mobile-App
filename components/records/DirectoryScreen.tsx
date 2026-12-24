import {
  Badge,
  Card,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
  statusTone,
} from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { recordsApi } from "@/lib/services/records";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

export interface DirectoryCard {
  title: string;
  subtitle?: string;
  meta?: string[];
  badge?: string;
}

interface Props<T> {
  title: string;
  subtitle: string;
  endpoint: string;
  routePrefix: string;
  emptyTitle: string;
  emptyMessage: string;
  icon?: string;
  searchPlaceholder?: string;
  searchText: (item: T) => string;
  toCard: (item: T) => DirectoryCard;
  headerRight?: React.ReactNode;
  onRefreshHook?: number;
}

/**
 * Shared API-backed directory used by education, livelihood and participant
 * modules. Cards open a full detail screen; no list rows are hardcoded.
 */
export default function DirectoryScreen<T extends { id: string }>({
  title,
  subtitle,
  endpoint,
  routePrefix,
  emptyTitle,
  emptyMessage,
  icon = "folder-open",
  searchPlaceholder = "Search...",
  searchText,
  toCard,
  headerRight,
}: Props<T>) {
  const router = useRouter();
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await recordsApi.list<T>(endpoint);
      setItems(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Could not load records."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [endpoint]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => searchText(item).toLowerCase().includes(query));
  }, [items, search, searchText]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}
    >
      <PageHeader title={title} subtitle={subtitle} right={headerRight} />
      <View style={styles.searchRow}>
        <MaterialIcons name="search" size={20} color={UI.muted} />
        <TextInput value={search} onChangeText={setSearch} placeholder={searchPlaceholder} placeholderTextColor="#94a3b8" style={styles.searchInput} />
      </View>

      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading ? <LoadingState label={`Loading ${title.toLowerCase()}...`} /> : null}
      {!loading && !error && filtered.length === 0 ? (
        <EmptyState icon={icon} title={emptyTitle} message={items.length ? "Try a different search." : emptyMessage} />
      ) : null}

      {!loading && filtered.map((item) => {
        const card = toCard(item);
        return (
          <Card key={item.id} onPress={() => router.push(`${routePrefix}/${item.id}` as never)}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{card.title}</Text>
                {card.subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{card.subtitle}</Text> : null}
              </View>
              {card.badge ? <Badge label={card.badge} tone={statusTone(card.badge)} /> : null}
            </View>
            {card.meta?.length ? (
              <View style={styles.metaRow}>
                {card.meta.filter(Boolean).map((entry, index) => (
                  <Text key={index} style={styles.metaText}>• {entry}</Text>
                ))}
              </View>
            ) : null}
            <View style={styles.chevron}>
              <MaterialIcons name="chevron-right" size={18} color="#94a3b8" />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  searchRow: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderWidth: 1,
    borderColor: UI.border, borderRadius: 10, paddingHorizontal: 12, marginBottom: 12,
  },
  searchInput: { flex: 1, height: 44, fontSize: 14, color: UI.text },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: UI.text },
  subtitle: { fontSize: 13, color: UI.muted, marginTop: 4, lineHeight: 18 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 9 },
  metaText: { fontSize: 12, color: UI.muted },
  chevron: { position: "absolute", right: 8, bottom: 8 },
});
