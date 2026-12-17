"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { TZDate } from "@date-fns/tz";
import {
  CalendarPlus,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  Download,
  ShieldAlert,
} from "lucide-react";
import type {
  BusySlot,
  PublicAppointmentView,
  PublicOrganization,
} from "@/types/database";
import {
  anonymizeBookingByTokenAction,
  cancelBookingByTokenAction,
  getBusySlotsForDateAction,
  rescheduleBookingByTokenAction,
} from "@/app/actions/booking";
import {
  calculateAvailableSlots,
  formatInTimezone,
  type AvailableSlot,
} from "@/lib/slots";
import { cn, formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ManageBookingClient({
  appointment,
  organization,
  serverNowIso,
  confirmadoParam,
}: {
  appointment: PublicAppointmentView;
  organization: PublicOrganization | null;
  serverNowIso: string;
  confirmadoParam?: string;
}) {
  const customerConfirmedAt = appointment.customer_confirmed_at ?? null;
  const attendanceConfirmed =
    confirmadoParam === "1" || customerConfirmedAt != null;
  const attendanceFailed = confirmadoParam === "0" && !attendanceConfirmed;

  const [status, setStatus] = useState(appointment.status);
  const [startsAt, setStartsAt] = useState(appointment.starts_at);
  const [customerName, setCustomerName] = useState(appointment.customer_name);
  const [anonymized, setAnonymized] = useState(
    appointment.customer_name.includes("Anonimizado")
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Reschedule UI state
  const [showReschedule, setShowReschedule] = useState(false);
  const [selectedDateStr, setSelectedDateStr] = useState<string>("");
  const [busySlots, setBusySlots] = useState<BusySlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [loadingSlots, startSlotsTransition] = useTransition();

  const enabledDays = useMemo(
    () =>
      new Set(
        (organization?.availability_rules ?? [])
          .filter((r) => r.enabled)
          .map((r) => r.day_of_week)
      ),
    [organization]
  );

  const overridesByDate = useMemo(
    () =>
      new Map(
        (organization?.availability_overrides ?? []).map((ov) => [
          ov.override_date,
          ov,
        ])
      ),
    [organization]
  );

  const dateOptions = useMemo(() => {
    const baseInTz = new TZDate(
      new Date(serverNowIso).getTime(),
      appointment.organization_timezone
    );
    return Array.from({ length: 14 }, (_, idx) => {
      const d = addDays(baseInTz, idx + 1);
      const dateStr = format(d, "yyyy-MM-dd");
      const override = overridesByDate.get(dateStr);
      const enabled = override
        ? !override.is_blocked
        : enabledDays.has(d.getDay());
      return {
        dateStr,
        weekdayShort: format(d, "EEE", { locale: ptBR }),
        dayNum: format(d, "dd"),
        monthShort: format(d, "MMM", { locale: ptBR }),
        enabled,
      };
    });
  }, [
    serverNowIso,
    appointment.organization_timezone,
    enabledDays,
    overridesByDate,
  ]);

  const availableSlots = useMemo(() => {
    if (!organization || !selectedDateStr) return [];
    const matchingService = organization.services.find(
      (s) => s.name === appointment.service_name
    );
    return calculateAvailableSlots({
      dateStr: selectedDateStr,
      timezone: appointment.organization_timezone,
      durationMinutes: appointment.duration_minutes,
      bufferMinutes: matchingService?.buffer_minutes ?? 0,
      availabilityRules: organization.availability_rules,
      availabilityOverrides: organization.availability_overrides ?? [],
      busySlots,
      now: new Date(serverNowIso),
    });
  }, [
    organization,
    selectedDateStr,
    appointment.organization_timezone,
    appointment.duration_minutes,
    appointment.service_name,
    busySlots,
    serverNowIso,
  ]);

  const loadSlotsForDate = (dateStr: string) => {
    setSelectedDateStr(dateStr);
    setSelectedSlot(null);
    setError(null);
    startSlotsTransition(async () => {
      const busy = await getBusySlotsForDateAction(
        appointment.organization_slug,
        dateStr,
        appointment.organization_timezone
      );
      setBusySlots(busy);
    });
  };

  const handleOpenReschedule = () => {
    setShowReschedule((prev) => {
      const next = !prev;
      if (next && !selectedDateStr) {
        const firstEnabled = dateOptions.find((d) => d.enabled);
        if (firstEnabled) {
          loadSlotsForDate(firstEnabled.dateStr);
        }
      }
      return next;
    });
    setError(null);
    setSuccessMsg(null);
  };

  const handleConfirmReschedule = () => {
    if (!selectedSlot) return;
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await rescheduleBookingByTokenAction(
        appointment.cancellation_token,
        selectedSlot.startsAtUtc,
        appointment.organization_slug
      );
      if (!res.ok || !res.startsAtUtc) {
        setError(res.error ?? "Não foi possível reagendar.");
        if (res.conflict && selectedDateStr) {
          loadSlotsForDate(selectedDateStr);
        }
        return;
      }
      setStartsAt(res.startsAtUtc);
      setShowReschedule(false);
      setSelectedSlot(null);
      setSuccessMsg(
        "Horário reagendado com sucesso! O horário anterior foi liberado automaticamente."
      );
    });
  };

  const handleCancel = () => {
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await cancelBookingByTokenAction(
        appointment.cancellation_token,
        appointment.organization_slug
      );
      if (!res.ok) {
        setError(res.error ?? "Não foi possível cancelar.");
        return;
      }
      setStatus("cancelled");
      setShowReschedule(false);
    });
  };

  const handleAnonymize = () => {
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await anonymizeBookingByTokenAction(
        appointment.cancellation_token,
        appointment.organization_slug
      );
      if (!res.ok) {
        setError(res.error ?? "Não foi possível anonimizar os dados.");
        return;
      }
      setCustomerName("Titular Anonimizado (LGPD)");
      setAnonymized(true);
      if (status === "confirmed") setStatus("cancelled");
      setShowReschedule(false);
      setSuccessMsg(
        "Seus dados pessoais foram anonimizados irreversivelmente conforme a LGPD (Art. 18)."
      );
    });
  };

  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-xl">{appointment.organization_name}</CardTitle>
          <Badge
            variant={
              status === "confirmed"
                ? "success"
                : status === "completed"
                ? "secondary"
                : "destructive"
            }
          >
            {status === "confirmed"
              ? "Confirmado"
              : status === "completed"
              ? "Concluído"
              : "Cancelado"}
          </Badge>
        </div>
        <CardDescription>
          Aqui você pode confirmar os detalhes, remarcar ou cancelar seu horário
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {attendanceConfirmed && (
          <div
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
            data-testid="attendance-confirmed-banner"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Presença confirmada. Até lá!</span>
          </div>
        )}

        {attendanceFailed && (
          <div
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
            data-testid="attendance-failed-banner"
          >
            <XCircle className="h-4 w-4 shrink-0" />
            <span>
              Não foi possível confirmar sua presença. Se o link expirou,
              cancele ou reagende abaixo.
            </span>
          </div>
        )}

        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Serviço</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {appointment.service_name} ({appointment.duration_minutes} min)
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Valor</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {appointment.price_cents === 0
                ? "Gratuito"
                : formatCurrency(appointment.price_cents)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Data e horário</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400" data-testid="booking-datetime">
              {formatInTimezone(startsAt, appointment.organization_timezone)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Fuso horário</span>
            <span className="text-slate-700 dark:text-slate-300">
              {appointment.organization_timezone}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Cliente</span>
            <span className="text-slate-900 dark:text-slate-100">{customerName}</span>
          </div>
          {appointment.notes && (
            <div className="border-t border-slate-200 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <strong>Observações:</strong> {appointment.notes}
            </div>
          )}
        </div>

        {successMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {status === "confirmed" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <a
                href={`/api/appointments/${appointment.cancellation_token}/ics`}
                className="flex-1 min-w-[180px]"
              >
                <Button variant="primary" className="w-full">
                  <CalendarPlus className="h-4 w-4" />
                  Adicionar à minha agenda
                </Button>
              </a>

              {organization && (
                <Button
                  variant="outline"
                  onClick={handleOpenReschedule}
                  disabled={isPending}
                  data-testid="toggle-reschedule-button"
                >
                  <CalendarClock className="h-4 w-4" />
                  {showReschedule ? "Fechar reagendamento" : "Reagendar"}
                </Button>
              )}

              <Button
                variant="outline"
                className="border-red-200 text-red-700 hover:bg-red-50"
                disabled={isPending}
                onClick={handleCancel}
                data-testid="cancel-booking-button"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Cancelar
              </Button>
            </div>

            {showReschedule && organization && (
              <div className="min-w-0 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Escolha a nova data e horário
                </p>

                <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
                  {dateOptions.map((opt) => {
                    const isSelected = selectedDateStr === opt.dateStr;
                    return (
                      <button
                        key={opt.dateStr}
                        type="button"
                        disabled={!opt.enabled}
                        onClick={() => loadSlotsForDate(opt.dateStr)}
                        className={cn(
                          "flex min-w-[62px] flex-col items-center rounded-lg border px-2.5 py-2 text-center text-xs transition-all cursor-pointer",
                          !opt.enabled &&
                            "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-700",
                          opt.enabled &&
                            !isSelected &&
                            "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-emerald-500",
                          isSelected &&
                            "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                        )}
                      >
                        <span className="uppercase text-[10px]">{opt.weekdayShort}</span>
                        <span className="text-base font-bold">{opt.dayNum}</span>
                        <span className="capitalize text-[10px]">{opt.monthShort}</span>
                      </button>
                    );
                  })}
                </div>

                {loadingSlots ? (
                  <div className="flex items-center justify-center py-5 text-xs text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Buscando horários disponíveis...
                  </div>
                ) : availableSlots.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Nenhum horário livre nesta data. Selecione outro dia.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {availableSlots.map((slot) => {
                      const isSelected =
                        selectedSlot?.startsAtUtc === slot.startsAtUtc;
                      return (
                        <button
                          key={slot.startsAtUtc}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer",
                            isSelected
                              ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                              : "border-slate-200 bg-white text-slate-800 hover:border-emerald-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-emerald-500"
                          )}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <Button
                  variant="primary"
                  className="w-full"
                  disabled={!selectedSlot || isPending}
                  onClick={handleConfirmReschedule}
                  data-testid="confirm-reschedule-button"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirmar novo horário
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {status === "cancelled" ? (
                <>
                  <XCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>
                    Reserva cancelada. O horário foi liberado automaticamente na agenda.
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Este atendimento já foi concluído.</span>
                </>
              )}
            </div>

            <Link href={`/agendar/${appointment.organization_slug}`} className="block">
              <Button variant="primary" className="w-full">
                Agendar novo horário
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}

        {/* Direitos de privacidade (LGPD) */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Privacidade e seus dados (LGPD)
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/appointments/${appointment.cancellation_token}/export`}
            >
              <Button size="sm" variant="outline">
                <Download className="h-3.5 w-3.5" />
                Baixar cópia dos meus dados
              </Button>
            </a>
            {!anonymized && (
              <Button
                size="sm"
                variant="ghost"
                className="text-red-700 hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-950/60"
                disabled={isPending}
                onClick={handleAnonymize}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Apagar meus dados pessoais
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
