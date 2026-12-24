import { PdfViewerModal } from "@/components/ui/PdfViewerModal";
import { UI } from "@/components/ui/kit";
import { resolveReceiptUrl } from "@/lib/services/reimbursements";
import { MaterialIcons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function extensionOf(url: string): string {
  const clean = url.split("?")[0].split("#")[0];
  return (clean.split(".").pop() || "").toLowerCase();
}

function isPdf(url: string) {
  return extensionOf(url) === "pdf";
}

function isImage(url: string) {
  return ["jpg", "jpeg", "png", "webp", "gif"].includes(extensionOf(url));
}

/**
 * Opens reimbursement receipt uploads the same way the web FilePreviewLink
 * does: PDFs in the in-app viewer, images in a lightbox, everything else in
 * the device browser.
 */
export default function ReceiptPreview({
  file,
  label,
}: {
  file: string;
  label: string;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const url = resolveReceiptUrl(file);

  const open = async () => {
    if (isPdf(url)) {
      setPreviewOpen(true);
      return;
    }
    if (isImage(url)) {
      setPreviewOpen(true);
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => void open()}
        style={styles.chip}
        accessibilityLabel={`Preview ${label}`}
      >
        <MaterialIcons name="receipt-long" size={13} color={UI.primary} />
        <Text style={styles.chipText}>{label}</Text>
      </TouchableOpacity>

      {isPdf(url) ? (
        <PdfViewerModal
          visible={previewOpen}
          onClose={() => setPreviewOpen(false)}
          pdfUrl={url}
          title={label}
        />
      ) : (
        <ImagePreviewModal
          visible={previewOpen}
          url={url}
          label={label}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </>
  );
}

function ImagePreviewModal({
  visible,
  url,
  label,
  onClose,
}: {
  visible: boolean;
  url: string;
  label: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            {
              marginTop: Math.max(insets.top, 12),
              marginBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {label}
            </Text>
            <TouchableOpacity
              onPress={() => void WebBrowser.openBrowserAsync(url)}
              style={styles.iconButton}
              accessibilityLabel="Open receipt in browser"
            >
              <MaterialIcons name="open-in-new" size={20} color="#3d4945" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onClose}
              style={styles.iconButton}
              accessibilityLabel="Close receipt preview"
            >
              <MaterialIcons name="close" size={22} color="#3d4945" />
            </TouchableOpacity>
          </View>
          <View style={styles.body}>
            <Image
              source={{ uri: url }}
              style={styles.image}
              resizeMode="contain"
              accessibilityLabel={label}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.25)",
    backgroundColor: "rgba(0,104,87,0.06)",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  chipText: {
    color: UI.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.72)",
    paddingHorizontal: 12,
  },
  card: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 16,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff",
  },
  title: { flex: 1, fontSize: 15, fontWeight: "700", color: UI.text },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  body: { flex: 1, alignItems: "center", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
});
