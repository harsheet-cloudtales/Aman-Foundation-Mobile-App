import { AppShell } from "@/components/layout/AppShell";
import { Stack } from "expo-router";
import React from "react";

/**
 * Reimbursement detail/legacy routes keep the authenticated app chrome
 * (global header, sidebar and footer) like the web app's layout wrapper.
 */
export default function ReimbursementLayout() {
  return (
    <AppShell>
      <Stack screenOptions={{ headerShown: false }} />
    </AppShell>
  );
}
