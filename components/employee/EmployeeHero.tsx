import { Avatar } from "@/components/ui/Avatar";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { formatDate } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import { formatRoleLabel } from "@/lib/roles";
import type { EmployeeDetail } from "@/lib/services/employees";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";

/**
 * Profile header card from aman_foundation/src/app/hr/[id]/page.js:
 * avatar (opens lightbox), name, role/department, employee ID, inactive state
 * and the Edit Details action for users with employee write permission.
 */
export function EmployeeHero({
  employee,
  canWrite,
  onEdit,
}: {
  employee: EmployeeDetail;
  canWrite: boolean;
  onEdit: () => void;
}) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const { width } = useWindowDimensions();
  const stacked = width < 480;
  const displayName = employee.name || employee.username || "Unnamed employee";
  const initials = displayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
  const inactiveDate = employee.inactiveSince || employee.dateOfLeaving;
  const resolvedAvatar = resolveMediaUrl(employee.avatar);
  const inactive = employee.status === "INACTIVE";

  return (
    <>
      <View style={styles.card}>
        <View style={styles.blob} pointerEvents="none" />

        <View style={[styles.topRow, stacked && styles.topRowStacked]}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!resolvedAvatar}
            onPress={() => setLightboxOpen(true)}
            style={styles.avatarFrame}
            accessibilityLabel="View employee photo"
          >
            <Avatar
              src={employee.avatar}
              name={displayName}
              fallback={initials}
              size={96}
              backgroundColor="#e7e8e9"
              color="#3d4945"
            />
          </TouchableOpacity>

          <View style={[styles.identity, stacked && styles.identityStacked]}>
            <Text style={[styles.name, stacked && styles.nameStacked]}>{displayName}</Text>

            <View style={[styles.roleLine, stacked && styles.roleLineStacked]}>
              <Text style={styles.roleText}>{formatRoleLabel(employee.role)}</Text>
              <View style={styles.dot} />
              <Text style={styles.departmentText}>
                {employee.department || "Unassigned"}
              </Text>
            </View>

            {employee.employeeId ? (
              <Text style={[styles.employeeId, stacked && styles.employeeIdStacked]}>
                {employee.employeeId}
              </Text>
            ) : null}

            {inactive ? (
              <View style={[styles.inactivePill, stacked && { alignSelf: "center" }]}>
                <MaterialIcons name="person-off" size={14} color="#e11d48" />
                <Text style={styles.inactiveText}>
                  {inactiveDate ? `Inactive since ${formatDate(inactiveDate)}` : "Inactive"}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {canWrite ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onEdit}
            style={[styles.editButton, stacked && { alignSelf: "center" }]}
          >
            <MaterialIcons name="edit" size={18} color="#ffffff" />
            <Text style={styles.editButtonText}>Edit Details</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <PhotoLightbox
        visible={lightboxOpen}
        src={resolvedAvatar}
        alt="Employee photo"
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#f3f4f5",
    padding: 20,
    marginBottom: 20,
    overflow: "hidden",
    position: "relative",
    shadowColor: "#191c1d",
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  blob: {
    position: "absolute",
    top: -110,
    right: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  topRowStacked: { flexDirection: "column", alignItems: "center", gap: 14 },
  identity: { flex: 1, minWidth: 0 },
  identityStacked: { alignItems: "center", width: "100%" },
  nameStacked: { textAlign: "center" },
  roleLineStacked: { justifyContent: "center" },
  employeeIdStacked: { textAlign: "center" },
  avatarFrame: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 4,
    borderColor: "#f8f9fa",
    backgroundColor: "#e7e8e9",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#191c1d",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  name: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    color: "#191c1d",
    textTransform: "capitalize",
  },
  roleLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  roleText: { fontSize: 13, fontWeight: "600", color: "#006857" },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1" },
  departmentText: { fontSize: 13, color: "#3d4945" },
  employeeId: {
    fontSize: 11,
    fontWeight: "600",
    color: "#94a3b8",
    marginTop: 8,
  },
  inactivePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(244,63,94,0.1)",
  },
  inactiveText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#e11d48",
    textTransform: "uppercase",
  },
  editButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#006857",
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  editButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
});
