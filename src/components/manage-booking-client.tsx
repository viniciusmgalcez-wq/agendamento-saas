"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
} from "lucide-react";
import type { PublicAppointmentView } from "@/types/database";
import { cancelBookingByTokenAction } from "@/app/actions/booking";
import { formatInTimezone } from "@/lib/slots";
import { formatCurrency } from "@/lib/utils";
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
}: {
  appointment: PublicAppointmentView;
}) {
  const [status, setStatus] = useState(appointment.status);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleCancel = () => {
    setError(null);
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
          Gerenciamento seguro da sua reserva (sem necessidade de login)
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-2.5">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Serviço</span>
            <span className="font-medium text-slate-900">
              {appointment.service_name} ({appointment.duration_minutes} min)
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Valor</span>
            <span className="font-medium text-slate-900">
              {appointment.price_cents === 0
                ? "Gratuito"
                : formatCurrency(appointment.price_cents)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Data e horário</span>
            <span className="font-semibold text-emerald-700">
              {formatInTimezone(
                appointment.starts_at,
                appointment.organization_timezone
              )}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Fuso horário</span>
            <span className="text-slate-700">
              {appointment.organization_timezone}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Cliente</span>
            <span className="text-slate-900">{appointment.customer_name}</span>
          </div>
          {appointment.notes && (
            <div className="border-t border-slate-200 pt-2 text-xs text-slate-600">
              <strong>Observações:</strong> {appointment.notes}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {status === "confirmed" ? (
          <div className="flex flex-col gap-3 sm:flex-row">
            <a
              href={`/api/appointments/${appointment.cancellation_token}/ics`}
              className="flex-1"
            >
              <Button variant="primary" className="w-full">
                <CalendarPlus className="h-4 w-4" />
                Adicionar ao Calendário (.ics)
              </Button>
            </a>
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
              Cancelar reserva
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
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
      </CardContent>
    </Card>
  );
}
