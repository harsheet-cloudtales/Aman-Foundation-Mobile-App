import { LoadingState, StackScreen } from "@/components/ui/kit";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect } from "react";

/**
 * Legacy route kept for deep links. Claims are created/edited in an in-shell
 * modal on the Reimbursement Management screen.
 */
export default function NewReimbursementScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = typeof params.id === "string" && params.id ? params.id : null;

  useEffect(() => {
    const query = editId
      ? `scope=mine&edit=${encodeURIComponent(editId)}`
      : "scope=mine&new=1";
    router.replace(`/Reimbursement Management?${query}` as never);
  }, [editId, router]);

  return (
    <StackScreen inShell title={editId ? "Edit Reimbursement Claim" : "New Reimbursement Claim"}>
      <LoadingState label="Opening claim form..." />
    </StackScreen>
  );
}
