import { formatDate } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/**
 * Read-only profile details card list, a direct port of the web app's
 * `BasicDetailsView.js` (same sections, visibility rules, labels and fallbacks).
 */

function Row({ label, value }: { label: string; value?: React.ReactNode }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.rowValue}>{empty ? "—" : value}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.grid}>{children}</View>
    </View>
  );
}

function ReportingSection({
  manager,
  directReports,
}: {
  manager: any;
  directReports: any[] | undefined;
}) {
  const reports = Array.isArray(directReports) ? directReports : [];
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Reporting Lines</Text>
      <View style={{ gap: 12 }}>
        <View style={styles.reportCard}>
          <Text style={styles.reportCardLabel}>REPORTS TO</Text>
          {manager ? (
            <View style={{ marginTop: 6 }}>
              <Text style={styles.reportName}>{manager.name}</Text>
              <Text style={styles.reportRole}>{formatRoleLabel(manager.role)}</Text>
            </View>
          ) : (
            <Text style={styles.italicText}>No manager / top level</Text>
          )}
        </View>

        <View style={styles.reportCard}>
          <View style={styles.reportHeader}>
            <Text style={styles.reportCardLabel}>PEOPLE REPORTING TO YOU</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{reports.length}</Text>
            </View>
          </View>
          {reports.length === 0 ? (
            <Text style={[styles.italicText, { marginTop: 6 }]}>No one reports to you</Text>
          ) : (
            <View style={{ marginTop: 10, gap: 8 }}>
              {reports.map((report: any) => (
                <View key={report.id} style={styles.reportRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.reportName}>{report.name}</Text>
                    <Text style={styles.reportRole}>{formatRoleLabel(report.role)}</Text>
                  </View>
                  {report.status ? (
                    <View
                      style={[
                        styles.statusBadge,
                        report.status === "ACTIVE"
                          ? { backgroundColor: "rgba(16,185,129,0.1)" }
                          : { backgroundColor: "rgba(244,63,94,0.1)" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          { color: report.status === "ACTIVE" ? "#047857" : "#be123c" },
                        ]}
                      >
                        {String(report.status).toUpperCase()}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

export function FellowBasicDetailsView({ person }: { person: Record<string, any> | null }) {
  if (!person) return null;

  const roleName = person.role?.name || person.role;
  const isFellow = roleName === "FELLOW";
  const hasEmployment = Boolean(
    person.employeeId ||
      person.department ||
      person.dateOfJoining ||
      (!isFellow && person.username),
  );
  const hasExit = Boolean(person.dateOfLeaving || person.resignationReason || person.inactiveSince);

  return (
    <View>
      {hasEmployment ? (
        <Section title="Employment">
          {!isFellow ? <Row label="Username" value={person.username} /> : null}
          <Row label="Employee ID" value={person.employeeId} />
          <Row label="Department" value={person.department} />
          <Row label="Role" value={formatRoleLabel(person.role)} />
          <Row
            label="Date of Joining"
            value={person.dateOfJoining ? formatDate(person.dateOfJoining) : ""}
          />
          <Row label="Status" value={person.status} />
          {person.status === "INACTIVE" ? (
            <Row
              label="Inactive Since"
              value={formatDate(person.inactiveSince || person.dateOfLeaving)}
            />
          ) : null}
        </Section>
      ) : null}

      {!isFellow && (person.manager !== undefined || person.directReports !== undefined) ? (
        <ReportingSection manager={person.manager} directReports={person.directReports} />
      ) : null}

      {hasExit ? (
        <Section title="Exit Details">
          <Row
            label="Date of Leaving"
            value={person.dateOfLeaving ? formatDate(person.dateOfLeaving) : ""}
          />
          <Row label="Reason for Leaving" value={person.resignationReason} />
        </Section>
      ) : null}

      <Section title="Personal">
        <Row label="Email" value={person.email} />
        <Row label="Phone" value={person.mobile || person.phone} />
        <Row
          label="Highest Qualification"
          value={
            person.highestQualification === "Other" && person.highestQualificationDetail
              ? `Other — ${person.highestQualificationDetail}`
              : person.highestQualification
          }
        />
        <Row label="Gender" value={person.gender} />
        <Row label="Date of Birth" value={person.dob ? formatDate(person.dob) : ""} />
        <Row label="Marital Status" value={person.maritalStatus} />
        <Row label="Blood Group" value={person.bloodGroup} />
        <Row label="State" value={person.state} />
        <Row label="District" value={person.district} />
        <Row label="Block" value={person.block} />
        <Row label="City / Village" value={person.village} />
        <Row label="Nearby Landmark" value={person.landmark} />
        <Row label="Address" value={person.address} />
      </Section>

      {!isFellow ? (
        <Section title="Emergency Contact">
          <Row label="Contact Name" value={person.emergencyContactName} />
          <Row label="Contact Phone" value={person.emergencyContactPhone} />
        </Section>
      ) : null}

      <Section title="Government IDs">
        <Row label="Aadhaar Number" value={person.aadharNumber} />
        <Row label="PAN Card" value={person.panCard} />
        <Row label="Voter ID" value={person.voterId} />
      </Section>

      <Section title="Bank Details">
        <Row label="Bank Name" value={person.bankName} />
        <Row label="Account Number" value={person.bankAccountNo} />
        <Row label="IFSC Code" value={person.bankIfsc} />
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    marginBottom: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: "#191c1d",
    marginBottom: 12,
  },
  grid: { gap: 12 },
  row: { minWidth: 0 },
  rowLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d4945",
    marginBottom: 2,
  },
  rowValue: {
    fontSize: 14,
    lineHeight: 19,
    color: "#191c1d",
  },
  italicText: {
    fontSize: 14,
    lineHeight: 19,
    fontStyle: "italic",
    color: "#3d4945",
    marginTop: 6,
  },
  reportCard: {
    backgroundColor: "rgba(243,244,245,0.4)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    padding: 14,
  },
  reportCardLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d4945",
  },
  reportHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  countPill: {
    backgroundColor: "rgba(0,104,87,0.1)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  countPillText: { fontSize: 12, fontWeight: "700", color: "#006857" },
  reportName: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  reportRole: { fontSize: 12, color: "#3d4945", marginTop: 2 },
  reportRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#f3f4f5",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  statusBadgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.4 },
});
