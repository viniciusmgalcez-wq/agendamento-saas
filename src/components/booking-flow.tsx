"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { TZDate } from "@date-fns/tz";
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  User,
  ExternalLink,
} from "lucide-react";
import { z } from "zod";
import {
  createBookingAction,
  getBusySlotsForDateAction,
  joinWaitlistAction,
} from "@/app/actions/booking";
import {
  calculateAvailableSlots,
  formatInTimezone,
  type AvailableSlot,
} from "@/lib/slots";
import {
  getRadiusClasses,
  normalizeThemeConfig,
} from "@/lib/branding";
import { cn, formatCurrency } from "@/lib/utils";
import type { BusySlot, PublicOrganization, PublicService } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const customerFormSchema = z.object({
  customerName: z.string().trim().min(2, "Informe seu nome completo"),
  customerEmail: z.string().trim().email("Informe um e-mail válido"),
  customerPhone: z.string().trim().max(30).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  lgpdConsent: z.literal(true, {
    error: "É necessário concordar com a Política de Privacidade (LGPD).",
  }),
});

type CustomerFormValues = z.infer<typeof customerFormSchema>;

interface BookingFlowProps {
  organization: PublicOrganization;
  initialDateStr: string;
  initialBusySlots: BusySlot[];
  serverNowIso: string;
}

