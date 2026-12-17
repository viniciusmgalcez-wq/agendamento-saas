"use client";

import { useState, useTransition } from "react";
import {
  CalendarCheck,
  Check,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  BRAND_PALETTES,
  DEFAULT_THEME_CONFIG,
  getRadiusClasses,
  normalizeThemeConfig,
} from "@/lib/branding";
import type {
  BrandAccentColor,
  BrandBorderRadius,
  OrganizationThemeConfig,
} from "@/types/database";
import { updateBrandingAction } from "@/app/actions/dashboard";
import { cn } from "@/lib/utils";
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
  };

  const handleReset = () => {
    setConfig(DEFAULT_THEME_CONFIG);
    onConfigChange?.(DEFAULT_THEME_CONFIG);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateBrandingAction(
        organizationId,
        organizationSlug,
        config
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
        text: "Aparência e identidade visual salvas e aplicadas na página pública!",
      });
    });
  };

  const activePalette = BRAND_PALETTES[config.accentColor];
  const radiusClasses = getRadiusClasses(config.borderRadius);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Controls */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Palette
                  className="h-5 w-5"
                  style={{ color: activePalette.primaryHex }}
                  aria-hidden="true"
                />
                Aparência &amp; Identidade Visual (White-Label)
              </CardTitle>
              <CardDescription>
                Personalize cores, logotipo, estilo de cantos, tema padrão e marca na
                sua página pública <code className="text-xs">/agendar/{organizationSlug}</code>.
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
            {/* Accent Color Swatches */}
            <div className="space-y-2.5">
              <Label>Cor principal da marca</Label>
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
                          ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800 dark:ring-white"
                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                      )}
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                        style={{ backgroundColor: p.swatchHex }}
                      >
                        {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                      </span>
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {p.label.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Border Radius Style */}
            <div className="space-y-2.5">
              <Label>Estilo dos componentes</Label>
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
                          ? "border-slate-900 bg-slate-50 dark:border-white dark:bg-slate-800"
                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
                      )}
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="system">Seguir preferência do dispositivo (Sistema)</option>
                <option value="light">Sempre Tema Claro</option>
                <option value="dark">Sempre Tema Escuro</option>
              </select>
            </div>

            {/* White-label toggle */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <input
                type="checkbox"
                checked={config.hidePoweredBy}
                onChange={(e) => updateField("hidePoweredBy", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Modo White-Label (ocultar marca AgendaFlow)
                  </span>
                  <Badge variant="success">Pro</Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Exibe apenas o nome e a logo da sua empresa na página pública e no widget embed.
                </p>
              </div>
            </label>

            <Button
              type="submit"
              className="w-full text-white"
              style={{ backgroundColor: activePalette.primaryHex }}
              disabled={isPending}
              data-testid="save-branding-button"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              Salvar aparência e aplicar em produção
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Live Preview */}
      <div className="lg:col-span-5">
        <Card className="sticky top-20 overflow-hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Pré-visualização ao vivo</CardTitle>
            <CardDescription>
              Como seus clientes verão /agendar/{organizationSlug}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "overflow-hidden border border-slate-200 transition-colors dark:border-slate-800",
                radiusClasses.card,
                config.defaultTheme === "dark"
                  ? "bg-slate-950 text-slate-100"
                  : config.defaultTheme === "light"
                  ? "bg-slate-50 text-slate-900"
                  : "bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
              )}
            >
              {/* Mock header */}
              <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 dark:border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  {config.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={config.logoUrl}
                      alt={organizationName}
                      className="h-7 w-7 rounded-md object-cover"
                    />
                  ) : (
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white"
                      style={{ backgroundColor: activePalette.primaryHex }}
                    >
                      <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                  <span className="truncate text-xs font-bold">
                    {config.hidePoweredBy ? organizationName : "AgendaFlow"}
                  </span>
                </div>
                <span className="text-[10px] opacity-60">Fuso BRT</span>
              </div>

              {/* Optional cover banner */}
              {config.coverBannerText && (
                <div
                  className="px-4 py-2 text-center text-[11px] font-medium text-white"
                  style={{ backgroundColor: activePalette.primaryHex }}
                >
                  {config.coverBannerText}
                </div>
              )}

              {/* Mock booking content */}
              <div className="space-y-3 p-4">
                <div>
                  <p className="text-sm font-bold">{organizationName}</p>
                  <p className="text-[11px] opacity-70">
                    Escolha um serviço e horário disponível
                  </p>
                </div>

                <div
                  className={cn("border p-3 text-xs", radiusClasses.card)}
                  style={{
                    borderColor: activePalette.primaryHex,
                    backgroundColor: activePalette.softBgLight,
                    color: "#0f172a",
                  }}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Consulta Inicial</span>
                    <span>R$ 280,00</span>
                  </div>
                  <p className="mt-1 text-[10px] opacity-75">60 min · Disponível</p>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {["09:00", "10:00", "14:00"].map((slot, i) => (
                    <div
                      key={slot}
                      className={cn(
                        "border py-1.5 text-center text-[11px] font-medium",
                        radiusClasses.button
                      )}
                      style={
                        i === 1
                          ? {
                              backgroundColor: activePalette.primaryHex,
                              borderColor: activePalette.primaryHex,
                              color: activePalette.foregroundHex,
                            }
                          : undefined
                      }
                    >
                      {slot}
                    </div>
                  ))}
                </div>

                <div
                  className={cn(
                    "py-2 text-center text-xs font-semibold text-white",
                    radiusClasses.button
                  )}
                  style={{ backgroundColor: activePalette.primaryHex }}
                >
                  Confirmar Agendamento
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
