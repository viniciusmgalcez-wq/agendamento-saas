import type { CSSProperties } from "react";
import type {
  BrandAccentColor,
  BrandBorderRadius,
  OrganizationThemeConfig,
} from "@/types/database";

export interface BrandPalette {
  id: BrandAccentColor;
  label: string;
  swatchHex: string;
  primaryHex: string;
  hoverHex: string;
  foregroundHex: string;
  softBgLight: string;
  softBgDark: string;
  softTextLight: string;
  softTextDark: string;
}

export const BRAND_PALETTES: Record<BrandAccentColor, BrandPalette> = {
  emerald: {
    id: "emerald",
    label: "Esmeralda (Padrão)",
    swatchHex: "#059669",
    primaryHex: "#059669",
    hoverHex: "#047857",
    foregroundHex: "#ffffff",
    softBgLight: "#ecfdf5",
    softBgDark: "rgba(6, 78, 59, 0.45)",
    softTextLight: "#047857",
    softTextDark: "#6ee7b7",
  },
  blue: {
    id: "blue",
    label: "Azul Corporativo",
    swatchHex: "#2563eb",
    primaryHex: "#2563eb",
    hoverHex: "#1d4ed8",
    foregroundHex: "#ffffff",
    softBgLight: "#eff6ff",
    softBgDark: "rgba(30, 58, 138, 0.45)",
    softTextLight: "#1d4ed8",
    softTextDark: "#93c5fd",
  },
  indigo: {
    id: "indigo",
    label: "Índigo Tech",
    swatchHex: "#4f46e5",
    primaryHex: "#4f46e5",
    hoverHex: "#4338ca",
    foregroundHex: "#ffffff",
    softBgLight: "#eef2ff",
    softBgDark: "rgba(49, 46, 129, 0.45)",
    softTextLight: "#4338ca",
    softTextDark: "#a5b4fc",
  },
  violet: {
    id: "violet",
    label: "Violeta Studio",
    swatchHex: "#7c3aed",
    primaryHex: "#7c3aed",
    hoverHex: "#6d28d9",
    foregroundHex: "#ffffff",
    softBgLight: "#f5f3ff",
    softBgDark: "rgba(76, 29, 149, 0.45)",
    softTextLight: "#6d28d9",
    softTextDark: "#c4b5fd",
  },
  rose: {
    id: "rose",
    label: "Rosa Clínica",
    swatchHex: "#e11d48",
    primaryHex: "#e11d48",
    hoverHex: "#be123c",
    foregroundHex: "#ffffff",
    softBgLight: "#fff1f2",
    softBgDark: "rgba(136, 19, 55, 0.45)",
    softTextLight: "#be123c",
    softTextDark: "#fda4af",
  },
  amber: {
    id: "amber",
    label: "Âmbar Executivo",
    swatchHex: "#d97706",
    primaryHex: "#d97706",
    hoverHex: "#b45309",
    foregroundHex: "#ffffff",
    softBgLight: "#fffbeb",
    softBgDark: "rgba(120, 53, 15, 0.45)",
    softTextLight: "#b45309",
    softTextDark: "#fcd34d",
  },
  slate: {
    id: "slate",
    label: "Grafite Minimal",
    swatchHex: "#0f172a",
    primaryHex: "#0f172a",
    hoverHex: "#1e293b",
    foregroundHex: "#ffffff",
    softBgLight: "#f1f5f9",
    softBgDark: "rgba(30, 41, 59, 0.65)",
    softTextLight: "#0f172a",
    softTextDark: "#e2e8f0",
  },
};

export const DEFAULT_THEME_CONFIG: OrganizationThemeConfig = {
  accentColor: "emerald",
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

export function getBrandStyleVars(
  config?: Partial<OrganizationThemeConfig> | null
): CSSProperties {
  const palette = getBrandPalette(config);
  const normalized = normalizeThemeConfig(config);
  const radiusPx =
    normalized.borderRadius === "sharp"
      ? "4px"
      : normalized.borderRadius === "pill"
      ? "20px"
      : "12px";

  return {
    "--brand-primary": palette.primaryHex,
    "--brand-hover": palette.hoverHex,
    "--brand-fg": palette.foregroundHex,
    "--brand-soft-light": palette.softBgLight,
    "--brand-radius": radiusPx,
  } as CSSProperties;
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
