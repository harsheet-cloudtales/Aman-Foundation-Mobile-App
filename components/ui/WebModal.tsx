import { ModalNestingContext } from "@/components/ui/modalNesting";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Web-parity modal: bottom sheet on phones just like the web app's
 * `components/ui/Modal.jsx` (rounded-t-2xl, fixed header/footer, scrollable
 * body, ~94% max height).
 */
export function WebModal({
  visible,
  title,
  subtitle,
  icon,
  top,
  onClose,
  children,
  footer,
  maxHeightRatio = 0.94,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** MaterialIcons name shown in the header tile, matching the web Modal icon. */
  icon?: string;
  /** Optional fixed content rendered between the header and scrollable body. */
  top?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightRatio?: number;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      setShowBackToTop(false);
      return;
    }
    setShowBackToTop(false);
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setShowBackToTop(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <ModalNestingContext.Provider value={true}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.root}
        >
          <Pressable style={styles.overlay} onPress={onClose} />
        <View style={[styles.card, { maxHeight: Math.round(height * maxHeightRatio) }]}>
          <View style={styles.header}>
            {icon ? (
              <View style={styles.iconTile}>
                <MaterialIcons name={icon as never} size={20} color="#006857" />
              </View>
            ) : null}
            <View style={{ flex: 1, minWidth: 0, marginTop: icon ? 2 : 0 }}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              hitSlop={8}
              accessibilityLabel="Close dialog"
            >
              <MaterialIcons name="close" size={20} color="#3d4945" />
            </TouchableOpacity>
          </View>
          {top ? <View>{top}</View> : null}
          <ScrollView
            ref={scrollRef}
            style={styles.bodyScroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(event) => {
              const offsetY = event.nativeEvent.contentOffset.y;
              setShowBackToTop(offsetY > 220);
            }}
          >
            {children}
          </ScrollView>
            {showBackToTop ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={scrollToTop}
                style={[
                  styles.backToTop,
                  { bottom: footer ? footerHeight + 10 : 14 },
                ]}
                accessibilityLabel="Back to top"
              >
                <MaterialIcons name="keyboard-arrow-up" size={16} color="#191c1d" />
                <Text style={styles.backToTopText}>Back to top</Text>
              </TouchableOpacity>
            ) : null}
            {footer ? (
              <View
                onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
                style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}
              >
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </ModalNestingContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.55)" },
  card: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    borderBottomWidth: 0,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16, fontWeight: "700", color: "#191c1d" },
  subtitle: { fontSize: 12, color: "#3d4945", marginTop: 2 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  bodyScroll: { flexShrink: 1, flexGrow: 0 },
  body: { paddingHorizontal: 16, paddingVertical: 16 },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: "#ffffff",
  },
  backToTop: {
    position: "absolute",
    right: 16,
    zIndex: 20,
    elevation: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.5)",
    backgroundColor: "rgba(255,255,255,0.96)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  backToTopText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#191c1d",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
