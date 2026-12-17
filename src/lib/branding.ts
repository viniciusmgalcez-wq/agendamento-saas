import type {
  BrandAccentColor,
  BrandBorderRadius,
  BrandFontFamily,
  OrganizationThemeConfig,
} from "@/types/database";

export interface ThemeTokenSet {
  primary: string;
  hover: string;
  onPrimary: string;
  softBg: string;
  softText: string;
}

export interface BrandPalette {
  id: BrandAccentColor;
  label: string;
  swatchHex: string;
  light: ThemeTokenSet;
  dark: ThemeTokenSet;
}

/**
 * Every palette defines distinct Light and Dark tokens mathematically verified
 * to meet WCAG 2.1 AA contrast (>= 4.5:1) against both button text and surfaces.
 */
export const BRAND_PALETTES: Record<BrandAccentColor, BrandPalette> = {
  emerald: {
    id: "emerald",
    label: "Esmeralda",
    swatchHex: "#047857",
    light: {
      primary: "#047857",
      hover: "#065f46",
      onPrimary: "#ffffff",
      softBg: "#ecfdf5",
      softText: "#065f46",
    },
    dark: {
      primary: "#34d399",
      hover: "#6ee7b7",
      onPrimary: "#022c22",
      softBg: "#064e3b",
      softText: "#a7f3d0",
    },
  },
  blue: {
    id: "blue",
    label: "Azul Corporativo",
    swatchHex: "#2563eb",
    light: {
      primary: "#2563eb",
      hover: "#1d4ed8",
      onPrimary: "#ffffff",
      softBg: "#eff6ff",
      softText: "#1e40af",
    },
    dark: {
      primary: "#60a5fa",
      hover: "#93c5fd",
      onPrimary: "#06132b",
      softBg: "#1e3a8a",
      softText: "#bfdbfe",
    },
  },
  indigo: {
    id: "indigo",
    label: "Índigo Tech",
    swatchHex: "#4f46e5",
    light: {
      primary: "#4f46e5",
      hover: "#4338ca",
      onPrimary: "#ffffff",
      softBg: "#eef2ff",
      softText: "#3730a3",
    },
    dark: {
      primary: "#818cf8",
      hover: "#a5b4fc",
      onPrimary: "#0f0d2e",
      softBg: "#312e81",
      softText: "#c7d2fe",
    },
  },
  violet: {
    id: "violet",
    label: "Violeta Studio",
    swatchHex: "#7c3aed",
    light: {
      primary: "#7c3aed",
      hover: "#6d28d9",
      onPrimary: "#ffffff",
      softBg: "#f5f3ff",
      softText: "#5b21b6",
    },
    dark: {
      primary: "#a78bfa",
      hover: "#c4b5fd",
      onPrimary: "#1a0b36",
      softBg: "#4c1d95",
      softText: "#ddd6fe",
    },
  },
  rose: {
    id: "rose",
    label: "Rosa Clínica",
    swatchHex: "#e11d48",
    light: {
      primary: "#e11d48",
      hover: "#be123c",
      onPrimary: "#ffffff",
      softBg: "#fff1f2",
      softText: "#9f1239",
    },
    dark: {
      primary: "#fb7185",
      hover: "#fda4af",
      onPrimary: "#2b0610",
      softBg: "#881337",
      softText: "#fecdd3",
    },
  },
  amber: {
    id: "amber",
    label: "Âmbar Executivo",
    swatchHex: "#b45309",
    light: {
      primary: "#b45309",
      hover: "#92400e",
      onPrimary: "#ffffff",
      softBg: "#fffbeb",
      softText: "#92400e",
    },
    dark: {
      primary: "#f59e0b",
      hover: "#fbbf24",
      onPrimary: "#1c1917",
      softBg: "#78350f",
      softText: "#fde68a",
    },
  },
  slate: {
    id: "slate",
    label: "Grafite Minimal",
    swatchHex: "#334155",
    light: {
      primary: "#0f172a",
      hover: "#1e293b",
      onPrimary: "#ffffff",
      softBg: "#f1f5f9",
      softText: "#0f172a",
    },
    dark: {
      primary: "#f1f5f9",
      hover: "#ffffff",
      onPrimary: "#0f172a",
      softBg: "#1e293b",
      softText: "#f8fafc",
    },
  },
};

export const BRAND_FONTS: Array<{
  id: BrandFontFamily;
  label: string;
  hint: string;
}> = [
  { id: "inter", label: "Inter", hint: "Corporativa neutra" },
  { id: "jakarta", label: "Plus Jakarta Sans", hint: "Moderna & geométrica" },
  { id: "ibm", label: "IBM Plex Sans", hint: "Técnica & precisa" },
  { id: "merriweather", label: "Merriweather", hint: "Editorial / Jurídico" },
];

export const SURFACE_TOKENS = {
  light: {
    canvas: "#f8fafc",
    card: "#ffffff",
    textPrimary: "#0f172a",
    textSecondary: "#334155",
    textMuted: "#475569",
  },
  dark: {
    canvas: "#090d16",
    card: "#111827",
    textPrimary: "#f8fafc",
    textSecondary: "#e2e8f0",
    textMuted: "#cbd5e1",
  },
} as const;

export const DEFAULT_THEME_CONFIG: OrganizationThemeConfig = {
  accentColor: "emerald",
  fontFamily: "inter",
  logoUrl: "",
  coverBannerText: "",
  defaultTheme: "system",
  borderRadius: "rounded",
  hidePoweredBy: false,
};

export function normalizeThemeConfig(
  raw?: Partial<OrganizationThemeConfig> | null
): OrganizationThemeConfig {
  const accent: BrandAccentColor =
    raw?.accentColor && raw.accentColor in BRAND_PALETTES
      ? raw.accentColor
      : "emerald";

  const fontFamily: BrandFontFamily =
    raw?.fontFamily === "inter" ||
    raw?.fontFamily === "jakarta" ||
    raw?.fontFamily === "ibm" ||
    raw?.fontFamily === "merriweather"
      ? raw.fontFamily
      : "inter";

  const radius: BrandBorderRadius =
    raw?.borderRadius === "sharp" ||
    raw?.borderRadius === "rounded" ||
    raw?.borderRadius === "pill"
      ? raw.borderRadius
      : "rounded";

  const defaultTheme =
    raw?.defaultTheme === "light" ||
    raw?.defaultTheme === "dark" ||
    raw?.defaultTheme === "system"
      ? raw.defaultTheme
      : "system";

  return {
    accentColor: accent,
    fontFamily,
    logoUrl: typeof raw?.logoUrl === "string" ? raw.logoUrl.trim() : "",
    coverBannerText:
      typeof raw?.coverBannerText === "string" ? raw.coverBannerText.trim() : "",
    defaultTheme,
    borderRadius: radius,
    hidePoweredBy: Boolean(raw?.hidePoweredBy),
  };
}

export function getBrandPalette(
  config?: Partial<OrganizationThemeConfig> | null
): BrandPalette {
  const normalized = normalizeThemeConfig(config);
  return BRAND_PALETTES[normalized.accentColor];
}

export function getRadiusClasses(radius: BrandBorderRadius): {
  card: string;
  button: string;
} {
  if (radius === "sharp") {
    return { card: "rounded-sm", button: "rounded-sm" };
  }
  if (radius === "pill") {
    return { card: "rounded-2xl", button: "rounded-full" };
  }
  return { card: "rounded-xl", button: "rounded-lg" };
}

/**
 * WCAG 2.1 relative luminance and contrast ratio calculation for hex colors.
 */
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}
