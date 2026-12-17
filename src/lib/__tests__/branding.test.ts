import { describe, expect, it } from "vitest";
import {
  BRAND_FONTS,
  BRAND_PALETTES,
  SURFACE_TOKENS,
  getBrandPalette,
  getContrastRatio,
  getRadiusClasses,
  normalizeThemeConfig,
} from "@/lib/branding";
import { brandingSchema } from "@/lib/validations";

describe("White-label branding & SaaS Design Tokens (WCAG 2.1 AA)", () => {
  it("normalizes partial/invalid theme configs safely to defaults", () => {
    const normalized = normalizeThemeConfig({
      // @ts-expect-error testing invalid runtime input
      accentColor: "neon-yellow",
      // @ts-expect-error testing invalid runtime input
      fontFamily: "comic-sans",
      // @ts-expect-error testing invalid runtime input
      borderRadius: "invalid",
      logoUrl: "  https://cdn.example.com/logo.png  ",
      hidePoweredBy: true,
    });

    expect(normalized.accentColor).toBe("emerald");
    expect(normalized.fontFamily).toBe("inter");
    expect(normalized.borderRadius).toBe("rounded");
    expect(normalized.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(normalized.hidePoweredBy).toBe(true);
  });

  it("returns valid palette, font options and radius classes for every preset", () => {
    const palette = getBrandPalette({ accentColor: "indigo" });
    expect(palette).toEqual(BRAND_PALETTES.indigo);
    expect(BRAND_FONTS.map((f) => f.id)).toEqual([
      "inter",
      "jakarta",
      "ibm",
      "merriweather",
    ]);
    expect(getRadiusClasses("sharp").button).toBe("rounded-sm");
    expect(getRadiusClasses("pill").button).toBe("rounded-full");
  });

  it("enforces WCAG 2.1 AA contrast (>= 4.5:1) across ALL 7 palettes in Light AND Dark mode", () => {
    for (const [id, palette] of Object.entries(BRAND_PALETTES)) {
      // Light mode button text & soft badge contrast
      expect(
        getContrastRatio(palette.light.onPrimary, palette.light.primary),
        `${id} light button contrast`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(palette.light.softText, palette.light.softBg),
        `${id} light soft badge contrast`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(palette.light.primary, SURFACE_TOKENS.light.card),
        `${id} light primary vs card surface`
      ).toBeGreaterThanOrEqual(4.5);

      // Dark mode button text & soft badge contrast
      expect(
        getContrastRatio(palette.dark.onPrimary, palette.dark.primary),
        `${id} dark button contrast`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(palette.dark.softText, palette.dark.softBg),
        `${id} dark soft badge contrast`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(palette.dark.primary, SURFACE_TOKENS.dark.card),
        `${id} dark primary vs card surface`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("enforces WCAG AAA typography contrast (>= 7:1) on Light and Dark surfaces", () => {
    for (const mode of ["light", "dark"] as const) {
      const surface = SURFACE_TOKENS[mode];
      expect(
        getContrastRatio(surface.textPrimary, surface.card),
        `${mode} textPrimary vs card`
      ).toBeGreaterThanOrEqual(7.0);
      expect(
        getContrastRatio(surface.textSecondary, surface.card),
        `${mode} textSecondary vs card`
      ).toBeGreaterThanOrEqual(7.0);
      expect(
        getContrastRatio(surface.textMuted, surface.card),
        `${mode} textMuted vs card`
      ).toBeGreaterThanOrEqual(7.0);
      expect(
        getContrastRatio(surface.textMuted, surface.canvas),
        `${mode} textMuted vs canvas`
      ).toBeGreaterThanOrEqual(7.0);
    }
  });

  it("blocks non-HTTPS or javascript: logo URLs in Zod schema and accepts valid fontFamily", () => {
    expect(
      brandingSchema.safeParse({
        accentColor: "blue",
        fontFamily: "jakarta",
        logoUrl: "javascript:alert(1)",
        coverBannerText: "",
        defaultTheme: "system",
        borderRadius: "rounded",
        hidePoweredBy: false,
      }).success
    ).toBe(false);

    expect(
      brandingSchema.safeParse({
        accentColor: "slate",
        fontFamily: "merriweather",
        logoUrl: "https://cdn.example.com/brand.png",
        coverBannerText: "Bem-vindo!",
        defaultTheme: "dark",
        borderRadius: "pill",
        hidePoweredBy: true,
      }).success
    ).toBe(true);
  });
});
