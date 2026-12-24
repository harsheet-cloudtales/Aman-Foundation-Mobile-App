import { Avatar } from "@/components/ui/Avatar";
import { PdfViewerModal } from "@/components/ui/PdfViewerModal";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { AppColors } from "@/constants/appTheme";
import { getApiBaseUrl } from "@/lib/api";
import {
  getAssignedSchool,
  getAssignedStudents,
  getClassGrades,
  getFellowLocation,
} from "@/lib/fellows";
import { resolveMediaUrl } from "@/lib/media";
import { formatRoleLabel } from "@/lib/roles";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AssignedStudentsModal } from "./AssignedStudentsModal";

const FRAMEWORK_PDF_PATH = "/docs/Learning-Leadership-Progression-Framework.pdf";

/**
 * Fellow profile hero, a direct port of the web page's header section:
 * stacked avatar/name/location/student link on phones, six-field info grid and
 * the Learning Framework action. Owns the lightbox, assigned-students and PDF
 * modals that the hero triggers.
 */
export function FellowHero({
  fellow,
  personDetails,
}: {
  fellow: Record<string, any>;
  personDetails: Record<string, any>;
}) {
  const [studentsOpen, setStudentsOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  const assignedSchool = getAssignedSchool(fellow);
  const fellowLocation = getFellowLocation(fellow);
  const assignedStudents = getAssignedStudents(fellow);
  const studentCount = assignedStudents.length;
  const classGrades = useMemo(() => getClassGrades(assignedStudents), [assignedStudents]);
  const manager = personDetails.manager || null;
  const resolvedAvatar = resolveMediaUrl(fellow.avatar);
  const frameworkPdfUrl = `${getApiBaseUrl()}${FRAMEWORK_PDF_PATH}`;

  const reportsTo = manager
    ? `${manager.name}${manager.role ? ` (${formatRoleLabel(manager.role)})` : ""}`
    : "No manager / top level";

  return (
    <>
      <View style={styles.card}>
        <View style={styles.blob} pointerEvents="none" />

        <View style={{ gap: 24 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!resolvedAvatar}
            onPress={() => setLightboxOpen(true)}
            style={styles.avatarFrame}
            accessibilityLabel="Fellow avatar"
          >
            <Avatar
              src={fellow.avatar}
              name={fellow.name}
              size={88}
              backgroundColor={AppColors.surfaceContainerHigh}
              color={AppColors.onSurfaceVariant}
            />
          </TouchableOpacity>

          <View style={{ paddingTop: 8 }}>
            <Text style={styles.name}>{fellow.name || "Fellow"}</Text>

            <View style={styles.locationRow}>
              <MaterialIcons name="location-on" size={16} color={AppColors.primary} />
              <Text style={styles.locationText}>{fellowLocation || "—"}</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.studentsLink}
                onPress={() => setStudentsOpen(true)}
                accessibilityLabel="View assigned students"
              >
                <Text style={styles.studentsLinkText}>
                  {studentCount} Assigned {studentCount === 1 ? "Student" : "Students"}
                </Text>
                <MaterialIcons name="arrow-forward" size={15} color={AppColors.primary} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Email: </Text>
                {fellow.email ? (
                  <Text
                    style={styles.infoLink}
                    onPress={() => void Linking.openURL(`mailto:${fellow.email}`)}
                  >
                    {fellow.email}
                  </Text>
                ) : (
                  "—"
                )}
              </Text>

              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Username: </Text>
                {personDetails.username ? `@${personDetails.username}` : "—"}
              </Text>

              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Emergency Contact: </Text>
                {personDetails.emergencyContactName || "—"}
                {personDetails.emergencyContactPhone ? (
                  <Text> · </Text>
                ) : null}
                {personDetails.emergencyContactPhone ? (
                  <Text
                    style={styles.infoLink}
                    onPress={() =>
                      void Linking.openURL(`tel:${personDetails.emergencyContactPhone}`)
                    }
                  >
                    {personDetails.emergencyContactPhone}
                  </Text>
                ) : null}
              </Text>

              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Assigned School: </Text>
                {assignedSchool ? assignedSchool.name : "Unassigned"}
              </Text>

              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Class Grades: </Text>
                {classGrades.length > 0 ? classGrades.join(", ") : "—"}
              </Text>

              <Text style={styles.infoText}>
                <Text style={styles.infoLabel}>Reports To: </Text>
                {reportsTo}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.frameworkButton}
            onPress={() => setPdfOpen(true)}
          >
            <MaterialIcons name="book" size={18} color={AppColors.onSurface} />
            <Text style={styles.frameworkButtonText}>Learning Framework</Text>
          </TouchableOpacity>
        </View>
      </View>

      <AssignedStudentsModal
        visible={studentsOpen}
        onClose={() => setStudentsOpen(false)}
        fellowName={fellow.name}
        students={assignedStudents}
      />

      <PhotoLightbox
        visible={lightboxOpen}
        src={resolvedAvatar}
        alt="Fellow photo"
        onClose={() => setLightboxOpen(false)}
      />

      <PdfViewerModal
        visible={pdfOpen}
        onClose={() => setPdfOpen(false)}
        pdfUrl={frameworkPdfUrl}
        title="Learning & Leadership Progression Framework"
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
    marginBottom: 32,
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
    top: -100,
    right: -100,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  avatarFrame: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderColor: AppColors.surface,
    backgroundColor: AppColors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#191c1d",
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  name: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: AppColors.onSurface,
    textTransform: "capitalize",
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 8,
    rowGap: 2,
    marginBottom: 16,
  },
  locationText: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "500",
    color: AppColors.onSurfaceVariant,
    flexShrink: 1,
  },
  studentsLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  studentsLinkText: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "600",
    color: AppColors.primary,
  },
  infoText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    color: "#64748b",
  },
  infoLabel: {
    fontWeight: "700",
    color: AppColors.onSurface,
  },
  infoLink: {
    fontWeight: "600",
    color: AppColors.primary,
  },
  actionsRow: {
    marginTop: 32,
    alignSelf: "flex-end",
  },
  frameworkButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AppColors.surfaceContainer,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  frameworkButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: AppColors.onSurface,
  },
});
