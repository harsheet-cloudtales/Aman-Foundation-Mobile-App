// Design tokens from aman_foundation/src/app/globals.css so the mobile
// education screens match the web app's Material-style palette exactly.

export const EDU = {
  primary: "#006857",
  primaryContainer: "#00846e",
  onPrimaryContainer: "#f4fffa",
  onPrimary: "#ffffff",
  primaryFixed: "#7cf8da",
  primaryFixedDim: "#5ddbbe",
  onPrimaryFixed: "#00201a",
  surfaceTint: "#006b59",
  secondary: "#964900",
  secondaryContainer: "#fc820c",
  onSecondaryContainer: "#5e2c00",
  tertiary: "#565d5f",
  tertiaryContainer: "#6f7678",
  onTertiaryContainer: "#f9fdff",
  background: "#f8f9fa",
  surface: "#f8f9fa",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f3f4f5",
  surfaceContainer: "#edeeef",
  surfaceContainerHigh: "#e7e8e9",
  surfaceContainerHighest: "#e1e3e4",
  surfaceVariant: "#e1e3e4",
  onSurface: "#191c1d",
  onSurfaceVariant: "#3d4945",
  outline: "#6d7a75",
  outlineVariant: "#bccac4",
  error: "#ba1a1a",
  errorContainer: "#ffdad6",
  onErrorContainer: "#93000a",
  slate500: "#64748b",
  slate600: "#475569",
  emerald600: "#059669",
  rose600: "#e11d48",
  warning: "#ca8a04",
} as const;

export const EDU_SHADOW = {
  shadowColor: "#191c1d",
  shadowOpacity: 0.04,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
  elevation: 2,
} as const;

export const EDU_SHADOW_LG = {
  shadowColor: "#191c1d",
  shadowOpacity: 0.1,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
} as const;
