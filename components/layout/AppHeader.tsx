import { AppColors, toneStyle } from "@/constants/appTheme";
import { Avatar } from "@/components/ui/Avatar";
import { NotificationBell } from "./NotificationBell";
import { formatRoleLabel } from "@/lib/roles";
import { getSearchItems, type SearchItem } from "@/lib/navigation";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const LOGO = require("../../assets/images/logo.jpeg");

export function AppHeader({ onMenuOpen }: { onMenuOpen: () => void }) {
  const { user, can, logout } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const roleLabel = user?.roleDisplayName || formatRoleLabel(user?.roleName);

  const searchItems = useMemo(
    () => getSearchItems(user?.roleName, can),
    [user?.roleName, can],
  );

  const filtered: SearchItem[] = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? searchItems.filter(
          (item) =>
            item.label.toLowerCase().includes(needle) ||
            item.category.toLowerCase().includes(needle),
        )
      : searchItems;
    return list.slice(0, 20);
  }, [query, searchItems]);

  const go = (route: string) => {
    setSearchOpen(false);
    setQuery("");
    router.push(route as never);
  };

  const handleLogout = async () => {
    setAccountOpen(false);
    await logout();
    router.replace("/login");
  };

  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onMenuOpen}
        accessibilityLabel="Open navigation menu"
      >
        <MaterialIcons name="menu" size={24} color="#475569" />
      </TouchableOpacity>

      <View style={styles.brand}>
        <Image source={LOGO} style={styles.brandLogo} resizeMode="contain" />
      </View>

      <View style={styles.headerRight}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => setSearchOpen(true)}
          accessibilityLabel="Search"
        >
          <MaterialIcons name="search" size={22} color="#475569" />
        </TouchableOpacity>

        <NotificationBell />

        <TouchableOpacity
          onPress={() => setAccountOpen(true)}
          accessibilityLabel="Open account menu"
        >
          <Avatar
            src={user?.avatar as string | null}
            name={user?.name}
            size={34}
            style={{ marginLeft: 4 }}
          />
        </TouchableOpacity>
      </View>

      {/* Account menu */}
      <Modal
        visible={accountOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAccountOpen(false)}
      >
        <Pressable
          style={[styles.accountOverlay, { paddingTop: insets.top + 8 }]}
          onPress={() => setAccountOpen(false)}
        >
          <View style={styles.accountCard}>
            <View style={styles.accountHeader}>
              <Text style={styles.accountName} numberOfLines={1}>
                {user?.name || "Guest User"}
              </Text>
              <Text style={styles.accountEmail} numberOfLines={1}>
                {user?.email || "no-email@amanfoundation.org"}
              </Text>
              <Text style={styles.accountRole}>{roleLabel}</Text>
            </View>

            <TouchableOpacity
              style={styles.accountItem}
              onPress={() => {
                setAccountOpen(false);
                router.push("/profile" as never);
              }}
            >
              <MaterialIcons name="person-outline" size={20} color="#64748b" />
              <Text style={styles.accountItemText}>My Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.accountItem, styles.accountLogout]}
              onPress={handleLogout}
            >
              <MaterialIcons name="logout" size={20} color={AppColors.rose} />
              <Text style={[styles.accountItemText, { color: AppColors.rose }]}>
                Logout
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Search */}
      <Modal
        visible={searchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSearchOpen(false)}
      >
        <View style={[styles.searchOverlay, { paddingTop: insets.top + 10 }]}>
          <View style={styles.searchCard}>
            <View style={styles.searchRow}>
              <MaterialIcons name="search" size={20} color="#94a3b8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search pages, tabs & forms..."
                placeholderTextColor="#94a3b8"
                value={query}
                onChangeText={setQuery}
                autoFocus
                autoCorrect={false}
                returnKeyType="search"
              />
              <TouchableOpacity
                onPress={() => {
                  setSearchOpen(false);
                  setQuery("");
                }}
              >
                <MaterialIcons name="close" size={20} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.searchResults}
              keyboardShouldPersistTaps="handled"
            >
              {filtered.length === 0 ? (
                <Text style={styles.searchEmpty}>
                  {query
                    ? `No results found for "${query}"`
                    : "No results found"}
                </Text>
              ) : (
                filtered.map((item) => {
                  const iconStyle = toneStyle("teal");
                  return (
                    <TouchableOpacity
                      key={`${item.route}|${item.label}`}
                      style={styles.searchResult}
                      onPress={() => go(item.route)}
                    >
                      <View
                        style={[
                          styles.searchIconBox,
                          { backgroundColor: iconStyle.bg },
                        ]}
                      >
                        <MaterialIcons
                          name={item.icon as never}
                          size={18}
                          color={iconStyle.fg}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.searchResultTitle}>
                          {item.label}
                        </Text>
                        <Text style={styles.searchResultCategory}>
                          {item.category}
                        </Text>
                      </View>
                      <MaterialIcons
                        name="chevron-right"
                        size={20}
                        color="#cbd5e1"
                      />
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 4,
  },
  brandLogo: { width: 92, height: 36 },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  accountOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.25)",
    alignItems: "flex-end",
    paddingTop: 64,
    paddingRight: 12,
  },
  accountCard: {
    width: 260,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    paddingVertical: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  accountHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  accountName: { fontSize: 14, fontWeight: "700", color: "#0f172a" },
  accountEmail: { fontSize: 11, color: "#64748b", marginTop: 2 },
  accountRole: {
    fontSize: 10,
    fontWeight: "800",
    color: AppColors.primary,
    letterSpacing: 1,
    marginTop: 6,
  },
  accountItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  accountItemText: { fontSize: 14, fontWeight: "600", color: "#334155" },
  accountLogout: { borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  searchOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.35)",
    paddingTop: 70,
    paddingHorizontal: 16,
  },
  searchCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    overflow: "hidden",
    maxHeight: "75%",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    height: 48,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  searchInput: { flex: 1, fontSize: 15, color: "#0f172a" },
  searchResults: { maxHeight: 380 },
  searchEmpty: {
    textAlign: "center",
    color: "#94a3b8",
    paddingVertical: 24,
    fontSize: 13,
  },
  searchResult: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  searchResultTitle: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  searchResultCategory: { fontSize: 11, color: "#94a3b8", marginTop: 1 },
});
