import { Text, View } from "react-native";
import { formatReimbursementStatus } from "@/lib/services/reimbursements";

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  PENDING: { bg: "#fef3c7", fg: "#92400e" },
  VERIFIED: { bg: "#ede9fe", fg: "#5b21b6" },
  APPROVED: { bg: "#d1fae5", fg: "#065f46" },
  REJECTED: { bg: "#ffe4e6", fg: "#9f1239" },
  REIMBURSED: { bg: "#dbeafe", fg: "#1d4ed8" },
};

export default function ReimbursementStatusBadge({
  status,
}: {
  status?: string | null;
}) {
  const palette = STATUS_STYLES[String(status || "")] || {
    bg: "#e2e8f0",
    fg: "#475569",
  };
  return (
    <View
      style={{
        backgroundColor: palette.bg,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{
          color: palette.fg,
          fontSize: 10.5,
          fontWeight: "800",
          letterSpacing: 0.5,
          textTransform: "uppercase",
        }}
      >
        {formatReimbursementStatus(status)}
      </Text>
    </View>
  );
}