export function BookingFlow({
  organization,
  initialDateStr,
  initialBusySlots,
  serverNowIso,
}: BookingFlowProps) {
  const brand = useMemo(
    () => normalizeThemeConfig(organization.theme_config),
    [organization.theme_config]
  );
  const radius = useMemo(
    () => getRadiusClasses(brand.borderRadius),
    [brand.borderRadius]
  );

  // Respect tenant defaultTheme if visitor hasn't explicitly chosen a theme
  useEffect(() => {
    try {
      const saved = localStorage.getItem("agendaflow-theme");
      if (!saved && brand.defaultTheme !== "system") {
        document.documentElement.classList.toggle(
          "dark",
          brand.defaultTheme === "dark"
        );
      }
    } catch {
      // ignore storage errors
    }
  }, [brand.defaultTheme]);

  const [selectedService, setSelectedService] = useState<PublicService | null>(
    organization.services[0] ?? null
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [selectedDateStr, setSelectedDateStr] = useState<string>(initialDateStr);
  const [busySlots, setBusySlots] = useState<BusySlot[]>(initialBusySlots);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [loadingSlots, startSlotsTransition] = useTransition();
  const [submitting, startSubmitTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistName, setWaitlistName] = useState("");
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistPhone, setWaitlistPhone] = useState("");
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [joiningWaitlist, startWaitlistTransition] = useTransition();
  const [confirmedBooking, setConfirmedBooking] = useState<{
    id: string;
    cancellationToken: string;
    serviceName: string;
    staffName?: string | null;
    startsAtUtc: string;
    customerName: string;
    customerEmail: string;
    payOnSite?: boolean;
    depositCents?: number;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      notes: "",
      lgpdConsent: false as unknown as true,
    },
  });

  const enabledDays = useMemo(
    () =>
      new Set(
        organization.availability_rules
          .filter((r) => r.enabled)
          .map((r) => r.day_of_week)
      ),
    [organization.availability_rules]
  );

  const overridesByDate = useMemo(() => {
    const map = new Map(
      (organization.availability_overrides ?? []).map((ov) => [
        ov.override_date,
        ov,
      ])
    );
    return map;
  }, [organization.availability_overrides]);

  const dateOptions = useMemo(() => {
    const baseInTz = new TZDate(new Date(serverNowIso).getTime(), organization.timezone);
    return Array.from({ length: 14 }, (_, idx) => {
      const d = addDays(baseInTz, idx);
      const dateStr = format(d, "yyyy-MM-dd");
      const override = overridesByDate.get(dateStr);
      const isEnabled = override
        ? !override.is_blocked
        : enabledDays.has(d.getDay());
      return {
        dateStr,
        weekdayShort: format(d, "EEE", { locale: ptBR }),
        dayNum: format(d, "dd"),
        monthShort: format(d, "MMM", { locale: ptBR }),
        enabled: isEnabled,
        overrideReason: override?.reason ?? null,
      };
    });
  }, [serverNowIso, organization.timezone, enabledDays, overridesByDate]);

  const availableSlots = useMemo(() => {
    if (!selectedService) return [];
    return calculateAvailableSlots({
      dateStr: selectedDateStr,
      timezone: organization.timezone,
      durationMinutes: selectedService.duration_minutes,
      bufferMinutes: selectedService.buffer_minutes ?? 0,
      availabilityRules: organization.availability_rules,
      availabilityOverrides: organization.availability_overrides ?? [],
      busySlots,
      now: new Date(serverNowIso),
    });
  }, [selectedService, selectedDateStr, organization, busySlots, serverNowIso]);

  const handleDateChange = (newDateStr: string, staffOverride?: string) => {
    const activeStaff = staffOverride !== undefined ? staffOverride : selectedStaffId;
    setSelectedDateStr(newDateStr);
    setSelectedSlot(null);
    setErrorMessage(null);
    setWaitlistSuccess(false);
    setWaitlistError(null);

    startSlotsTransition(async () => {
      const slots = await getBusySlotsForDateAction(
        organization.slug,
        newDateStr,
        organization.timezone,
        activeStaff || null
      );
      setBusySlots(slots);
    });
  };

  const handleStaffChange = (staffId: string) => {
    setSelectedStaffId(staffId);
    handleDateChange(selectedDateStr, staffId);
  };

  const handleJoinWaitlist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setWaitlistError(null);
    startWaitlistTransition(async () => {
      const res = await joinWaitlistAction({
        orgSlug: organization.slug,
        serviceId: selectedService.id,
        preferredDate: selectedDateStr,
        customerName: waitlistName,
        customerEmail: waitlistEmail,
        customerPhone: waitlistPhone,
      });
      if (!res.ok) {
        setWaitlistError(res.error ?? "Erro ao entrar na lista de espera.");
        return;
      }
      setWaitlistSuccess(true);
      setWaitlistName("");
      setWaitlistEmail("");
      setWaitlistPhone("");
    });
  };

  const handleServiceSelect = (service: PublicService) => {
    setSelectedService(service);
    setSelectedSlot(null);
    setErrorMessage(null);
  };

  const onSubmit = (values: CustomerFormValues) => {
    if (!selectedService || !selectedSlot) {
      setErrorMessage("Selecione um serviço e um horário disponível.");
      return;
    }

    setErrorMessage(null);
    startSubmitTransition(async () => {
      const res = await createBookingAction({
        orgSlug: organization.slug,
        serviceId: selectedService.id,
        staffId: selectedStaffId || undefined,
        startsAtUtc: selectedSlot.startsAtUtc,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        customerPhone: values.customerPhone,
        notes: values.notes,
      });

      if (!res.ok || !res.booking) {
        setErrorMessage(res.error ?? "Erro ao confirmar agendamento.");
        if (res.conflict) {
          const freshBusy = await getBusySlotsForDateAction(
            organization.slug,
            selectedDateStr,
            organization.timezone,
            selectedStaffId || null
          );
          setBusySlots(freshBusy);
          setSelectedSlot(null);
        }
        return;
      }

      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }

      setConfirmedBooking({
        id: res.booking.id,
        cancellationToken: res.booking.cancellationToken,
        serviceName: res.booking.serviceName,
        staffName: res.booking.staffName ?? null,
        startsAtUtc: res.booking.startsAtUtc,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        payOnSite: res.booking.payOnSite,
        depositCents: res.booking.depositCents,
      });
      reset();
    });
  };

  if (confirmedBooking) {
    return (
      <Card
        className="mx-auto max-w-xl border-emerald-200 dark:border-emerald-900"
        data-testid="booking-confirmation"
      >
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl text-slate-950 dark:text-white">
            Agendamento confirmado!
          </CardTitle>
          <CardDescription>
            Enviamos os detalhes para{" "}
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {confirmedBooking.customerEmail}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Profissional / Local</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{organization.name}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Serviço</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {confirmedBooking.serviceName}
              </span>
            </div>
            {confirmedBooking.staffName && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Profissional</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {confirmedBooking.staffName}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Data e horário</span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {formatInTimezone(confirmedBooking.startsAtUtc, organization.timezone)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Cliente</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {confirmedBooking.customerName}
              </span>
            </div>
          </div>

          {confirmedBooking.payOnSite && (
            <div
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
              data-testid="pay-on-site-notice"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Pagamento do sinal: seu horário já está confirmado. O sinal de{" "}
                {formatCurrency(confirmedBooking.depositCents ?? 0)} será pago
                no local, no dia do atendimento.
              </span>
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <a
              href={`/api/appointments/${confirmedBooking.cancellationToken}/ics`}
              className="flex-1"
            >
              <Button variant="primary" className="w-full">
                <CalendarPlus className="h-4 w-4" />
                Adicionar à minha agenda
              </Button>
            </a>
            <Link
              href={`/agendamento/${confirmedBooking.cancellationToken}`}
              className="flex-1"
            >
              <Button variant="outline" className="w-full" data-testid="manage-booking-link">
                Gerenciar / Cancelar
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              setConfirmedBooking(null);
              setSelectedSlot(null);
              handleDateChange(selectedDateStr);
            }}
          >
            Fazer outro agendamento
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left column: Services + Date + Slots */}
      <div className="min-w-0 space-y-6 lg:col-span-7">
        {/* Step 1: Service */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Badge variant="default">1</Badge>
              Escolha o serviço
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {organization.services.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum serviço ativo disponível no momento.
              </p>
            ) : (
              organization.services.map((service) => {
                const isSelected = selectedService?.id === service.id;
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => handleServiceSelect(service)}
                    data-testid={`service-option-${service.id}`}
                    aria-pressed={isSelected}
                    style={
                      isSelected
                        ? {
                            borderColor: "var(--brand-primary)",
                            boxShadow: "0 0 0 1px var(--brand-primary)",
                            backgroundColor: "var(--brand-soft-bg)",
                          }
                        : undefined
                    }
                    className={cn(
                      "flex w-full items-start justify-between border p-4 text-left transition-all cursor-pointer",
                      radius.card,
                      !isSelected &&
                        "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <div className="pr-4">
                      <p
                        className="font-semibold"
                        style={{
                          color: isSelected
                            ? "var(--brand-soft-text)"
                            : "var(--text-primary)",
                        }}
                      >
                        {service.name}
                      </p>
                      {service.description && (
                        <p
                          className="mt-1 text-xs"
                          style={{
                            color: isSelected
                              ? "var(--brand-soft-text)"
                              : "var(--text-muted)",
                          }}
                        >
                          {service.description}
                        </p>
                      )}
                      <div
                        className="mt-2 flex flex-wrap items-center gap-2 text-xs"
                        style={{
                          color: isSelected
                            ? "var(--brand-soft-text)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Clock
                            className="h-3.5 w-3.5"
                            style={{ color: "var(--brand-primary)" }}
                            aria-hidden="true"
                          />
                          {service.duration_minutes} min
                        </span>
                        {service.deposit_cents > 0 && (
                          <Badge variant="warning">
                            Sinal: {formatCurrency(service.deposit_cents)}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <span
                      className="shrink-0 font-semibold"
                      style={{
                        color: isSelected
                          ? "var(--brand-soft-text)"
                          : "var(--text-primary)",
                      }}
                    >
                      {service.price_cents === 0
                        ? "Gratuito"
                        : formatCurrency(service.price_cents)}
                    </span>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Step 2: Date & Time Slots */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Badge variant="default">2</Badge>
              Escolha a data e o horário
            </CardTitle>
            <CardDescription className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Horários exibidos no fuso {organization.timezone}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {organization.staff_members && organization.staff_members.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Profissional (opcional)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={selectedStaffId === ""}
                    style={
                      selectedStaffId === ""
                        ? {
                            backgroundColor: "var(--brand-primary)",
                            borderColor: "var(--brand-primary)",
                            color: "var(--brand-on-primary)",
                          }
                        : undefined
                    }
                    onClick={() => handleStaffChange("")}
                    className={cn(
                      "border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      radius.button,
                      selectedStaffId !== "" &&
                        "border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]"
                    )}
                  >
                    Qualquer profissional disponível
                  </button>
                  {organization.staff_members.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={selectedStaffId === st.id}
                      style={
                        selectedStaffId === st.id
                          ? {
                              backgroundColor: "var(--brand-primary)",
                              borderColor: "var(--brand-primary)",
                              color: "var(--brand-on-primary)",
                            }
                          : undefined
                      }
                      onClick={() => handleStaffChange(st.id)}
                      className={cn(
                        "border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                        radius.button,
                        selectedStaffId !== st.id &&
                          "border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]"
                      )}
                    >
                      {st.name}
                      {st.role_title ? ` · ${st.role_title}` : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex max-w-full gap-2 overflow-x-auto pb-2">
              {dateOptions.map((opt) => {
                const isSelected = selectedDateStr === opt.dateStr;
                return (
                  <button
                    key={opt.dateStr}
                    type="button"
                    disabled={!opt.enabled}
                    onClick={() => handleDateChange(opt.dateStr)}
                    data-testid={`date-option-${opt.dateStr}`}
                    aria-pressed={isSelected}
                    style={
                      isSelected
                        ? {
                            backgroundColor: "var(--brand-primary)",
                            borderColor: "var(--brand-primary)",
                            color: "var(--brand-on-primary)",
                          }
                        : undefined
                    }
                    className={cn(
                      "flex min-w-[68px] flex-col items-center border px-3 py-2.5 text-center transition-all cursor-pointer",
                      radius.card,
                      !opt.enabled &&
                        "cursor-not-allowed border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-placeholder)] opacity-50",
                      opt.enabled &&
                        !isSelected &&
                        "border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]",
                      isSelected && "shadow-xs"
                    )}
                  >
                    <span className="text-[11px] uppercase">{opt.weekdayShort}</span>
                    <span className="text-lg font-bold leading-tight">
                      {opt.dayNum}
                    </span>
                    <span className="text-[11px] capitalize">{opt.monthShort}</span>
                  </button>
                );
              })}
            </div>

            <div>
              {loadingSlots ? (
                <div className="flex items-center justify-center py-8 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Consultando horários livres...
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Nenhum horário disponível para esta data.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowWaitlistForm(true)}
                  >
                    Entrar na lista de espera para {selectedDateStr.split("-").reverse().join("/")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {availableSlots.map((slot) => {
                      const isSelected =
                        selectedSlot?.startsAtUtc === slot.startsAtUtc;
                      return (
                        <button
                          key={slot.startsAtUtc}
                          type="button"
                          onClick={() => {
                            setSelectedSlot(slot);
                            setErrorMessage(null);
                          }}
                          data-testid={`slot-option-${slot.label}`}
                          aria-pressed={isSelected}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: "var(--brand-primary)",
                                  borderColor: "var(--brand-primary)",
                                  color: "var(--brand-on-primary)",
                                }
                              : undefined
                          }
                          className={cn(
                            "border px-3 py-2 text-sm font-semibold transition-all cursor-pointer",
                            radius.button,
                            isSelected
                              ? "shadow-xs"
                              : "border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                          )}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm((v) => !v)}
                      className="text-xs text-slate-500 hover:text-emerald-700 underline cursor-pointer"
                    >
                      Não encontrou o horário ideal? Entrar na lista de espera
                    </button>
                  </div>
                </div>
              )}

              {showWaitlistForm && selectedService && (
                <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900 dark:bg-amber-950/40">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Lista de Espera — {selectedDateStr.split("-").reverse().join("/")}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm(false)}
                      className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                  {waitlistSuccess ? (
                    <p className="text-sm text-emerald-700 font-medium">
                      Você entrou na fila! Se uma vaga abrir neste dia, avisaremos por e-mail.
                    </p>
                  ) : (
                    <form onSubmit={handleJoinWaitlist} className="grid gap-3 sm:grid-cols-2">
                      <Input
                        required
                        placeholder="Seu nome *"
                        value={waitlistName}
                        onChange={(e) => setWaitlistName(e.target.value)}
                      />
                      <Input
                        required
                        type="email"
                        placeholder="Seu e-mail *"
                        value={waitlistEmail}
                        onChange={(e) => setWaitlistEmail(e.target.value)}
                      />
                      <Input
                        placeholder="WhatsApp (opcional)"
                        value={waitlistPhone}
                        onChange={(e) => setWaitlistPhone(e.target.value)}
                      />
                      <Button type="submit" variant="primary" disabled={joiningWaitlist}>
                        {joiningWaitlist && <Loader2 className="h-4 w-4 animate-spin" />}
                        Entrar na fila
                      </Button>
                      {waitlistError && (
                        <p className="text-xs text-red-600 sm:col-span-2">{waitlistError}</p>
                      )}
                    </form>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right column: Step 3 Customer Details & Summary */}
      <div className="min-w-0 lg:col-span-5">
        <Card className="sticky top-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Badge variant="default">3</Badge>
              Seus dados
            </CardTitle>
            <CardDescription>
              Preencha para confirmar sua reserva imediatamente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedService && (
              <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{selectedService.name}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {selectedSlot
                    ? `${formatInTimezone(selectedSlot.startsAtUtc, organization.timezone)} (${selectedService.duration_minutes} min)`
                    : "Selecione um horário no passo 2"}
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="customerName">Nome completo *</Label>
                <Input
                  id="customerName"
                  placeholder="Ex.: Maria Oliveira"
                  {...register("customerName")}
                />
                {errors.customerName && (
                  <p className="text-xs text-red-600">
                    {errors.customerName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="customerEmail">E-mail *</Label>
                <Input
                  id="customerEmail"
                  type="email"
                  placeholder="maria@exemplo.com"
                  {...register("customerEmail")}
                />
                {errors.customerEmail && (
                  <p className="text-xs text-red-600">
                    {errors.customerEmail.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="customerPhone">WhatsApp / Telefone</Label>
                <Input
                  id="customerPhone"
                  placeholder="(11) 99999-0000"
                  {...register("customerPhone")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notes">Observações (opcional)</Label>
                <textarea
                  id="notes"
                  rows={3}
                  placeholder="Alguma informação importante para o atendimento?"
                  className="flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                  {...register("notes")}
                />
              </div>

              <div className="space-y-1">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    data-testid="lgpd-consent-checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900"
                    {...register("lgpdConsent")}
                  />
                  <span>
                    Concordo com o tratamento dos meus dados exclusivamente para
                    este agendamento, conforme a{" "}
                    <Link
                      href="/privacidade"
                      target="_blank"
                      className="font-medium text-emerald-700 underline dark:text-emerald-400"
                    >
                      Política de Privacidade (LGPD)
                    </Link>
                    .
                  </span>
                </label>
                {errors.lgpdConsent && (
                  <p className="text-xs text-red-600">
                    {errors.lgpdConsent.message}
                  </p>
                )}
              </div>

              {errorMessage && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className={cn("w-full", radius.button)}
                disabled={!selectedService || !selectedSlot || submitting}
                data-testid="confirm-booking-button"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <User className="h-4 w-4" />
                )}
                Confirmar Agendamento
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
