"use client";

import { useMemo, useState, useTransition } from "react";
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
} from "lucide-react";
import { AuditTimeline } from "@/components/audit-timeline";
import { LgpdPanel } from "@/components/lgpd-panel";
import { ShareEmbedPanel } from "@/components/share-embed-panel";
import { StaffPanel } from "@/components/staff-panel";
import { WebhooksPanel } from "@/components/webhooks-panel";
import { WeeklyCalendar } from "@/components/weekly-calendar";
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
import { DAY_NAMES_PT, TIMEZONES, formatCurrency } from "@/lib/utils";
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
  | "webhooks"
  | "history"
  | "share"
  | "lgpd"
  | "settings";

export function DashboardClient({ initialData }: { initialData: DashboardData }) {
  const [activeTab, setActiveTab] = useState<TabId>("appointments");
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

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
    initialData.availabilityRules
  );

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

  const publicPath = `/agendar/${initialData.organization.slug}`;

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
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Erro ao salvar organização." });
      } else {
        setFeedback({ type: "ok", text: "Configurações atualizadas com sucesso." });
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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <CalendarCheck className="h-5 w-5" />
              </span>
              <span>{initialData.organization.name}</span>
            </Link>
            <Badge variant={initialData.organization.plan === "pro" ? "success" : "secondary"}>
              Plano {initialData.organization.plan.toUpperCase()}
            </Badge>
            {initialData.mode === "demo" && (
              <Badge variant="warning">Modo Demo</Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyPublicLink}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Link copiado!" : "Copiar link público"}
            </Button>
            <Link href={publicPath} target="_blank">
              <Button variant="outline" size="sm">
                Abrir página pública
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOut className="h-4 w-4" />
                Sair
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Analytics KPIs */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Agendamentos confirmados</CardDescription>
              <CardTitle className="text-3xl">{metrics.confirmed}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              {metrics.completed} concluídos · {metrics.total} no total
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                Receita estimada
              </CardDescription>
              <CardTitle className="text-3xl text-emerald-700">
                {formatCurrency(metrics.estimatedRevenueCents)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Confirmados + concluídos
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Taxa de cancelamento</CardDescription>
              <CardTitle className="text-3xl">{metrics.cancellationRate}%</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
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
            <CardContent className="text-xs text-slate-500">
              {initialData.availabilityOverrides.length} exceção(ões) ativa(s)
            </CardContent>
          </Card>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "appointments" as const, label: "Agenda", icon: CalendarCheck },
            {
              id: "waitlist" as const,
              label: `Lista de Espera (${initialData.waitlistEntries.filter((w) => w.status === "waiting").length})`,
              icon: Users,
            },
            {
              id: "staff" as const,
              label: `Equipe (${initialData.staffMembers.filter((s) => s.active).length})`,
              icon: UserCheck,
            },
            { id: "services" as const, label: "Serviços", icon: Briefcase },
            { id: "availability" as const, label: "Disponibilidade", icon: Clock },
            { id: "overrides" as const, label: "Bloqueios / Feriados", icon: CalendarOff },
            { id: "webhooks" as const, label: "Webhooks", icon: Webhook },
            { id: "history" as const, label: "Histórico", icon: History },
            { id: "share" as const, label: "QR & Embed", icon: QrCode },
            { id: "lgpd" as const, label: "LGPD & Segurança", icon: ShieldCheck },
            { id: "settings" as const, label: "Configurações & Plano", icon: Settings },
          ].map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant={activeTab === id ? "default" : "ghost"}
              size="sm"
              onClick={() => {
                setActiveTab(id);
                setFeedback(null);
              }}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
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
                    Cancelamentos liberam o horário automaticamente na constraint GiST do banco.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setAgendaView("calendar")}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        agendaView === "calendar"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      Calendário
                    </button>
                    <button
                      type="button"
                      onClick={() => setAgendaView("list")}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        agendaView === "list"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      Lista
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar cliente ou serviço..."
                      className="w-56 pl-9 h-9"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as "all" | AppointmentStatus)
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
                <p className="py-8 text-center text-sm text-slate-500">
                  Nenhum agendamento encontrado com os filtros atuais.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredAppointments.map((apt) => (
                    <div
                      key={apt.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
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
                        </div>
                        <p className="text-sm text-slate-600">
                          {apt.service_name}
                          {apt.staff_name ? ` (${apt.staff_name})` : ""} ·{" "}
                          <strong>
                            {formatInTimezone(
                              apt.starts_at,
                              initialData.organization.timezone
                            )}
                          </strong>
                        </p>
                        <p className="text-xs text-slate-500">
                          {apt.customer_email}
                          {apt.customer_phone ? ` · ${apt.customer_phone}` : ""}
                          {apt.notes ? ` · "${apt.notes}"` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/agendamento/${apt.cancellation_token}`}
                          target="_blank"
                        >
                          <Button size="sm" variant="ghost">
                            Link cliente
                            <ExternalLink className="h-3.5 w-3.5" />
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
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Concluir
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => handleStatusChange(apt.id, "cancelled")}
                            >
                              <XCircle className="h-3.5 w-3.5 text-red-600" />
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
              <CardTitle>Lista de Espera Inteligente (FIFO)</CardTitle>
              <CardDescription>
                Quando um cliente cancela um horário, o primeiro da fila para aquela data é
                notificado automaticamente via <code className="text-xs">FOR UPDATE SKIP LOCKED</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {initialData.waitlistEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Ninguém na lista de espera no momento.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {initialData.waitlistEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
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
                        <p className="text-sm text-slate-600">
                          {entry.service_name} · Data desejada:{" "}
                          <strong>
                            {entry.preferred_date.split("-").reverse().join("/")}
                          </strong>
                        </p>
                        <p className="text-xs text-slate-500">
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
                  Defina duração, preço e tempo de intervalo (buffer) pós-atendimento.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {initialData.services.map((service) => (
                  <div
                    key={service.id}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900">{service.name}</p>
                        {!service.active && <Badge variant="secondary">Inativo</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">
                        {service.duration_minutes} min
                        {service.buffer_minutes > 0
                          ? ` + ${service.buffer_minutes} min buffer`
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
                        title="Excluir serviço"
                        onClick={() => handleDeleteService(service.id)}
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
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
                      <Label htmlFor="svc-buffer">Buffer (min)</Label>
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
                      <Label htmlFor="svc-deposit">Sinal Stripe (R$)</Label>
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
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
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
              <CardTitle>Disponibilidade semanal</CardTitle>
              <CardDescription>
                Defina os dias e horários em que clientes podem agendar no fuso{" "}
                {initialData.organization.timezone}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rules.map((rule, idx) => (
                <div
                  key={rule.day_of_week}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3"
                >
                  <label className="flex items-center gap-3 min-w-[170px] cursor-pointer">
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
                    <span className="text-sm font-medium text-slate-800">
                      {DAY_NAMES_PT[rule.day_of_week]}
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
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
                      disabled={!rule.enabled}
                      value={rule.end_time}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...rule, end_time: e.target.value };
                        setRules(next);
                      }}
                      className="w-32"
                    />
                  </div>
                </div>
              ))}

              <Button
                variant="primary"
                onClick={handleSaveAvailability}
                disabled={isPending}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar disponibilidade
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
                  <p className="py-8 text-center text-sm text-slate-500">
                    Nenhuma exceção cadastrada.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {initialData.availabilityOverrides.map((ov) => (
                      <div
                        key={ov.id}
                        className="flex items-center justify-between gap-4 py-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {ov.override_date.split("-").reverse().join("/")}
                            </span>
                            <Badge variant={ov.is_blocked ? "destructive" : "warning"}>
                              {ov.is_blocked
                                ? "Dia bloqueado"
                                : `${ov.start_time} – ${ov.end_time}`}
                            </Badge>
                          </div>
                          {ov.reason && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {ov.reason}
                            </p>
                          )}
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDeleteOverride(ov.id)}
                        >
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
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

                  <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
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
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Salvar exceção
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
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
                    <Label htmlFor="org-name">Nome da organização</Label>
                    <Input
                      id="org-name"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-slug">Slug público (/agendar/...)</Label>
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
                      className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
                      className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    />
                  </div>
                  <Button type="submit" variant="primary" disabled={isPending}>
                    Salvar configurações
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  Assinatura Stripe
                </CardTitle>
                <CardDescription>
                  Plano atual:{" "}
                  <strong>{initialData.organization.plan.toUpperCase()}</strong>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-600">
                  O webhook <code className="text-xs">/api/webhooks/stripe</code>{" "}
                  atualiza automaticamente o plano da organização após a confirmação de
                  pagamento.
                </p>
                <Button
                  variant="default"
                  className="w-full"
                  onClick={handleStripeCheckout}
                  disabled={isPending}
                >
                  Fazer upgrade para Pro (Stripe)
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
