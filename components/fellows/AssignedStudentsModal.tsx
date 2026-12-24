import { Avatar } from "@/components/ui/Avatar";
import { WebModal } from "@/components/ui/WebModal";
import type { AssignedStudent } from "@/lib/fellows";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export function AssignedStudentsModal({
  visible,
  onClose,
  fellowName,
  students,
}: {
  visible: boolean;
  onClose: () => void;
  fellowName?: string | null;
  students: AssignedStudent[];
}) {
  const router = useRouter();
  const count = students.length;

  return (
    <WebModal
      visible={visible}
      title="Assigned Students"
      subtitle={`${fellowName || "Fellow"} · ${count} ${count === 1 ? "student" : "students"}`}
      onClose={onClose}
    >
      {count === 0 ? (
        <Text style={styles.emptyText}>No students have been assigned to this fellow yet.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {students.map((student) => (
            <TouchableOpacity
              key={student.id}
              activeOpacity={0.75}
              style={styles.row}
              onPress={() => {
                if (!student.id) return;
                onClose();
                router.push(`/student/${student.id}` as never);
              }}
            >
              <Avatar
                src={student.photoUrl}
                name={student.name}
                size={36}
                backgroundColor="#00846e"
                color="#f4fffa"
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name}>{student.name || "Student"}</Text>
                <Text style={styles.meta}>
                  {student.studentId || "—"} · {student.grade || "—"} ·{" "}
                  {student.school?.name || "Unassigned"}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color="#3d4945" />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  emptyText: {
    fontSize: 13,
    color: "#3d4945",
    textAlign: "center",
    paddingVertical: 28,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
  },
  name: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  meta: { fontSize: 11, color: "#3d4945", marginTop: 2, lineHeight: 15 },
});
