import { formatDate } from "@/lib/format";

/** Formats ISO date tokens embedded in stored legacy date strings. */
export function formatStoredDates(value?: string | null): string {
  return String(value || "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (match) =>
    formatDate(match),
  );
}
