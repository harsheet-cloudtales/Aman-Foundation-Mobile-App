import { api } from "@/lib/api";
import { resolveNotificationRoute } from "@/lib/notificationRoutes";
import { formatDisplayDate } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface NotificationItem {
  id: string;
  type?: string | null;
  title: string;
  message?: string | null;
  link?: string | null;
  read: boolean;
  createdAt: string;
}

interface NotificationsResponse {
  success: boolean;
  data: NotificationItem[];
  unreadCount: number;
}

const relativeTime = (value?: string | null) => {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDisplayDate(value);
};

export function NotificationBell() {
  const { token } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const response = await api.get<NotificationsResponse>("/api/notifications");
      if (response?.success) {
        setNotifications(response.data || []);
        setUnreadCount(response.unreadCount || 0);
      }
    } catch {
      // Notification failures should never break the header.
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const initial = setTimeout(() => void load(), 0);
    const interval = setInterval(() => void load(), 60000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      subscription.remove();
    };
  }, [token, load]);

  const markRead = async (item: NotificationItem) => {
    if (item.read) return;
    setNotifications((prev) =>
      prev.map((entry) =>
        entry.id === item.id ? { ...entry, read: true } : entry,
      ),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await api.patch(`/api/notifications/${item.id}`, { read: true });
    } catch {
      // Keep the optimistic state; the next poll reconciles it.
    }
  };

  const handleItem = async (item: NotificationItem) => {
    await markRead(item);
    const route = resolveNotificationRoute(item.link);
    if (route) {
      setOpen(false);
      router.push(route as never);
    }
  };

  const deleteOne = async (item: NotificationItem) => {
    setNotifications((prev) => prev.filter((entry) => entry.id !== item.id));
    if (!item.read) setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await api.remove(`/api/notifications/${item.id}`);
    } catch {
      void load();
    }
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((entry) => ({ ...entry, read: true })));
    setUnreadCount(0);
    try {
      await api.patch("/api/notifications", { action: "markAllRead" });
    } catch {
      void load();
    }
  };

  const deleteAll = async () => {
    setNotifications([]);
    setUnreadCount(0);
    try {
      await api.remove("/api/notifications", { all: true });
    } catch {
      void load();
    }
  };

  return (
    <View>
      <TouchableOpacity
        style={styles.iconButton}
        onPress={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
        accessibilityLabel="Notifications"
      >
        <MaterialIcons
          name={unreadCount > 0 ? "notifications-active" : "notifications-none"}
          size={22}
          color="#475569"
        />
        {unreadCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {unreadCount > 99 ? "99+" : unreadCount}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setOpen(false)}
          />
          <View style={[styles.panel, { top: insets.top + 54 }]}>
            <View style={styles.panelHeader}>
              <View style={styles.panelTitleRow}>
                <Text style={styles.panelTitle}>Notifications</Text>
                {unreadCount > 0 ? (
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>{unreadCount} new</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.panelActions}>
                <TouchableOpacity
                  onPress={markAllRead}
                  disabled={unreadCount === 0}
                >
                  <Text
                    style={[
                      styles.actionText,
                      unreadCount === 0 && styles.actionDisabled,
                    ]}
                  >
                    Mark all read
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={deleteAll}
                  disabled={notifications.length === 0}
                >
                  <Text
                    style={[
                      styles.actionText,
                      { color: "#f43f5e" },
                      notifications.length === 0 && styles.actionDisabled,
                    ]}
                  >
                    Delete all
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.list}>
              {loading && notifications.length === 0 ? (
                <View style={styles.emptyBox}>
                  <ActivityIndicator size="small" color="#1a7a5e" />
                </View>
              ) : notifications.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons
                    name="notifications-off"
                    size={30}
                    color="#cbd5e1"
                  />
                  <Text style={styles.emptyText}>{"You're all caught up."}</Text>
                </View>
              ) : (
                notifications.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.row,
                      !item.read && styles.rowUnread,
                    ]}
                    onPress={() => void handleItem(item)}
                    activeOpacity={0.75}
                  >
                    <MaterialIcons
                      name={item.read ? "mark-email-read" : "notifications-active"}
                      size={18}
                      color={item.read ? "#94a3b8" : "#0d9488"}
                      style={{ marginTop: 2 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowTitle,
                          !item.read && styles.rowTitleUnread,
                        ]}
                        numberOfLines={2}
                      >
                        {item.title}
                      </Text>
                      {item.message ? (
                        <Text style={styles.rowMessage} numberOfLines={3}>
                          {item.message}
                        </Text>
                      ) : null}
                      <Text style={styles.rowTime}>
                        {relativeTime(item.createdAt)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.rowDelete}
                      onPress={(event) => {
                        event.stopPropagation();
                        void deleteOne(item);
                      }}
                      accessibilityLabel="Delete notification"
                    >
                      <MaterialIcons name="close" size={16} color="#94a3b8" />
                    </TouchableOpacity>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 1,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    backgroundColor: "#f43f5e",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#ffffff",
  },
  badgeText: { color: "#fff", fontSize: 8, fontWeight: "800" },
  modalRoot: { flex: 1, backgroundColor: "rgba(15,23,42,0.2)" },
  panel: {
    position: "absolute",
    left: 12,
    right: 12,
    maxHeight: "72%",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  panelHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  panelTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  panelTitle: { fontSize: 14, fontWeight: "800", color: "#0f172a" },
  newBadge: {
    backgroundColor: "#f0fdfa",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  newBadgeText: { fontSize: 9, fontWeight: "800", color: "#0f766e" },
  panelActions: {
    flexDirection: "row",
    gap: 16,
    marginTop: 6,
  },
  actionText: { fontSize: 10, fontWeight: "700", color: "#0d9488" },
  actionDisabled: { color: "#cbd5e1" },
  list: { maxHeight: 480 },
  emptyBox: { alignItems: "center", paddingVertical: 30, gap: 6 },
  emptyText: { fontSize: 11, color: "#94a3b8" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#f8fafc",
  },
  rowUnread: { backgroundColor: "#f0fdfa" },
  rowTitle: { fontSize: 12, fontWeight: "600", color: "#475569" },
  rowTitleUnread: { fontWeight: "800", color: "#0f172a" },
  rowMessage: { fontSize: 10.5, color: "#64748b", marginTop: 2, lineHeight: 15 },
  rowTime: { fontSize: 9, color: "#94a3b8", marginTop: 4 },
  rowDelete: { padding: 2 },
  unreadDot: {
    position: "absolute",
    right: 6,
    bottom: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#14b8a6",
  },
});
