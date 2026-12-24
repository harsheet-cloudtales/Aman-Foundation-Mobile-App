import { MaterialIcons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import React from "react";
import {
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Full-screen photo viewer, mirroring the web app's PhotoLightbox. */
export function PhotoLightbox({
  visible,
  src,
  alt = "Photo",
  onClose,
}: {
  visible: boolean;
  src?: string | null;
  alt?: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  if (!src) return null;

  const downloadImage = async () => {
    const path = String(src).split(/[?#]/)[0];
    const lastSegment = path.split("/").pop() || "";
    let filename = lastSegment;
    try {
      filename = decodeURIComponent(lastSegment);
    } catch {
      // Keep the raw segment if decoding fails.
    }
    filename = filename.replace(/[\\/:*?"<>|]+/g, "_").trim() || "image.jpg";

    if (Platform.OS === "web") {
      const anchor = document.createElement("a");
      anchor.href = src;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    }

    try {
      const destination = new File(Paths.cache, filename);
      if (destination.exists) destination.delete();
      const file = await File.downloadFileAsync(src, destination);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { dialogTitle: filename });
      } else {
        await Linking.openURL(src);
      }
    } catch {
      await Linking.openURL(src);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.actions,
            { top: Math.max(insets.top, 12) + 8, right: Math.max(insets.right, 12) + 8 },
          ]}
        >
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              void downloadImage();
            }}
            accessibilityLabel="Download image"
          >
            <MaterialIcons name="download" size={22} color="#ffffff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={onClose}
            accessibilityLabel="Close image"
          >
            <MaterialIcons name="close" size={22} color="#ffffff" />
          </TouchableOpacity>
        </View>
        <View
          style={styles.imageWrap}
          pointerEvents="box-none"
        >
          <Image
            source={{ uri: src }}
            accessibilityLabel={alt}
            resizeMode="contain"
            style={{
              width: Math.max(1, width - 24),
              height: Math.max(1, height - Math.max(insets.top, insets.bottom, 16) * 2 - 96),
              borderRadius: 16,
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  imageWrap: { alignItems: "center", justifyContent: "center" },
  actions: {
    position: "absolute",
    zIndex: 10,
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
  },
});
