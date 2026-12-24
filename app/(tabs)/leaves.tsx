import { LeaveApplicationScreen } from "@/components/leaves/LeaveApplicationScreen";
import { LeaveManagementScreen } from "@/components/leaves/LeaveManagementScreen";
import { SegmentedControl, UI } from "@/components/ui/kit";
import { NO_SELF_APPLY_ROLES, canReviewLeaves } from "@/lib/leavePermissions";
import { normalizeRoleCode } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

type LeaveMode = "management" | "mine";

export default function LeavesScreen() {
  const { user } = useAuth();
  const canReview = canReviewLeaves(user?.roleName);
  const isNoSelfApplyRole = NO_SELF_APPLY_ROLES.includes(normalizeRoleCode(user?.roleName));
  const showModeSwitch = canReview && !isNoSelfApplyRole;
  const [mode, setMode] = useState<LeaveMode>("management");
  const [autoApply, setAutoApply] = useState(false);

  const activeMode: LeaveMode = canReview
    ? showModeSwitch
      ? mode
      : "management"
    : "mine";

  return (
    <View style={styles.root}>
      {showModeSwitch ? (
        <View style={styles.switcher}>
          <SegmentedControl
            value={activeMode}
            onChange={(value) => {
              setAutoApply(false);
              setMode(value as LeaveMode);
            }}
            options={[
              { label: "Leave Management", value: "management" },
              { label: "My Leaves", value: "mine" },
            ]}
          />
        </View>
      ) : null}
      {activeMode === "management" && canReview ? (
        <LeaveManagementScreen
          onApply={() => {
            setAutoApply(true);
            setMode("mine");
          }}
        />
      ) : (
        <LeaveApplicationScreen
          autoApply={autoApply}
          onAutoApplied={() => setAutoApply(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.background },
  switcher: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: UI.background },
});
