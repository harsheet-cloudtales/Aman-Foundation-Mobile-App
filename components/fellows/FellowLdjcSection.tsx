import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/format";
import { LDJC_STATUS, LDJC_STATUS_LABELS } from "@/lib/ldjc";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { LdjcFormModal } from "./LdjcFormModal";

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  DRAFT: { bg: "#edeeef", fg: "#3d4945" },
  SUBMITTED: { bg: "#fc820c", fg: "#5e2c00" },
  REVIEWED: { bg: "#fef3c7", fg: "#92400e" },
  PARTIALLY_LOCKED: { bg: "#fef3c7", fg: "#78350f" },
  LOCKED: { bg: "#7cf8da", fg: "#00201a" },
};

/** LDJC tab list + create/edit/review modal + delete confirmation. */
export function FellowLdjcSection({
  fellowId,
  records,
  canManage,
  canFinalize,
  canDelete,
  onSaved,
  onDeleted,
  variant = "detail",
}: {
  fellowId: string;
  records: any[];
  canManage: boolean;
  canFinalize: boolean;
  canDelete: boolean;
  onSaved: (updated: any) => void;
  onDeleted: (id: string) => void;
  variant?: "detail" | "profile";
}) {
  const isProfile = variant === "profile";
  const toast = useToast();
  const pager = usePagination(records, 10);
  const [showForm, setShowForm] = useState(false);
  const [editingLdjc, setEditingLdjc] = useState<any>(null);
  const [reviewingLdjc, setReviewingLdjc] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  const openCreate = () => {
    setEditingLdjc(null);
    setReviewingLdjc(null);
    setShowForm(true);
  };

  const openCard = (sheet: any) => {
    setEditingLdjc(sheet);
    setReviewingLdjc(sheet);
    setShowForm(true);
  };

  const openReview = (sheet: any) => {
    setEditingLdjc(sheet);
    setReviewingLdjc(sheet);
    setShowForm(true);
  };

  const openEditOrView = (sheet: any) => {
    setEditingLdjc(sheet);
    setReviewingLdjc(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingLdjc(null);
    setReviewingLdjc(null);
  };

  const handleSaved = (updated: any) => {
    onSaved(updated);
    closeForm();
  };

  const renderActionButton = (sheet: any, status: string) => {
    if (canFinalize && status !== LDJC_STATUS.LOCKED) {
      return (
        <TouchableOpacity activeOpacity={0.7} onPress={() => openReview(sheet)} hitSlop={6}>
          <Text style={styles.linkText}>Write Review</Text>
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => openEditOrView(sheet)}
        hitSlop={6}
        style={styles.iconLinkRow}
      >
        <MaterialIcons
          name={status === LDJC_STATUS.LOCKED || !canManage ? "visibility" : "edit"}
          size={16}
          color="#006857"
        />
        <Text style={styles.linkText}>
          {status === LDJC_STATUS.LOCKED || !canManage ? "View" : "Edit"}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderDeleteButton = (sheet: any) => {
    if (!canDelete) return null;
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setDeleteTarget(sheet)}
        style={{ padding: 2 }}
        accessibilityLabel="Delete LDJC"
      >
        <MaterialIcons name="delete" size={18} color="#3d4945" />
      </TouchableOpacity>
    );
  };

  const deleteLdjc = async (target: any) => {
    try {
      const response = await api.del<{ success: boolean }>(
        `/api/fellows/${fellowId}/ldjc/${target.id}`,
      );
      if (response.success === false) throw new Error("Failed to delete LDJC");
      onDeleted(target.id);
      toast.success("LDJC deleted successfully!");
    } catch (err) {
      console.error("Failed to delete LDJC:", err);
      toast.error(errorMessage(err, "Failed to delete LDJC"));
    }
  };

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, isProfile && styles.profileSectionTitle]}>
          LDJC (Leadership Development Journey Conversation)
        </Text>
        {canManage ? (
          <TouchableOpacity activeOpacity={0.8} style={styles.createButton} onPress={openCreate}>
            <MaterialIcons name="add" size={16} color="#ffffff" />
            <Text style={styles.createButtonText}>Create New LDJC</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {records.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {isProfile
              ? 'No LDJC entries yet. Click "Create New LDJC" to start.'
              : 'No LDJC entries have been created yet. Click "Create New LDJC" to start.'}
          </Text>
        </View>
      ) : (
        pager.pageItems.map((sheet) => {
            const status = String(sheet.status || LDJC_STATUS.DRAFT);
            const statusStyle = STATUS_STYLES[status] || STATUS_STYLES[LDJC_STATUS.DRAFT];
            const statusLabel = (LDJC_STATUS_LABELS[status] || status).toUpperCase();
            const midYearLocked =
              status === LDJC_STATUS.LOCKED || Boolean(sheet.midYearLockedAt);
            const endYearLocked =
              status === LDJC_STATUS.LOCKED || Boolean(sheet.endYearLockedAt);

            return (
              <View key={sheet.id} style={styles.recordCard}>
                <View style={styles.recordTop}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={styles.recordMain}
                    onPress={() => openCard(sheet)}
                  >
                    <View style={styles.recordTitleRow}>
                      <Text style={[styles.recordTitle, isProfile && styles.profileRecordTitle]}>
                        LDJC
                      </Text>
                      <Text style={styles.recordDate}>{formatDate(sheet.date)}</Text>
                    </View>
                    {sheet.portfolioLink ? (
                      <Text style={styles.portfolioText} numberOfLines={1}>
                        Portfolio linked
                      </Text>
                    ) : null}
                  </TouchableOpacity>

                  <View style={styles.recordActions}>
                    {isProfile ? renderActionButton(sheet, status) : null}
                    <View
                      style={[
                        styles.statusPill,
                        isProfile && styles.profileStatusPill,
                        { backgroundColor: statusStyle.bg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          isProfile && styles.profileStatusPillText,
                          { color: statusStyle.fg },
                        ]}
                      >
                        {statusLabel}
                      </Text>
                    </View>
                    {!isProfile ? renderActionButton(sheet, status) : null}
                    {renderDeleteButton(sheet)}
                  </View>
                </View>

                <View style={styles.lockPillsRow}>
                  <View
                    style={[styles.lockPill, midYearLocked && styles.lockPillLocked]}
                  >
                    <Text
                      style={[
                        styles.lockPillText,
                        isProfile && styles.profileLockPillText,
                        midYearLocked && styles.lockPillTextLocked,
                      ]}
                    >
                      Mid-Year: {midYearLocked ? "Locked" : "Open"}
                    </Text>
                  </View>
                  <View
                    style={[styles.lockPill, endYearLocked && styles.lockPillLocked]}
                  >
                    <Text
                      style={[
                        styles.lockPillText,
                        isProfile && styles.profileLockPillText,
                        endYearLocked && styles.lockPillTextLocked,
                      ]}
                    >
                      End-of-Year: {endYearLocked ? "Locked" : "Open"}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })
      )}

      <Pagination
        currentPage={pager.currentPage}
        totalPages={pager.totalPages}
        totalItems={records.length}
        perPage={10}
        onPageChange={pager.setCurrentPage}
      />

      {showForm ? (
        <LdjcFormModal
          fellowId={fellowId}
          ldjcData={editingLdjc}
          isManager={Boolean(canFinalize && reviewingLdjc)}
          locked={editingLdjc?.status === LDJC_STATUS.LOCKED}
          canFinalize={canFinalize}
          canContribute={canManage}
          onClose={closeForm}
          onSave={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete LDJC"
        message="Are you sure you want to delete this LDJC entry? This action is permanent and cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          if (target) void deleteLdjc(target);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#191c1d",
    flex: 1,
  },
  profileSectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#006857",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  createButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 32,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    lineHeight: 24,
    color: "#3d4945",
    textAlign: "center",
  },
  recordCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 24,
    marginBottom: 24,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  recordTop: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  recordMain: { flex: 1, minWidth: 160 },
  recordTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  recordTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#191c1d",
  },
  profileRecordTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  recordDate: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "400",
    color: "#3d4945",
  },
  portfolioText: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: "#006857",
  },
  recordActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  statusPill: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  profileStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  profileStatusPillText: {
    fontSize: 11,
    lineHeight: 15,
  },
  linkText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#006857",
  },
  iconLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  lockPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  lockPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: "#edeeef",
  },
  lockPillLocked: { backgroundColor: "#7cf8da" },
  lockPillText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    color: "#3d4945",
  },
  profileLockPillText: {
    fontSize: 11,
    lineHeight: 15,
  },
  lockPillTextLocked: { color: "#00201a" },
});
