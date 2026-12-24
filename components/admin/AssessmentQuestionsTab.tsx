import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AssessmentTemplatesModal } from "@/components/education/student-detail/AssessmentTemplatesModal";
import { useToast } from "@/context/ToastContext";
import { ADMIN } from "./theme";
import { AdminButton } from "./AdminUI";

export function AssessmentQuestionsTab() {
  const toast = useToast();
  const [open, setOpen] = useState(false);

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.heading}>Assessment Questions</Text>
        <Text style={styles.description}>
          Manage the Reading Fluency (RF/FLN), Social-Emotional Learning (SEL), and subject
          assessment questions used across all student assessments.
        </Text>
        <Text style={styles.note}>
          Admin can always edit. Assigned program staff can edit the question banks for their
          schools. Only Admin can delete a question, and questions that already have responses
          cannot be deleted.
        </Text>
        <AdminButton
          title="Manage Questions"
          icon="edit-note"
          onPress={() => setOpen(true)}
          style={styles.button}
        />
      </View>

      <AssessmentTemplatesModal
        visible={open}
        onClose={() => setOpen(false)}
        onNotify={(message, tone) => {
          if (tone === "error") toast.error(message);
          else toast.success(message);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ADMIN.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ADMIN.border,
    padding: 18,
  },
  heading: { color: ADMIN.text, fontSize: 18, fontWeight: "900" },
  description: { color: ADMIN.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  note: { color: ADMIN.muted, fontSize: 11.5, lineHeight: 18, marginTop: 12 },
  button: { alignSelf: "flex-start", marginTop: 16, borderRadius: 999 },
});
