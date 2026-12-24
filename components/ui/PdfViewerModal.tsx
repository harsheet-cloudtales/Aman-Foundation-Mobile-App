import { UI } from "@/components/ui/kit";
import { MaterialIcons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

/**
 * In-app PDF viewer modal matching the web PDFViewerModal: title header with
 * open-in-browser / download / close actions and a scrollable PDF preview.
 *
 * iOS WKWebView renders PDFs directly. Android WebView cannot render PDFs
 * natively, so it uses the embedded Google Docs viewer with an external-browser
 * fallback if the preview fails to load.
 */
export function PdfViewerModal({
  visible,
  onClose,
  pdfUrl,
  title = "Document",
}: {
  visible: boolean;
  onClose: () => void;
  pdfUrl: string;
  title?: string;
}) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible) setFailed(false);
  }, [visible, pdfUrl]);

  const viewerUri =
    Platform.OS === "ios"
      ? pdfUrl
      : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(pdfUrl)}`;

  const openExternally = () => {
    void WebBrowser.openBrowserAsync(pdfUrl);
  };

  const downloadPdf = async () => {
    const path = String(pdfUrl).split(/[?#]/)[0];
    const lastSegment = path.split("/").pop() || "";
    let filename = lastSegment;
    try {
      filename = decodeURIComponent(lastSegment);
    } catch {
      // Keep the raw segment if decoding fails.
    }
    filename = filename.replace(/[\\/:*?"<>|]+/g, "_").trim();
    if (!filename) filename = title;
    if (!/\.[a-z0-9]{2,5}$/i.test(filename)) filename = `${filename}.pdf`;

    if (Platform.OS === "web") {
      const anchor = document.createElement("a");
      anchor.href = pdfUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    }

    try {
      const destination = new File(Paths.cache, filename);
      if (destination.exists) destination.delete();
      const file = await File.downloadFileAsync(pdfUrl, destination);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "application/pdf",
          UTI: "com.adobe.pdf",
          dialogTitle: filename,
        });
      } else {
        await WebBrowser.openBrowserAsync(pdfUrl);
      }
    } catch {
      await WebBrowser.openBrowserAsync(pdfUrl);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            {
              marginTop: Math.max(insets.top, 8) + 4,
              marginBottom: Math.max(insets.bottom, 8) + 4,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.subtitle}>PDF PREVIEW</Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={openExternally}
                style={styles.iconButton}
                accessibilityLabel="Open PDF in browser"
              >
                <MaterialIcons name="open-in-new" size={20} color="#3d4945" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void downloadPdf()}
                style={styles.iconButton}
                accessibilityLabel="Download PDF"
              >
                <MaterialIcons name="download" size={20} color="#3d4945" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={styles.iconButton}
                accessibilityLabel="Close PDF preview"
              >
                <MaterialIcons name="close" size={22} color="#3d4945" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.body}>
            {failed ? (
              <View style={styles.fallback}>
                <MaterialIcons name="picture-as-pdf" size={38} color="#94a3b8" />
                <Text style={styles.fallbackTitle}>Couldn&apos;t preview this PDF in the app.</Text>
                <Text style={styles.fallbackText}>
                  Open it in your browser to view or download it.
                </Text>
                <TouchableOpacity style={styles.fallbackButton} onPress={openExternally}>
                  <MaterialIcons name="open-in-new" size={16} color="#ffffff" />
                  <Text style={styles.fallbackButtonText}>Open in browser</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <WebView
                source={{ uri: viewerUri }}
                style={{ flex: 1, backgroundColor: "#ffffff" }}
                originWhitelist={["*"]}
                javaScriptEnabled
                domStorageEnabled
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.loading}>
                    <ActivityIndicator color={UI.primary} />
                  </View>
                )}
                onError={() => setFailed(true)}
                onHttpError={(event) => {
                  if (event.nativeEvent.statusCode >= 400) setFailed(true);
                }}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 8,
  },
  card: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
  },
  title: { fontSize: 14, fontWeight: "700", color: "#191c1d" },
  subtitle: {
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 1.1,
    color: "#3d4945",
    marginTop: 2,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, backgroundColor: "#ffffff" },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 6,
  },
  fallbackTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#191c1d",
    textAlign: "center",
    marginTop: 6,
  },
  fallbackText: { fontSize: 13, color: "#64748b", textAlign: "center", lineHeight: 19 },
  fallbackButton: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: UI.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  fallbackButtonText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
});
