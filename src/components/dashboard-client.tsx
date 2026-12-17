"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarOff,
  Clock,
  Copy,
  Check,
  ExternalLink,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
  Briefcase,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  TrendingUp,
  History,
  QrCode,
  CalendarDays,
  List,
  Users,
  UserCheck,
  Webhook,
  ShieldCheck,
  Menu,
  X,
  Coffee,
  Palette,
} from "lucide-react";
import { AuditTimeline } from "@/components/audit-timeline";
import { BrandMark } from "@/components/brand-logo";
import { BrandingPanel } from "@/components/branding-panel";
import { DeleteAccountSection } from "@/components/delete-account-section";
import { LgpdPanel } from "@/components/lgpd-panel";
import { ShareEmbedPanel } from "@/components/share-embed-panel";
import { SignOutButton } from "@/components/sign-out-button";
import { StaffPanel } from "@/components/staff-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { WebhooksPanel } from "@/components/webhooks-panel";
import { WeeklyCalendar } from "@/components/weekly-calendar";
import { normalizeThemeConfig } from "@/lib/branding";
import type { DashboardData } from "@/lib/queries";
import type {
  AppointmentStatus,
  AvailabilityRule,
  WaitlistStatus,
} from "@/types/database";
import {
  createServiceAction,
  createStripeCheckoutAction,
  deleteAvailabilityOverrideAction,
  deleteServiceAction,
  toggleServiceAction,
  updateAppointmentStatusAction,
  updateAvailabilityAction,
  updateOrganizationAction,
  updateWaitlistStatusAction,
  upsertAvailabilityOverrideAction,
} from "@/app/actions/dashboard";
import { signOutAction } from "@/app/actions/auth";
import { formatInTimezone } from "@/lib/slots";
import { cn, DAY_NAMES_PT, TIMEZONES, formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TabId =
  | "appointments"
  | "waitlist"
  | "staff"
  | "services"
  | "availability"
  | "overrides"
  | "branding"
  | "webhooks"
  | "history"
  | "share"
  | "lgpd"
  | "settings";

export function DashboardClient({ initialData }: { initialData: DashboardData }) {
  const [activeTab, setActiveTab] = useState<TabId>("appointments");
  const [brandConfig, setBrandConfig] = useState(() =>
    normalizeThemeConfig(initialData.organization.theme_config)
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Close mobile drawer on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Agenda filters & view mode
  const [agendaView, setAgendaView] = useState<"calendar" | "list">("calendar");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AppointmentStatus>("all");

  // Service form state
  const [serviceName, setServiceName] = useState("");
  const [serviceDesc, setServiceDesc] = useState("");
  const [serviceDuration, setServiceDuration] = useState("45");
  const [serviceBuffer, setServiceBuffer] = useState("10");
  const [servicePrice, setServicePrice] = useState("150");
  const [serviceDeposit, setServiceDeposit] = useState("0");

  // Availability state
  const [rules, setRules] = useState<AvailabilityRule[]>(
    initialData.availabilityRules.map((r) => ({
      ...r,
      breaks: r.breaks ?? [],
    }))
  );

  const handleAddBreak = (dayIdx: number, preset?: { label: string; start_time: string; end_time: string }) => {
    setRules((prev) => {
      const next = [...prev];
      const current = next[dayIdx];
      const existing = current.breaks ?? [];
      const newBreak = preset ?? {
        label: existing.length === 0 ? "Almoço" : "Intervalo",
        start_time: existing.length === 0 ? "12:00" : "15:00",
        end_time: existing.length === 0 ? "13:00" : "15:30",
      };
      next[dayIdx] = { ...current, breaks: [...existing, newBreak] };
      return next;
    });
  };

  const handleUpdateBreak = (
    dayIdx: number,
    breakIdx: number,
    field: "label" | "start_time" | "end_time",
    value: string
  ) => {
    setRules((prev) => {
      const next = [...prev];
      const current = next[dayIdx];
      const nextBreaks = [...(current.breaks ?? [])];
      nextBreaks[breakIdx] = { ...nextBreaks[breakIdx], [field]: value };
      next[dayIdx] = { ...current, breaks: nextBreaks };
      return next;
    });
  };

  const handleRemoveBreak = (dayIdx: number, breakIdx: number) => {
    setRules((prev) => {
      const next = [...prev];
      const current = next[dayIdx];
      next[dayIdx] = {
        ...current,
        breaks: (current.breaks ?? []).filter((_, i) => i !== breakIdx),
      };
      return next;
    });
  };

  const handleApplyLunchToAllActive = () => {
    setRules((prev) =>
      prev.map((rule) => {
        if (!rule.enabled) return rule;
        const existing = rule.breaks ?? [];
        const hasLunch = existing.some(
          (b) => b.label.toLowerCase().includes("almoço") || (b.start_time === "12:00" && b.end_time === "13:00")
        );
        if (hasLunch) return rule;
        return {
          ...rule,
          breaks: [
            ...existing,
            { label: "Almoço", start_time: "12:00", end_time: "13:00" },
          ],
        };
      })
    );
  };

  // Override form state
  const [overrideDate, setOverrideDate] = useState("");
  const [overrideBlocked, setOverrideBlocked] = useState(true);
  const [overrideStart, setOverrideStart] = useState("09:00");
  const [overrideEnd, setOverrideEnd] = useState("13:00");
  const [overrideReason, setOverrideReason] = useState("");

  // Organization settings state
  const [orgName, setOrgName] = useState(initialData.organization.name);
  const [orgSlug, setOrgSlug] = useState(initialData.organization.slug);
  const [orgDesc, setOrgDesc] = useState(initialData.organization.description ?? "");
  const [orgTimezone, setOrgTimezone] = useState(initialData.organization.timezone);
  const [remindersEnabled, setRemindersEnabled] = useState(
    initialData.organization.reminders_enabled ?? true
  );

  const publicPath = `/agendar/${initialData.organization.slug}`;

  const waitingCount = initialData.waitlistEntries.filter(
    (w) => w.status === "waiting"
  ).length;
  const activeStaffCount = initialData.staffMembers.filter((s) => s.active).length;

  const navGroups = [
    {
      title: "Operação",
      items: [
        { id: "appointments" as const, label: "Agenda", icon: CalendarCheck },
        {
          id: "waitlist" as const,
          label: `Lista de Espera (${waitingCount})`,
          icon: Users,
        },
        {
          id: "staff" as const,
          label: `Equipe (${activeStaffCount})`,
          icon: UserCheck,
        },
      ],
    },
    {
      title: "Catálogo & Horários",
      items: [
        { id: "services" as const, label: "Serviços", icon: Briefcase },
        { id: "availability" as const, label: "Disponibilidade", icon: Clock },
        { id: "overrides" as const, label: "Bloqueios / Feriados", icon: CalendarOff },
      ],
    },
    {
      title: "Personalização & Segurança",
      items: [
        { id: "branding" as const, label: "Aparência & Marca", icon: Palette },
        { id: "webhooks" as const, label: "Integrações", icon: Webhook },
        { id: "history" as const, label: "Histórico", icon: History },
        { id: "share" as const, label: "QR Code & Site", icon: QrCode },
        { id: "lgpd" as const, label: "Privacidade & LGPD", icon: ShieldCheck },
        { id: "settings" as const, label: "Configurações & Plano", icon: Settings },
      ],
    },
  ];

  // Analytics KPIs
  const metrics = useMemo(() => {
    const total = initialData.appointments.length;
    const confirmed = initialData.appointments.filter(
      (a) => a.status === "confirmed"
    ).length;
    const completed = initialData.appointments.filter(
      (a) => a.status === "completed"
    ).length;
    const cancelled = initialData.appointments.filter(
      (a) => a.status === "cancelled"
    ).length;

    const estimatedRevenueCents = initialData.appointments
      .filter((a) => a.status !== "cancelled")
      .reduce((acc, a) => acc + (a.service_price_cents ?? 0), 0);

    const cancellationRate =
      total > 0 ? Math.round((cancelled / total) * 100) : 0;

    return {
      total,
      confirmed,
      completed,
      cancelled,
      estimatedRevenueCents,
      cancellationRate,
    };
  }, [initialData.appointments]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialData.appointments.filter((apt) => {
      if (statusFilter !== "all" && apt.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        apt.customer_name.toLowerCase().includes(q) ||
        apt.customer_email.toLowerCase().includes(q) ||
        (apt.service_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialData.appointments, searchQuery, statusFilter]);

  const handleSelectTab = (id: TabId) => {
    setActiveTab(id);
    setFeedback(null);
    setMobileNavOpen(false);
  };

  const handleCopyPublicLink = async () => {
    const fullUrl = `${window.location.origin}${publicPath}`;
    await navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStatusChange = (
    appointmentId: string,
    status: AppointmentStatus
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAppointmentStatusAction(appointmentId, status);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao atualizar status." });
      } else {
        setFeedback({
          type: "ok",
          text:
            status === "cancelled"
              ? "Agendamento cancelado (horário liberado e fila de espera verificada)."
              : "Status do agendamento atualizado.",
        });
      }
    });
  };

  const handleWaitlistStatusChange = (
    entryId: string,
    status: WaitlistStatus
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateWaitlistStatusAction(entryId, status);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao atualizar fila." });
      } else {
        setFeedback({ type: "ok", text: "Lista de espera atualizada." });
      }
    });
  };

  const handleCreateService = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const priceCents = Math.round(Number(servicePrice.replace(",", ".")) * 100);
      const depositCents = Math.round(
        Number(serviceDeposit.replace(",", ".")) * 100
      );
      const res = await createServiceAction(initialData.organization.id, {
        name: serviceName,
        description: serviceDesc,
        durationMinutes: Number(serviceDuration),
        bufferMinutes: Number(serviceBuffer) || 0,
        priceCents: Number.isNaN(priceCents) ? 0 : priceCents,
        depositCents: Number.isNaN(depositCents) ? 0 : depositCents,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao criar serviço." });
      } else {
        setServiceName("");
        setServiceDesc("");
        setFeedback({ type: "ok", text: "Serviço criado com sucesso." });
      }
    });
  };

  const handleToggleService = (serviceId: string, active: boolean) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleServiceAction(serviceId, active);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao atualizar serviço." });
      }
    });
  };

  const handleDeleteService = (serviceId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteServiceAction(serviceId);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao excluir serviço." });
      } else {
        setFeedback({ type: "ok", text: "Serviço excluído." });
      }
    });
  };

  const handleSaveAvailability = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAvailabilityAction(initialData.organization.id, rules);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao salvar horários." });
      } else {
        setFeedback({ type: "ok", text: "Disponibilidade semanal salva." });
      }
    });
  };

  const handleCreateOverride = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await upsertAvailabilityOverrideAction(
        initialData.organization.id,
        {
          overrideDate,
          isBlocked: overrideBlocked,
          startTime: overrideBlocked ? "" : overrideStart,
          endTime: overrideBlocked ? "" : overrideEnd,
          reason: overrideReason,
        }
      );
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao salvar exceção." });
      } else {
        setOverrideDate("");
        setOverrideReason("");
        setFeedback({
          type: "ok",
          text: "Exceção de agenda salva e aplicada na página pública.",
        });
      }
    });
  };

  const handleDeleteOverride = (overrideId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAvailabilityOverrideAction(overrideId);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao remover exceção." });
      } else {
        setFeedback({ type: "ok", text: "Exceção removida." });
      }
    });
  };

  const handleSaveOrganization = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOrganizationAction(initialData.organization.id, {
        name: orgName,
        slug: orgSlug,
        description: orgDesc,
        timezone: orgTimezone,
        reminders_enabled: remindersEnabled,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao salvar organização." });
      } else {
        setFeedback({ type: "ok", text: "Configurações atualizadas com sucesso." });
      }
    });
  };

  const handleToggleReminders = (next: boolean) => {
    setRemindersEnabled(next);
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOrganizationAction(initialData.organization.id, {
        name: orgName,
        slug: orgSlug,
        description: orgDesc,
        timezone: orgTimezone,
        reminders_enabled: next,
      });
      if (!res.ok) {
        setRemindersEnabled(!next);
        setFeedback({
          type: "err",
          text: res.error ?? "Erro ao salvar a configuração de lembretes.",
        });
      } else {
        setFeedback({
          type: "ok",
          text: next
            ? "Lembretes automáticos ativados."
            : "Lembretes automáticos desativados.",
        });
      }
    });
  };

  const handleStripeCheckout = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createStripeCheckoutAction(
        initialData.organization.id,
        initialData.userEmail
      );
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao abrir checkout." });
      } else if (res.url) {
        window.location.href = res.url;
      }
    });
  };

  const renderNavItems = () => (
    <div
      role="tablist"
      aria-label="Seções do painel corporativo"
      className="space-y-6"
    >
      {navGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {group.title}
          </p>
          {group.items.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer text-left",
                  isActive
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div
      data-brand={brandConfig.accentColor}
      data-font={brandConfig.fontFamily ?? "inter"}
      className="flex min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]"
    >
      {/* Desktop Corporate Sidebar */}
      <aside
        aria-label="Menu lateral"
        className="hidden w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-card)] lg:flex"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            {brandConfig.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brandConfig.logoUrl}
                alt={initialData.organization.name}
                className="h-9 w-9 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <BrandMark size="md" useBrandTokens />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                {initialData.organization.name}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Plano {initialData.organization.plan.toUpperCase()}
              </p>
            </div>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">{renderNavItems()}</div>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <p className="mb-2 truncate px-2 text-xs text-slate-500 dark:text-slate-400">
            {initialData.userEmail}
          </p>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sair da conta
            </Button>
          </form>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
              <span className="font-bold text-slate-950 dark:text-white">
                {initialData.organization.name}
              </span>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Fechar menu"
                onClick={() => setMobileNavOpen(false)}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">{renderNavItems()}</div>
            <div className="border-t border-slate-200 p-3 dark:border-slate-800">
              <form action={signOutAction}>
                <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sair
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <Button
                size="icon"
                variant="outline"
                className="lg:hidden"
                aria-label="Abrir menu de navegação"
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen(true)}
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
              <span className="truncate font-semibold text-slate-950 lg:hidden dark:text-white">
                {initialData.organization.name}
              </span>
              <Badge
                variant={initialData.organization.plan === "pro" ? "success" : "secondary"}
                className="hidden sm:inline-flex"
              >
                Plano {initialData.organization.plan.toUpperCase()}
              </Badge>
              {initialData.mode === "demo" && (
                <Badge variant="warning" className="hidden sm:inline-flex">
                  Modo Demo
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyPublicLink}
                aria-label="Copiar link público de agendamento"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {copied ? "Link copiado!" : "Copiar link"}
                </span>
              </Button>
              <Link href={publicPath} target="_blank">
                <Button variant="primary" size="sm">
                  <span className="hidden sm:inline">Página pública</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
              <SignOutButton label="Sair" hideLabelOnMobile />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
        >
          {/* Analytics KPIs */}
          <section
            aria-label="Indicadores principais"
            className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Agendamentos confirmados</CardDescription>
                <CardTitle className="text-3xl">{metrics.confirmed}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.completed} concluídos · {metrics.total} no total
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Receita estimada
                </CardDescription>
                <CardTitle className="text-3xl text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(metrics.estimatedRevenueCents)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500 dark:text-slate-400">
                Confirmados + concluídos
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Taxa de cancelamento</CardDescription>
                <CardTitle className="text-3xl">{metrics.cancellationRate}%</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.cancelled} cancelamento(s)
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Serviços & Bloqueios</CardDescription>
                <CardTitle className="text-3xl">
                  {initialData.services.filter((s) => s.active).length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500 dark:text-slate-400">
                {initialData.availabilityOverrides.length} exceção(ões) ativa(s)
              </CardContent>
            </Card>
          </section>

          {feedback && (
            <div
              role={feedback.type === "err" ? "alert" : "status"}
              aria-live="polite"
              className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
                feedback.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* TAB 1: Appointments */}
          {activeTab === "appointments" && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <CardTitle>Agenda de atendimentos</CardTitle>
                    <CardDescription>
                      Quando alguém cancela, o horário volta a ficar disponível na hora para novos agendamentos.
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                      <button
                        type="button"
                        aria-pressed={agendaView === "calendar"}
                        onClick={() => setAgendaView("calendar")}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          agendaView === "calendar"
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white"
                            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        }`}
                      >
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        Calendário
                      </button>
                      <button
                        type="button"
                        aria-pressed={agendaView === "list"}
                        onClick={() => setAgendaView("list")}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          agendaView === "list"
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white"
                            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        }`}
                      >
                        <List className="h-3.5 w-3.5" aria-hidden="true" />
                        Lista
                      </button>
                    </div>

                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar cliente ou serviço..."
                        aria-label="Buscar agendamentos"
                        className="h-9 w-52 pl-9 sm:w-56"
                      />
                    </div>

                    <select
                      aria-label="Filtrar por status"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as "all" | AppointmentStatus)
                      }
                      className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="all">Todos os status</option>
                      <option value="confirmed">Confirmados</option>
                      <option value="completed">Concluídos</option>
                      <option value="cancelled">Cancelados</option>
                    </select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {agendaView === "calendar" ? (
                  <WeeklyCalendar
                    appointments={filteredAppointments}
                    timezone={initialData.organization.timezone}
                    onStatusChange={handleStatusChange}
                    isPending={isPending}
                  />
                ) : filteredAppointments.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Nenhum agendamento encontrado com os filtros atuais.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAppointments.map((apt) => (
                      <div
                        key={apt.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {apt.customer_name}
                            </span>
                            <Badge
                              variant={
                                apt.status === "confirmed"
                                  ? "success"
                                  : apt.status === "completed"
                                  ? "secondary"
                                  : "destructive"
                              }
                            >
                              {apt.status === "confirmed"
                                ? "Confirmado"
                                : apt.status === "completed"
                                ? "Concluído"
                                : "Cancelado"}
                            </Badge>
                            {apt.customer_confirmed_at && (
                              <Badge variant="success" className="gap-1">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Cliente confirmou
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300">
                            {apt.service_name}
                            {apt.staff_name ? ` (${apt.staff_name})` : ""} ·{" "}
                            <strong>
                              {formatInTimezone(
                                apt.starts_at,
                                initialData.organization.timezone
                              )}
                            </strong>
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {apt.customer_email}
                            {apt.customer_phone ? ` · ${apt.customer_phone}` : ""}
                            {apt.notes ? ` · "${apt.notes}"` : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/agendamento/${apt.cancellation_token}`}
                            target="_blank"
                          >
                            <Button size="sm" variant="ghost">
                              Link cliente
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </Link>
                          {apt.status === "confirmed" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => handleStatusChange(apt.id, "completed")}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                Concluir
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={isPending}
                                onClick={() => handleStatusChange(apt.id, "cancelled")}
                              >
                                <XCircle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                                Cancelar
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 1B: Waitlist */}
          {activeTab === "waitlist" && (
            <Card>
              <CardHeader>
                <CardTitle>Lista de Espera Automática</CardTitle>
                <CardDescription>
                  Quando um cliente cancela um horário, a próxima pessoa da fila para aquela data é avisada automaticamente por ordem de chegada.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {initialData.waitlistEntries.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Ninguém na lista de espera no momento.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {initialData.waitlistEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.customer_name}
                            </span>
                            <Badge
                              variant={
                                entry.status === "waiting"
                                  ? "warning"
                                  : entry.status === "notified"
                                  ? "success"
                                  : entry.status === "booked"
                                  ? "secondary"
                                  : "destructive"
                              }
                            >
                              {entry.status === "waiting"
                                ? "Aguardando"
                                : entry.status === "notified"
                                ? "Notificado"
                                : entry.status === "booked"
                                ? "Agendado"
                                : "Cancelado"}
                            </Badge>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300">
                            {entry.service_name} · Data desejada:{" "}
                            <strong>
                              {entry.preferred_date.split("-").reverse().join("/")}
                            </strong>
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.customer_email}
                            {entry.customer_phone ? ` · ${entry.customer_phone}` : ""}
                          </p>
                        </div>

                        {entry.status !== "cancelled" && entry.status !== "booked" && (
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleWaitlistStatusChange(entry.id, "booked")}
                            >
                              Marcar agendado
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() =>
                                handleWaitlistStatusChange(entry.id, "cancelled")
                              }
                            >
                              Remover
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 1C: Team / Staff */}
          {activeTab === "staff" && (
            <StaffPanel
              organizationId={initialData.organization.id}
              staffMembers={initialData.staffMembers}
              onFeedback={setFeedback}
            />
          )}

          {/* TAB 2: Services */}
          {activeTab === "services" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Serviços cadastrados</CardTitle>
                  <CardDescription>
                    Defina duração, preço, sinal antecipado e o tempo de intervalo entre atendimentos.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
                  {initialData.services.map((service) => (
                    <div
                      key={service.id}
                      className="flex items-center justify-between gap-4 py-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {service.name}
                          </p>
                          {!service.active && <Badge variant="secondary">Inativo</Badge>}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {service.duration_minutes} min
                          {service.buffer_minutes > 0
                            ? ` + ${service.buffer_minutes} min de intervalo`
                            : ""}{" "}
                          · {formatCurrency(service.price_cents)}
                          {service.deposit_cents > 0
                            ? ` (Sinal ${formatCurrency(service.deposit_cents)})`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleToggleService(service.id, !service.active)}
                        >
                          {service.active ? "Desativar" : "Ativar"}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          aria-label={`Excluir serviço ${service.name}`}
                          onClick={() => handleDeleteService(service.id)}
                        >
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Novo serviço</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateService} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="svc-name">Nome *</Label>
                      <Input
                        id="svc-name"
                        required
                        value={serviceName}
                        onChange={(e) => setServiceName(e.target.value)}
                        placeholder="Ex.: Sessão de Mentoria"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="svc-desc">Descrição</Label>
                      <Input
                        id="svc-desc"
                        value={serviceDesc}
                        onChange={(e) => setServiceDesc(e.target.value)}
                        placeholder="Breve resumo do atendimento"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="svc-duration">Duração (min)</Label>
                        <Input
                          id="svc-duration"
                          type="number"
                          min={10}
                          max={480}
                          required
                          value={serviceDuration}
                          onChange={(e) => setServiceDuration(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="svc-buffer">Intervalo entre clientes (min)</Label>
                        <Input
                          id="svc-buffer"
                          type="number"
                          min={0}
                          max={120}
                          value={serviceBuffer}
                          onChange={(e) => setServiceBuffer(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="svc-price">Preço (R$)</Label>
                        <Input
                          id="svc-price"
                          type="number"
                          min={0}
                          step="0.01"
                          required
                          value={servicePrice}
                          onChange={(e) => setServicePrice(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="svc-deposit">Sinal antecipado (R$)</Label>
                        <Input
                          id="svc-deposit"
                          type="number"
                          min={0}
                          step="0.01"
                          value={serviceDeposit}
                          onChange={(e) => setServiceDeposit(e.target.value)}
                        />
                      </div>
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full"
                      disabled={isPending}
                    >
                      {isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      )}
                      Adicionar serviço
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 3: Availability */}
          {activeTab === "availability" && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Disponibilidade semanal e intervalos</CardTitle>
                    <CardDescription>
                      Configure expediente, horário de almoço e pausas personalizadas no fuso{" "}
                      {initialData.organization.timezone}.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleApplyLunchToAllActive}
                  >
                    <Coffee className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Aplicar almoço (12:00–13:00) aos dias ativos
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {rules.map((rule, idx) => {
                  const dayBreaks = rule.breaks ?? [];
                  return (
                    <div
                      key={rule.day_of_week}
                      className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex min-w-[160px] cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) => {
                              const next = [...rules];
                              next[idx] = { ...rule, enabled: e.target.checked };
                              setRules(next);
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                          />
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {DAY_NAMES_PT[rule.day_of_week]}
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="time"
                            aria-label={`Início ${DAY_NAMES_PT[rule.day_of_week]}`}
                            disabled={!rule.enabled}
                            value={rule.start_time}
                            onChange={(e) => {
                              const next = [...rules];
                              next[idx] = { ...rule, start_time: e.target.value };
                              setRules(next);
                            }}
                            className="w-32"
                          />
                          <span className="text-xs text-slate-400">até</span>
                          <Input
                            type="time"
                            aria-label={`Término ${DAY_NAMES_PT[rule.day_of_week]}`}
                            disabled={!rule.enabled}
                            value={rule.end_time}
                            onChange={(e) => {
                              const next = [...rules];
                              next[idx] = { ...rule, end_time: e.target.value };
                              setRules(next);
                            }}
                            className="w-32"
                          />
                          {rule.enabled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleAddBreak(idx)}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Intervalo
                            </Button>
                          )}
                        </div>
                      </div>

                      {rule.enabled && dayBreaks.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Intervalos / Pausas bloqueadas neste dia
                          </p>
                          {dayBreaks.map((brk, bIdx) => (
                            <div
                              key={bIdx}
                              className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                            >
                              <Input
                                value={brk.label}
                                onChange={(e) =>
                                  handleUpdateBreak(idx, bIdx, "label", e.target.value)
                                }
                                placeholder="Ex.: Almoço, Café, Reunião"
                                aria-label={`Nome do intervalo ${bIdx + 1} de ${DAY_NAMES_PT[rule.day_of_week]}`}
                                className="h-8 w-40 flex-1 min-w-[130px] sm:flex-none"
                              />
                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="time"
                                  value={brk.start_time}
                                  onChange={(e) =>
                                    handleUpdateBreak(idx, bIdx, "start_time", e.target.value)
                                  }
                                  aria-label={`Início do intervalo ${brk.label}`}
                                  className="h-8 w-28"
                                />
                                <span className="text-xs text-slate-400">até</span>
                                <Input
                                  type="time"
                                  value={brk.end_time}
                                  onChange={(e) =>
                                    handleUpdateBreak(idx, bIdx, "end_time", e.target.value)
                                  }
                                  aria-label={`Término do intervalo ${brk.label}`}
                                  className="h-8 w-28"
                                />
                              </div>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Remover intervalo ${brk.label}`}
                                onClick={() => handleRemoveBreak(idx, bIdx)}
                                className="h-8 w-8 ml-auto"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-600" aria-hidden="true" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                <Button
                  variant="primary"
                  onClick={handleSaveAvailability}
                  disabled={isPending}
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Salvar disponibilidade e intervalos
                </Button>
              </CardContent>
            </Card>
          )}

          {/* TAB 4: Overrides / Holidays */}
          {activeTab === "overrides" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Datas bloqueadas e horários especiais</CardTitle>
                  <CardDescription>
                    Exceções têm prioridade sobre a regra semanal na página pública.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {initialData.availabilityOverrides.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Nenhuma exceção cadastrada.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {initialData.availabilityOverrides.map((ov) => (
                        <div
                          key={ov.id}
                          className="flex items-center justify-between gap-4 py-3.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {ov.override_date.split("-").reverse().join("/")}
                              </span>
                              <Badge variant={ov.is_blocked ? "destructive" : "warning"}>
                                {ov.is_blocked
                                  ? "Dia bloqueado"
                                  : `${ov.start_time} – ${ov.end_time}`}
                              </Badge>
                            </div>
                            {ov.reason && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {ov.reason}
                              </p>
                            )}
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remover exceção de ${ov.override_date}`}
                            disabled={isPending}
                            onClick={() => handleDeleteOverride(ov.id)}
                          >
                            <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Adicionar exceção</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateOverride} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="ov-date">Data *</Label>
                      <Input
                        id="ov-date"
                        type="date"
                        required
                        value={overrideDate}
                        onChange={(e) => setOverrideDate(e.target.value)}
                      />
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={overrideBlocked}
                        onChange={(e) => setOverrideBlocked(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                      Bloquear o dia inteiro (feriado / folga)
                    </label>

                    {!overrideBlocked && (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="ov-start">Início</Label>
                          <Input
                            id="ov-start"
                            type="time"
                            required
                            value={overrideStart}
                            onChange={(e) => setOverrideStart(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="ov-end">Término</Label>
                          <Input
                            id="ov-end"
                            type="time"
                            required
                            value={overrideEnd}
                            onChange={(e) => setOverrideEnd(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="ov-reason">Motivo (opcional)</Label>
                      <Input
                        id="ov-reason"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Ex.: Feriado nacional, Congresso..."
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full"
                      disabled={isPending}
                    >
                      {isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      )}
                      Salvar exceção
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 4A: Branding & White-Label */}
          {activeTab === "branding" && (
            <BrandingPanel
              organizationId={initialData.organization.id}
              organizationName={initialData.organization.name}
              organizationSlug={initialData.organization.slug}
              initialConfig={brandConfig}
              onConfigChange={setBrandConfig}
              onFeedback={setFeedback}
            />
          )}

          {/* TAB 4B: Outbound Webhooks */}
          {activeTab === "webhooks" && (
            <WebhooksPanel
              organizationId={initialData.organization.id}
              timezone={initialData.organization.timezone}
              webhooks={initialData.webhooks}
              deliveries={initialData.webhookDeliveries}
              onFeedback={setFeedback}
            />
          )}

          {/* TAB 5: Audit History */}
          {activeTab === "history" && (
            <AuditTimeline
              events={initialData.appointmentEvents}
              timezone={initialData.organization.timezone}
            />
          )}

          {/* TAB 6: QR Code & Embed Widget */}
          {activeTab === "share" && (
            <ShareEmbedPanel
              orgName={initialData.organization.name}
              slug={initialData.organization.slug}
            />
          )}

          {/* TAB 6B: LGPD & Security */}
          {activeTab === "lgpd" && <LgpdPanel data={initialData} />}

          {/* TAB 7: Settings & Plan */}
          {activeTab === "settings" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Dados da organização</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveOrganization} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="org-name">Nome da empresa / profissional</Label>
                      <Input
                        id="org-name"
                        required
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="org-slug">Endereço da sua página (/agendar/...)</Label>
                      <Input
                        id="org-slug"
                        required
                        value={orgSlug}
                        onChange={(e) => setOrgSlug(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="org-tz">Fuso horário</Label>
                      <select
                        id="org-tz"
                        value={orgTimezone}
                        onChange={(e) => setOrgTimezone(e.target.value)}
                        className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {TIMEZONES.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="org-desc">Descrição pública</Label>
                      <textarea
                        id="org-desc"
                        rows={3}
                        value={orgDesc}
                        onChange={(e) => setOrgDesc(e.target.value)}
                        className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <label
                      htmlFor="org-reminders"
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700"
                    >
                      <input
                        id="org-reminders"
                        type="checkbox"
                        checked={remindersEnabled}
                        onChange={(e) => handleToggleReminders(e.target.checked)}
                        disabled={isPending}
                        data-testid="reminders-toggle"
                        className="mt-0.5 h-4 w-4 rounded accent-emerald-600 dark:accent-emerald-400"
                      />
                      <div>
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Lembretes automáticos
                        </span>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Enviar lembretes automáticos aos clientes 24h e 2h antes do
                          horário.
                        </p>
                      </div>
                    </label>
                    <Button type="submit" variant="primary" disabled={isPending}>
                      Salvar configurações
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Seu Plano
                  </CardTitle>
                  <CardDescription>
                    Plano atual:{" "}
                    <strong>{initialData.organization.plan.toUpperCase()}</strong>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-[var(--text-muted)]">
                    Assim que o pagamento for confirmado, todos os recursos do plano
                    Profissional são liberados automaticamente na sua conta.
                  </p>
                  <Button
                    variant="default"
                    className="w-full"
                    onClick={handleStripeCheckout}
                    disabled={isPending}
                  >
                    Fazer upgrade para o Plano Pro
                  </Button>
                </CardContent>
              </Card>
              <div className="lg:col-span-12">
                <DeleteAccountSection
                  organizationName={initialData.organization.name}
                  userEmail={initialData.userEmail}
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
