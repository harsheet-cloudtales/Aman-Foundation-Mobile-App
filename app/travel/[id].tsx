import { LoadingState } from "@/components/ui/kit";
import { isAdminRole } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect } from "react";
import { View } from "react-native";

/**
 * The web app has no travel request detail page; every action lives on the
 * Travel or Travel Management list. Keep this route only so old links and
 * notification URLs land on the right list instead of a dead request page.
 */
export default function LegacyTravelRedirect() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { user, can, isInitializing } = useAuth();

  useEffect(() => {
    if (isInitializing) return;
    if (!user) {
      router.replace("/login" as never);
      return;
    }

    const isAdmin = isAdminRole(user.roleName);

    if (id === "manage") {
      if (isAdmin || can("travel-management", "READ")) {
        router.replace("/travel_management" as never);
      } else {
        router.replace("/" as never);
      }
      return;
    }

    if (!isAdmin && can("travel", "READ")) {
      router.replace("/travel" as never);
      return;
    }

    if (isAdmin || can("travel-management", "READ")) {
      router.replace("/travel_management" as never);
      return;
    }

    router.replace("/" as never);
  }, [can, id, isInitializing, router, user]);

  return (
    <View style={{ flex: 1, backgroundColor: "#f8f9fa" }}>
      <LoadingState label="Redirecting..." />
    </View>
  );
}
