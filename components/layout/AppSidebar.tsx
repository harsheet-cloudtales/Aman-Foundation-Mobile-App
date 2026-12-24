import { AppColors, toneStyle } from "@/constants/appTheme";
import { formatRoleLabel } from "@/lib/roles";
import { getSidebarSections, type NavLink } from "@/lib/navigation";
import { useAuth } from "@/lib/useAuth";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const LOGO = require("../../assets/images/logo.jpeg");
const { width } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(width * 0.82, 320);

const FOLDER_SECTIONS = ["education", "fellow-observations", "livelihood"];

const normalize = (path?: string | null) =>
  decodeURIComponent(path || "")
    .replace(/\/+$/, "")
    .trim() || "/";

export function AppSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, can, logout } = useAuth();
  const params = useGlobalSearchParams<{ scope?: string }>();
  const currentScope = typeof params.scope === "string" ? params.scope : null;

  const isActive = (route: string) => {
    const [path, query = ""] = route.split("?");
    if (normalize(pathname) !== normalize(path)) return false;
    const linkScope = new URLSearchParams(query).get("scope");
    if (!linkScope) return true;
    return currentScope === linkScope;
  };

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loggingOut, setLoggingOut] = useState(false);

  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;

  const sections = getSidebarSections(user?.roleName, can);

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: open ? 0 : -DRAWER_WIDTH,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [open, slideAnim]);

  useEffect(() => {
    const activeSection = sections.find((section) =>
      section.links.some((link) => isActive(link.route)),
    );
    if (!activeSection) return;
    setExpanded((prev) =>
      prev[activeSection.id]
        ? prev
        : { ...prev, [activeSection.id]: true },
    );
    // Only react to route/role changes; `sections` is rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, currentScope, user?.roleName]);

  const navigate = (route: string) => {
    onClose();
    router.push(route as never);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      onClose();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  };

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((part) => part.charAt(0))
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "U";

  const renderLink = (link: NavLink, subtle = false) => {
    const active = isActive(link.route);
    return (
      <TouchableOpacity
        key={link.key}
        style={[
          styles.item,
          subtle ? styles.subItem : null,
          active ? styles.itemActive : null,
        ]}
        onPress={() => navigate(link.route)}
      >
        <MaterialIcons
          name={link.icon as never}
          size={subtle ? 17 : 20}
          color={active ? "#ffffff" : subtle ? "#64748b" : "#334155"}
        />
        <Text
          style={[
            styles.itemText,
            subtle ? styles.subItemText : null,
            active ? styles.itemTextActive : null,
          ]}
          numberOfLines={2}
        >
          {link.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View
      pointerEvents={open ? "auto" : "none"}
      style={StyleSheet.absoluteFill}
    >
      {open && <Pressable style={styles.overlay} onPress={onClose} />}

      <Animated.View
        style={[
          styles.drawer,
          {
            width: DRAWER_WIDTH,
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom,
            transform: [{ translateX: slideAnim }],
          },
        ]}
      >
        <View style={styles.brandRow}>
          <Image source={LOGO} style={styles.brandLogo} resizeMode="contain" />
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <MaterialIcons name="close" size={22} color="#64748b" />
          </TouchableOpacity>
        </View>

        <View style={styles.userCard}>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name || "Guest User"}
            </Text>
            <Text style={styles.userRole} numberOfLines={1}>
              {user?.roleDisplayName || formatRoleLabel(user?.roleName)}
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.menuContent}
        >
          {sections.map((section) => {
            const isFolder = FOLDER_SECTIONS.includes(section.id);

            if (!isFolder) {
              return (
                <View key={section.id} style={styles.directGroup}>
                  {section.links.map((link) => renderLink(link))}
                </View>
              );
            }

            const isOpen = Boolean(expanded[section.id]);
            const hasActiveChild = section.links.some((link) =>
              isActive(link.route),
            );
            const iconStyle = toneStyle(
              section.id === "education"
                ? "emerald"
                : section.id === "livelihood"
                  ? "amber"
                  : "teal",
            );

            return (
              <View key={section.id} style={styles.folder}>
                <TouchableOpacity
                  style={styles.folderButton}
                  onPress={() =>
                    setExpanded((prev) => ({
                      ...prev,
                      [section.id]: !prev[section.id],
                    }))
                  }
                >
                  <View style={styles.folderLeft}>
                    <View
                      style={[
                        styles.folderIcon,
                        { backgroundColor: iconStyle.bg },
                      ]}
                    >
                      <MaterialIcons
                        name={
                          (section.id === "education"
                            ? "school"
                            : section.id === "livelihood"
                              ? "agriculture"
                              : "rate-review") as never
                        }
                        size={18}
                        color={iconStyle.fg}
                      />
                    </View>
                    <Text
                      style={[
                        styles.folderText,
                        hasActiveChild ? styles.folderTextActive : null,
                      ]}
                    >
                      {section.title}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={isOpen ? "expand-less" : "expand-more"}
                    size={20}
                    color="#94a3b8"
                  />
                </TouchableOpacity>

                {isOpen && (
                  <View style={styles.folderChildren}>
                    {section.links.map((link) => renderLink(link, true))}
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={loggingOut}
          >
            <Ionicons name="log-out-outline" size={20} color={AppColors.rose} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(2,6,23,0.45)",
  },
  drawer: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "#ffffff",
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 8, height: 0 },
    elevation: 18,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  brandLogo: { width: 150, height: 56 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f1f5f9",
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#f0fdf4",
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#d1fae5",
    alignItems: "center",
    justifyContent: "center",
  },
  userAvatarText: {
    fontSize: 13,
    fontWeight: "800",
    color: AppColors.primary,
  },
  userName: { fontSize: 14, fontWeight: "700", color: "#0f172a" },
  userRole: { fontSize: 11, color: "#64748b", marginTop: 2 },
  menuContent: { paddingBottom: 12 },
  directGroup: { marginBottom: 2 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 2,
  },
  itemActive: { backgroundColor: AppColors.primary },
  itemText: { flex: 1, fontSize: 14, fontWeight: "600", color: "#334155" },
  itemTextActive: { color: "#ffffff" },
  subItem: { paddingVertical: 9, paddingLeft: 14 },
  subItemText: { fontSize: 13, fontWeight: "500" },
  folder: { marginBottom: 2 },
  folderButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  folderLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  folderIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  folderText: { fontSize: 14, fontWeight: "600", color: "#334155" },
  folderTextActive: { color: AppColors.primary },
  folderChildren: {
    marginLeft: 16,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: "#d1fae5",
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 10,
    paddingBottom: 6,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  logoutText: { fontSize: 14, fontWeight: "700", color: AppColors.rose },
});
