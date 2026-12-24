// Port of aman_foundation/src/lib/mapUrl.js. Only Google Maps embed URLs are
// accepted so a user-supplied URL can never be rendered in an in-app WebView.

export function extractMapEmbedUrl(input: unknown): string {
  if (!input) return "";
  const value = String(input).trim();
  if (!value) return "";

  if (value.includes("<iframe")) {
    const match = value.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
    if (match && match[1]) return match[1].trim();
  }

  return value;
}

const GOOGLE_MAP_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "maps.google.com",
  "www.google.co.in",
  "maps.google.co.in",
]);

export function isValidMapEmbedUrl(input: unknown): boolean {
  const value = extractMapEmbedUrl(input);
  if (!value) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;
  if (!GOOGLE_MAP_HOSTS.has(url.hostname.toLowerCase())) return false;

  const path = url.pathname.toLowerCase();
  if (path.includes("/maps/embed") || path.includes("/maps/d/embed")) return true;
  if (path.startsWith("/maps") && url.searchParams.get("output") === "embed") return true;

  return false;
}

export function getSafeMapEmbedUrl(input: unknown): string {
  return isValidMapEmbedUrl(input) ? extractMapEmbedUrl(input) : "";
}
