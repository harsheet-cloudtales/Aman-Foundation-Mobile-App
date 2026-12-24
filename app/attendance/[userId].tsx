import { AttendanceDetailScreen } from "@/components/attendance/AttendanceDetailScreen";
import { useLocalSearchParams } from "expo-router";
import React from "react";

export default function AttendanceDetailRoute() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <AttendanceDetailScreen userId={String(userId || "")} />;
}
