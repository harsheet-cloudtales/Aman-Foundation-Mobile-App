import React, { useState } from "react";
import { StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { AppSidebar } from "./AppSidebar";

/**
 * Global authenticated shell: header + sidebar + footer around the tab
 * navigator. Mirrors the web app's LayoutWrapper.
 *
 * Safe-area padding is applied to the chrome wrapper only; the sidebar is a
 * sibling of it so its overlay covers the full screen and it can apply its
 * own insets.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

      <View
        style={[
          styles.safeContent,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <AppHeader onMenuOpen={() => setSidebarOpen(true)} />
        <View style={styles.content}>{children}</View>
        <AppFooter />
      </View>

      <AppSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f8fafc" },
  safeContent: { flex: 1 },
  content: { flex: 1 },
});
