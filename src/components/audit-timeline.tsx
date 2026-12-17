"use client";

import {
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  History,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { AppointmentEvent } from "@/types/database";
import { formatInTimezone } from "@/lib/slots";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const EVENT_META = {
  created: {
    label: "Agendamento criado",
    icon: CalendarCheck,
    badge: "success" as const,
  },
  rescheduled: {
    label: "Horário reagendado",
    icon: CalendarClock,
    badge: "warning" as const,
  },
  completed: {
    label: "Atendimento concluído",
    icon: CheckCircle2,
    badge: "secondary" as const,
  },
  cancelled: {
    label: "Reserva cancelada",
    icon: XCircle,
    badge: "destructive" as const,
  },
  anonymized: {
    label: "Dados anonimizados (LGPD)",
    icon: ShieldAlert,
    badge: "outline" as const,
  },
};

export function AuditTimeline({
  events,
  timezone,
}: {
  events: AppointmentEvent[];
  timezone: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5 text-emerald-600" />
          Histórico de Eventos (Audit Log)
        </CardTitle>
        <CardDescription>
          Rastreabilidade automática via trigger PostgreSQL para criações,
          reagendamentos e cancelamentos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Nenhum evento registrado ainda.
          </p>
        ) : (
          <ol className="relative space-y-5 border-l border-slate-200 pl-6 dark:border-slate-800">
            {events.map((ev) => {
              const meta = EVENT_META[ev.event_type] ?? EVENT_META.created;
              const Icon = meta.icon;
              const customerName =
                typeof ev.metadata.customer_name === "string"
                  ? ev.metadata.customer_name
                  : "Cliente";
              const newStarts =
                typeof ev.metadata.new_starts_at === "string"
                  ? ev.metadata.new_starts_at
                  : null;
              const prevStarts =
                typeof ev.metadata.previous_starts_at === "string"
                  ? ev.metadata.previous_starts_at
                  : null;

              return (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={meta.badge}>{meta.label}</Badge>
                    <Badge variant="outline">
                      {ev.actor === "owner"
                        ? "Profissional"
                        : ev.actor === "customer"
                        ? "Cliente"
                        : "Sistema"}
                    </Badge>
                    <span className="text-xs text-slate-400">
                      {formatInTimezone(ev.created_at, timezone)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    <strong>{customerName}</strong>
                    {ev.event_type === "rescheduled" && prevStarts && newStarts && (
                      <>
                        {" "}
                        alterou de{" "}
                        <span className="line-through text-slate-400">
                          {formatInTimezone(prevStarts, timezone)}
                        </span>{" "}
                        para{" "}
                        <strong className="text-emerald-700">
                          {formatInTimezone(newStarts, timezone)}
                        </strong>
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
