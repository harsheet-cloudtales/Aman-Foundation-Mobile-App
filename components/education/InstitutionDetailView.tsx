import { FieldList, RecordListSection, dateText, nameOf, text, type ListRowModel } from "@/components/records/RecordSections";
import { Badge, Card, ErrorNotice, LoadingState, SegmentedControl, StackScreen, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export default function InstitutionDetailView({ kind }: { kind: "school" | "centre" }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isSchool = kind === "school";
  const endpoint = isSchool ? `/api/schools/${id}` : `/api/after-school-centres/${id}`;
  const studentPrefix = isSchool ? "/student" : "/after-school-student";
  const [record, setRecord] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("overview");

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try { setRecord((await api.get<{ success: boolean; data: Record<string, any> }>(endpoint)).data); }
    catch (err) { setError(errorMessage(err, `Could not load ${isSchool ? "school" : "centre"}.`)); }
    finally { setLoading(false); }
  }, [endpoint, isSchool]);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <StackScreen title={isSchool ? "School" : "After School Centre"} onBack={() => router.back()}><LoadingState /></StackScreen>;
  if (!record || error) return <StackScreen title={isSchool ? "School" : "After School Centre"} onBack={() => router.back()}><ErrorNotice message={error || "Not found."} onRetry={() => void load()} /></StackScreen>;

  const students: ListRowModel[] = (record.students || []).map((student: any) => ({
    id: student.id, title: student.name, subtitle: [student.studentId, student.grade, student.gender, student.status].filter(Boolean).join(" · "),
    onPress: () => router.push(`${studentPrefix}/${student.id}` as never),
  }));
  const fellows: ListRowModel[] = (record.fellows || []).map((entry: any) => {
    const fellow = entry.fellow || entry;
    return { id: entry.id || fellow.id, title: nameOf(fellow, "Fellow"), subtitle: [fellow.email, fellow.phone || fellow.mobile].filter(Boolean).join(" · "), onPress: fellow.id ? () => router.push(`/fellow/${fellow.id}` as never) : undefined };
  });
  const managers: ListRowModel[] = (record.programManagers || []).map((entry: any) => ({
    id: entry.id || entry.user?.id, title: nameOf(entry.user || entry, "Staff"), subtitle: [entry.user?.role?.displayName || entry.user?.role?.name, entry.user?.email].filter(Boolean).join(" · "),
  }));
  const programs: ListRowModel[] = (record.programs || []).map((entry: any) => ({
    id: entry.id || entry.program?.id, title: nameOf(entry.program || entry, "Program"), subtitle: [entry.program?.duration, entry.program?.status].filter(Boolean).join(" · "), badge: entry.program?.status || entry.status || undefined,
  }));
  const attendanceRows: ListRowModel[] = Array.isArray(record.attendance) ? record.attendance.map((entry: any, index: number) => ({ id: entry.id || String(index), title: text(entry.date || entry.month || `Record ${index + 1}`), subtitle: text(entry.status || entry.present || entry.value) })) : [];
  const derivedStudents = record.totalEnrolled ?? record.enrolled ?? students.length;
  const ratio = record.genderRatio || { male: 0, female: 0, other: 0 };
  const ratioTotal = Math.max(1, Number(ratio.male || 0) + Number(ratio.female || 0) + Number(ratio.other || 0));

  return (
    <StackScreen title={isSchool ? "School Profile" : "Centre Profile"} subtitle={record.name} onBack={() => router.back()} onRefresh={() => void load()}>
      <View style={styles.identity}>
        <View style={styles.avatar}><MaterialIcons name={isSchool ? "school" : "cottage"} size={25} color={UI.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{record.name}</Text>
          <Text style={styles.sub}>{isSchool ? record.principalName || "Principal not set" : record.coordinatorName || record.principalName || "Coordinator not set"}</Text>
          <Text style={styles.sub}>{record.location || record.address || "—"}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}><Text style={styles.statLabel}>STUDENTS</Text><Text style={styles.statValue}>{derivedStudents}</Text></View>
        <View style={styles.statBox}><Text style={styles.statLabel}>FELLOWS</Text><Text style={styles.statValue}>{fellows.length}</Text></View>
        <View style={styles.statBox}><Text style={styles.statLabel}>PROGRAMS</Text><Text style={styles.statValue}>{programs.length}</Text></View>
      </View>

      <SegmentedControl value={tab} onChange={setTab} options={[{ label: "Overview", value: "overview" }, { label: "Students", value: "students" }, { label: "People", value: "people" }, { label: "Programs", value: "programs" }]} />

      {tab === "overview" ? (
        <>
          <Card>
            <Text style={styles.sectionTitle}>Institution Details</Text>
            <FieldList fields={[
              { label: isSchool ? "UDISE code" : "Centre code", value: text(isSchool ? record.udiseCode : record.code || record.centreCode) },
              { label: isSchool ? "Principal" : "Coordinator", value: text(isSchool ? record.principalName : record.coordinatorName || record.principalName) },
              { label: "Location", value: text(record.location || record.address) },
              { label: "District", value: text(record.district) },
              { label: "State", value: text(record.state) },
              { label: isSchool ? "School strength" : "Total capacity", value: record.totalStudents !== null && record.totalStudents !== undefined ? String(record.totalStudents) : "" },
              { label: "Students enrolled through Aman", value: String(derivedStudents) },
            ]} />
          </Card>
          <Card>
            <Text style={styles.sectionTitle}>Centre Metrics</Text>
            <View style={styles.metricRow}>
              <View style={styles.metricBox}><Text style={styles.metricLabel}>TOTAL ENROLLED</Text><Text style={styles.metricValue}>{derivedStudents}</Text></View>
              <View style={styles.metricBox}><Text style={styles.metricLabel}>PROGRAMS</Text><Text style={styles.metricValue}>{programs.length}</Text></View>
              <View style={styles.metricBox}><Text style={styles.metricLabel}>FELLOWS</Text><Text style={styles.metricValue}>{fellows.length}</Text></View>
            </View>
          </Card>
          <Card>
            <Text style={styles.sectionTitle}>Gender Ratio</Text>
            <View style={styles.ratioBar}>
              <View style={{ width: `${(Number(ratio.male || 0) / ratioTotal) * 100}%`, backgroundColor: "#3b82f6", height: 8 }} />
              <View style={{ width: `${(Number(ratio.female || 0) / ratioTotal) * 100}%`, backgroundColor: "#ec4899", height: 8 }} />
              <View style={{ width: `${(Number(ratio.other || 0) / ratioTotal) * 100}%`, backgroundColor: "#94a3b8", height: 8 }} />
            </View>
            <View style={styles.ratioLegend}><Text style={styles.ratioText}>Male {Number(ratio.male || 0)}</Text><Text style={styles.ratioText}>Female {Number(ratio.female || 0)}</Text><Text style={styles.ratioText}>Other {Number(ratio.other || 0)}</Text></View>
          </Card>
          <RecordListSection title="Daily Attendance" items={attendanceRows} empty="No attendance summary is available for this institution." />
        </>
      ) : null}

      {tab === "students" ? (
        <>
          <Card>
            <Text style={styles.sectionTitle}>Enrolled Students</Text>
            <FieldList fields={[{ label: "Total enrolled", value: String(derivedStudents) }, { label: "Shown below", value: String(students.length) }]} />
          </Card>
          <RecordListSection title="Enrolled Students" items={students} empty="No enrolled students found." />
        </>
      ) : null}

      {tab === "people" ? (
        <>
          <RecordListSection title="Assigned Fellows" items={fellows} empty="No fellows are assigned yet." />
          <RecordListSection title="Assigned Staff" items={managers} empty="No programme managers are assigned yet." />
        </>
      ) : null}

      {tab === "programs" ? <RecordListSection title="Active Programs" items={programs} empty="No education programs are linked yet." /> : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#e6f2ef", alignItems: "center", justifyContent: "center" },
  name: { fontSize: 21, fontWeight: "800", color: UI.text },
  sub: { fontSize: 12, color: UI.muted, marginTop: 2 },
  statsRow: { flexDirection: "row", gap: 8, marginBottom: 4 },
  statBox: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: UI.border, borderRadius: 10, padding: 10 },
  statLabel: { fontSize: 8.5, fontWeight: "800", letterSpacing: 0.4, color: UI.muted },
  statValue: { fontSize: 18, fontWeight: "800", color: UI.text, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: UI.text, marginBottom: 8 },
  metricRow: { flexDirection: "row", gap: 7 },
  metricBox: { flex: 1, backgroundColor: "#f8fafc", borderRadius: 9, padding: 9 },
  metricLabel: { fontSize: 8, fontWeight: "800", color: UI.muted, letterSpacing: 0.4 },
  metricValue: { fontSize: 16, fontWeight: "800", color: UI.text, marginTop: 2 },
  ratioBar: { flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: "#f1f5f9" },
  ratioLegend: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  ratioText: { fontSize: 11.5, color: UI.muted },
});
