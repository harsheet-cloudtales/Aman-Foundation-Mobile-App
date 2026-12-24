import { useAuth } from "@/lib/useAuth";
import { Stack, usePathname, useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

const PUBLIC_ROUTES = ["/login", "/registration", "/forgot-password"];

function normalizePath(path?: string | null) {
  return decodeURIComponent(path || "").replace(/\/+$/, "") || "/";
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
  const promptedUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isPublic) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, isPublic, router]);

  // Web-app parity: after login or session restore, open the profile modal
  // once per signed-in session when mandatory personal details are missing.
  useEffect(() => {
    if (!isAuthenticated) {
      promptedUserId.current = null;
      return;
    }
    if (isLoading || isPublic || !user?.profileIncomplete) return;
    if (normalizePath(pathname) === "/profile") return;
    if (promptedUserId.current === user.id) return;

    promptedUserId.current = user.id;
    router.replace({
      pathname: "/profile",
      params: { tab: "personal-details", edit: "1", complete: "1" },
    });
  }, [isAuthenticated, isLoading, isPublic, pathname, router, user]);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#006857" />
      </View>
    );
  }

  if (!isAuthenticated && !isPublic) return null;

  return <>{children}</>;
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <AuthGate>
        <Stack screenOptions={{ headerShown: false }} />
      </AuthGate>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#f8f9fa" },
});
