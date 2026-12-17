import { describe, expect, it } from "vitest";
import {
  BRAND_PALETTES,
  getBrandPalette,
  getRadiusClasses,
  normalizeThemeConfig,
} from "@/lib/branding";
import { brandingSchema } from "@/lib/validations";

describe("White-label branding & customization", () => {
  it("normalizes partial/invalid theme configs safely to defaults", () => {
    const normalized = normalizeThemeConfig({
      // @ts-expect-error testing invalid runtime input
      accentColor: "neon-yellow",
      // @ts-expect-error testing invalid runtime input
      borderRadius: "invalid",
      logoUrl: "  https://cdn.example.com/logo.png  ",
      hidePoweredBy: true,
    });

    expect(normalized.accentColor).toBe("emerald");
    expect(normalized.borderRadius).toBe("rounded");
    expect(normalized.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(normalized.hidePoweredBy).toBe(true);
  });

  it("returns valid palette and radius classes for every preset", () => {
    const palette = getBrandPalette({ accentColor: "indigo" });
    expect(palette).toEqual(BRAND_PALETTES.indigo);
    expect(getRadiusClasses("sharp").button).toBe("rounded-sm");
    expect(getRadiusClasses("pill").button).toBe("rounded-full");
  });

  it("blocks non-HTTPS or javascript: logo URLs in Zod schema", () => {
    expect(
      brandingSchema.safeParse({
        accentColor: "blue",
        logoUrl: "javascript:alert(1)",
        coverBannerText: "",
        defaultTheme: "system",
        borderRadius: "rounded",
        hidePoweredBy: false,
      }).success
    ).toBe(false);

    expect(
      brandingSchema.safeParse({
        accentColor: "blue",
        logoUrl: "https://cdn.example.com/brand.png",
        coverBannerText: "Bem-vindo!",
        defaultTheme: "dark",
        borderRadius: "pill",
        hidePoweredBy: true,
      }).success
    ).toBe(true);
  });
});
