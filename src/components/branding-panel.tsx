"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Loader2,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Type,
} from "lucide-react";
import {
  BRAND_FONTS,
  BRAND_PALETTES,
  DEFAULT_THEME_CONFIG,
  getContrastRatio,
  getRadiusClasses,
  normalizeThemeConfig,
} from "@/lib/branding";
import type {
  BrandAccentColor,
  BrandBorderRadius,
  BrandFontFamily,
  OrganizationThemeConfig,
} from "@/types/database";
import { updateBrandingAction } from "@/app/actions/dashboard";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BrandingPanelProps {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  initialConfig?: Partial<OrganizationThemeConfig> | null;
  onConfigChange?: (config: OrganizationThemeConfig) => void;
  onFeedback: (fb: { type: "ok" | "err"; text: string }) => void;
}

export function BrandingPanel({
  organizationId,
  organizationName,
  organizationSlug,
  initialConfig,
  onConfigChange,
  onFeedback,
}: BrandingPanelProps) {
  const [config, setConfig] = useState<OrganizationThemeConfig>(() =>
    normalizeThemeConfig(initialConfig)
  );
  const [previewMode, setPreviewMode] = useState<"light" | "dark">(() =>
    config.defaultTheme === "dark" ? "dark" : "light"
  );
  const [isPending, startTransition] = useTransition();

  const updateField = <K extends keyof OrganizationThemeConfig>(
    key: K,
    value: OrganizationThemeConfig[K]
  ) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      onConfigChange?.(next);
      return next;
    });
    if (key === "defaultTheme" && (value === "light" || value === "dark")) {
      setPreviewMode(value);
    }
  };

  const handleReset = () => {
    setConfig(DEFAULT_THEME_CONFIG);
    onConfigChange?.(DEFAULT_THEME_CONFIG);
    setPreviewMode("light");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateBrandingAction(
        organizationId,
        organizationSlug,
        {
          ...config,
          fontFamily: config.fontFamily ?? "inter",
        }
      );
      if (!res.ok) {
        onFeedback({
          type: "err",
          text: res.error ?? "Erro ao salvar personalização.",
        });
        return;
      }
      onFeedback({
        type: "ok",
        text: "Tokens de marca e identidade visual salvos e aplicados em produção!",
      });
    });
  };

  const activePalette = BRAND_PALETTES[config.accentColor];
  const activeFont: BrandFontFamily = config.fontFamily ?? "inter";
  const radiusClasses = getRadiusClasses(config.borderRadius);

  const lightContrast = getContrastRatio(
    activePalette.light.onPrimary,
    activePalette.light.primary
  );
  const darkContrast = getContrastRatio(
    activePalette.dark.onPrimary,
    activePalette.dark.primary
  );

  return (
    <div
      className="grid gap-6 lg:grid-cols-12"
      data-brand={config.accentColor}
      data-font={activeFont}
    >
      {/* Controls */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Palette
                  className="h-5 w-5"
                  style={{ color: "var(--brand-primary)" }}
                  aria-hidden="true"
                />
                Design Tokens &amp; Identidade Visual (White-Label)
              </CardTitle>
              <CardDescription>
                Tokens calibrados para tema claro e escuro com contraste WCAG 2.1 AA/AAA
                em <code className="text-xs">/agendar/{organizationSlug}</code>.
              </CardDescription>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restaurar padrão
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-6">
            {/* Accent Color Swatches (Dual Light + Dark preview) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Paleta semântica da marca (Claro + Escuro)</Label>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Claro {lightContrast}:1 · Escuro {darkContrast}:1 (WCAG AA)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(Object.keys(BRAND_PALETTES) as BrandAccentColor[]).map((key) => {
                  const p = BRAND_PALETTES[key];
                  const selected = config.accentColor === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateField("accentColor", key)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-all cursor-pointer",
                        selected
                          ? "border-[var(--brand-primary)] bg-[var(--surface-elevated)] ring-1 ring-[var(--brand-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                      )}
                    >
                      <span
                        className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full shadow-xs ring-1 ring-black/10 dark:ring-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${p.light.primary} 50%, ${p.dark.primary} 50%)`,
                          color: p.light.onPrimary,
                        }}
                      >
                        {selected && (
                          <Check className="h-3 w-3 drop-shadow-xs" aria-hidden="true" />
                        )}
                      </span>
                      <span className="truncate text-[var(--text-primary)]">
                        {p.label.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Brand Typography Selector */}
            <div className="space-y-2.5">
              <Label className="flex items-center gap-1.5">
                <Type className="h-3.5 w-3.5" aria-hidden="true" />
                Tipografia do sistema (Design Token)
              </Label>
              <div className="grid grid-cols-2 gap-2.5">
                {BRAND_FONTS.map((font) => {
                  const selected = activeFont === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      aria-pressed={selected}
                      data-font={font.id}
                      onClick={() => updateField("fontFamily", font.id)}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-all cursor-pointer",
                        selected
                          ? "border-[var(--brand-primary)] bg-[var(--surface-elevated)] ring-1 ring-[var(--brand-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                      )}
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {font.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {font.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Border Radius Style */}
            <div className="space-y-2.5">
              <Label>Geometria dos componentes</Label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: "sharp" as BrandBorderRadius, label: "Corporativo", hint: "Cantos retos" },
                  { id: "rounded" as BrandBorderRadius, label: "Moderno", hint: "Arredondado" },
                  { id: "pill" as BrandBorderRadius, label: "Suave", hint: "Botões pílula" },
                ].map((opt) => {
                  const selected = config.borderRadius === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateField("borderRadius", opt.id)}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-all cursor-pointer",
                        selected
                          ? "border-[var(--brand-primary)] bg-[var(--surface-elevated)] ring-1 ring-[var(--brand-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                      )}
                    >
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logo URL */}
            <div className="space-y-1.5">
              <Label htmlFor="brand-logo">URL da Logo da empresa (HTTPS, opcional)</Label>
              <Input
                id="brand-logo"
                type="url"
                value={config.logoUrl}
                onChange={(e) => updateField("logoUrl", e.target.value)}
                placeholder="https://suaempresa.com.br/logo.png"
              />
            </div>

            {/* Banner Announcement */}
            <div className="space-y-1.5">
              <Label htmlFor="brand-banner">Aviso / Banner de destaque no topo da agenda</Label>
              <Input
                id="brand-banner"
                maxLength={160}
                value={config.coverBannerText}
                onChange={(e) => updateField("coverBannerText", e.target.value)}
                placeholder="Ex.: Atendimento presencial e online · Chegue com 10 min de antecedência"
              />
            </div>

            {/* Default Public Theme */}
            <div className="space-y-1.5">
              <Label htmlFor="brand-theme">Tema padrão para clientes</Label>
              <select
                id="brand-theme"
                value={config.defaultTheme}
                onChange={(e) =>
                  updateField(
                    "defaultTheme",
                    e.target.value as "system" | "light" | "dark"
                  )
                }
                className="flex h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
              >
                <option value="system">Seguir preferência do dispositivo (Sistema)</option>
                <option value="light">Sempre Tema Claro</option>
                <option value="dark">Sempre Tema Escuro</option>
              </select>
            </div>

            {/* White-label toggle */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5">
              <input
                type="checkbox"
                checked={config.hidePoweredBy}
                onChange={(e) => updateField("hidePoweredBy", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--brand-primary)]"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    Modo White-Label (ocultar marca AgendaFlow)
                  </span>
                  <Badge variant="success">Pro</Badge>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Exibe apenas o nome e a logo da sua empresa na página pública e no widget embed.
                </p>
              </div>
            </label>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={isPending}
              data-testid="save-branding-button"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              Salvar tokens e aplicar em produção
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Live Preview */}
      <div className="lg:col-span-5">
        <Card className="sticky top-20 overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Pré-visualização ao vivo</CardTitle>
                <CardDescription>
                  Teste a legibilidade nos dois temas
                </CardDescription>
              </div>
              <div
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5 text-xs"
                role="group"
                aria-label="Alternar tema da pré-visualização"
              >
                <button
                  type="button"
                  onClick={() => setPreviewMode("light")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    previewMode === "light"
                      ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-muted)]"
                  )}
                >
                  Claro
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("dark")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    previewMode === "dark"
                      ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-muted)]"
                  )}
                >
                  Escuro
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div
              data-brand={config.accentColor}
              data-font={activeFont}
              data-theme={previewMode}
              className={cn(
                "overflow-hidden border transition-colors",
                radiusClasses.card,
                previewMode === "dark" ? "dark" : ""
              )}
              style={{
                backgroundColor: "var(--surface-canvas)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {/* Mock header */}
              <div
                className="flex items-center justify-between border-b px-4 py-3"
                style={{
                  backgroundColor: "var(--surface-card)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {config.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={config.logoUrl}
                      alt={organizationName}
                      className="h-7 w-7 rounded-md object-cover"
                    />
                  ) : (
                    <BrandMark size="sm" useBrandTokens />
                  )}
                  <span className="truncate text-xs font-bold">
                    {config.hidePoweredBy ? organizationName : "AgendaFlow"}
                  </span>
                </div>
                <span
                  className="text-[10px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Fuso BRT
                </span>
              </div>

              {/* Optional cover banner */}
              {config.coverBannerText && (
                <div
                  className="px-4 py-2 text-center text-[11px] font-semibold"
                  style={{
                    backgroundColor: "var(--brand-primary)",
                    color: "var(--brand-on-primary)",
                  }}
                >
                  {config.coverBannerText}
                </div>
              )}

              {/* Mock booking content */}
              <div className="space-y-3 p-4">
                <div>
                  <p className="text-sm font-bold">{organizationName}</p>
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Escolha um serviço e horário disponível
                  </p>
                </div>

                <div
                  className={cn("border p-3 text-xs", radiusClasses.card)}
                  style={{
                    borderColor: "var(--brand-primary)",
                    backgroundColor: "var(--brand-soft-bg)",
                    color: "var(--brand-soft-text)",
                  }}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Consulta Inicial</span>
                    <span>R$ 280,00</span>
                  </div>
                  <p className="mt-1 text-[11px] opacity-90">
                    60 min · Disponível
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {["09:00", "10:00", "14:00"].map((slot, i) => (
                    <div
                      key={slot}
                      className={cn(
                        "border py-1.5 text-center text-[11px] font-semibold",
                        radiusClasses.button
                      )}
                      style={
                        i === 1
                          ? {
                              backgroundColor: "var(--brand-primary)",
                              borderColor: "var(--brand-primary)",
                              color: "var(--brand-on-primary)",
                            }
                          : {
                              backgroundColor: "var(--surface-card)",
                              borderColor: "var(--border-strong)",
                              color: "var(--text-primary)",
                            }
                      }
                    >
                      {slot}
                    </div>
                  ))}
                </div>

                <div
                  className={cn(
                    "py-2 text-center text-xs font-semibold",
                    radiusClasses.button
                  )}
                  style={{
                    backgroundColor: "var(--brand-primary)",
                    color: "var(--brand-on-primary)",
                  }}
                >
                  Confirmar Agendamento
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <span>Contraste botão ({previewMode === "dark" ? "Escuro" : "Claro"}):</span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {previewMode === "dark" ? darkContrast : lightContrast}:1 · WCAG AA ✓
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
