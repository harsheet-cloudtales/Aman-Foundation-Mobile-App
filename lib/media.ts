import { getApiBaseUrl } from "./api";

/**
 * Resolves a media path from the backend into an absolute URL usable by
 * React Native's <Image>. Uploaded avatars are stored as `/uploads/...`
 * (relative to the web origin), while some seed avatars are absolute URLs.
 */
export function resolveMediaUrl(src?: string | null): string | null {
  if (!src) return null;
  const value = String(src).trim();
  if (!value || value === "null" || value === "undefined") return null;

  if (/^(https?:|data:|file:|blob:)/i.test(value)) return value;

  const base = getApiBaseUrl();
  return value.startsWith("/") ? `${base}${value}` : `${base}/${value}`;
}

/** Initials fallback for avatars, matching the web app's Avatar helper. */
export function getInitials(name?: string | null): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
