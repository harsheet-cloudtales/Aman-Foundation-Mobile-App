import { PdfViewerModal } from "@/components/ui/PdfViewerModal";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { resolveMediaUrl } from "@/lib/media";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  type TextStyle,
  type ViewStyle,
} from "react-native";

const IMAGE_EXTENSION = /\.(?:avif|bmp|gif|jpe?g|jfif|png|svg|webp)$/i;
const PDF_EXTENSION = /\.pdf$/i;
const PREVIEWABLE_ROOTS = ["/uploads/", "/api/uploads/", "/docs/"];

function previewKind(url?: string | null): "image" | "pdf" | null {
  if (!url) return null;
  const path = String(url).split(/[?#]/)[0];
  if (!PREVIEWABLE_ROOTS.some((root) => path.includes(root))) return null;
  if (PDF_EXTENSION.test(path)) return "pdf";
  if (IMAGE_EXTENSION.test(path)) return "image";
  return null;
}

/**
 * Mobile counterpart to the web FilePreviewLink: images open in the photo
 * lightbox, PDFs in the in-app PDF viewer, and everything else in the browser.
 */
export function FilePreviewLink({
  href,
  label,
  style,
  textStyle,
}: {
  href: string;
  label: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const resolved = resolveMediaUrl(href);

  if (!resolved) return null;

  const kind = previewKind(href);
  const open = () => {
    if (kind === "image") {
      setImageOpen(true);
      return;
    }
    if (kind === "pdf") {
      setPdfOpen(true);
      return;
    }
    void WebBrowser.openBrowserAsync(resolved).catch(() => {
      // Ignore browser-open failures; the file remains available on the server.
    });
  };

  return (
    <>
      <TouchableOpacity activeOpacity={0.75} onPress={open} style={[styles.link, style]}>
        <Text style={[styles.text, textStyle]}>{label}</Text>
      </TouchableOpacity>
      {imageOpen ? (
        <PhotoLightbox
          visible
          src={resolved}
          alt={label}
          onClose={() => setImageOpen(false)}
        />
      ) : null}
      {pdfOpen ? (
        <PdfViewerModal
          visible
          pdfUrl={resolved}
          title={label}
          onClose={() => setPdfOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  text: { fontSize: 12, fontWeight: "600", color: "#2563eb" },
});
