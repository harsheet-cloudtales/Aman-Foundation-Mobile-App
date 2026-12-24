import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";

/**
 * Centered danger confirm dialog matching the web app's ConfirmActionModal /
 * ConfirmDeleteModal (used by the Monthly Planner before deleting a task).
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmText = "Delete",
  cancelText = "Cancel",
  variant = "danger",
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
  onClose: () => void;
  onConfirm: () => void;
}) {
  const isPrimary = variant === "primary";
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable style={styles.overlay} onPress={onClose} />
        <View style={styles.card}>
          <View
            style={[
              styles.iconCircle,
              isPrimary && styles.iconCirclePrimary,
            ]}
          >
            <MaterialIcons
              name={isPrimary ? "swap-horiz" : "warning"}
              size={30}
              color={isPrimary ? "#006857" : "#e11d48"}
            />
          </View>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
          </View>
          <View style={{ gap: 8, alignSelf: "stretch" }}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.button,
                isPrimary ? styles.primaryButton : styles.deleteButton,
              ]}
              onPress={() => {
                onConfirm();
                onClose();
              }}
            >
              <Text style={styles.deleteButtonText}>{confirmText}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.button, styles.cancelButton]}
              onPress={onClose}
            >
              <Text style={styles.cancelButtonText}>{cancelText}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  card: {
    width: "100%",
    maxWidth: 384,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 24,
    alignItems: "center",
    gap: 24,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 18,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(244,63,94,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconCirclePrimary: { backgroundColor: "rgba(0,104,87,0.1)" },
  title: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: "700",
    color: "#0f172a",
    textAlign: "center",
  },
  message: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
    color: "#64748b",
    textAlign: "center",
    paddingHorizontal: 8,
  },
  button: {
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  deleteButton: {
    backgroundColor: "#e11d48",
    shadowColor: "#e11d48",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  primaryButton: {
    backgroundColor: "#006857",
    shadowColor: "#006857",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  deleteButtonText: { fontSize: 12, fontWeight: "700", color: "#ffffff" },
  cancelButton: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  cancelButtonText: { fontSize: 12, fontWeight: "700", color: "#334155" },
});
