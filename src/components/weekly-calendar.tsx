"use client";

import { useMemo, useState } from "react";
import { addDays, format, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { TZDate } from "@date-fns/tz";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import type { Appointment, AppointmentStatus } from "@/types/database";
import { formatInTimezone } from "@/lib/slots";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface WeeklyCalendarProps {
  appointments: Appointment[];
  timezone: string;
  onStatusChange: (id: string, status: AppointmentStatus) => void;
  isPending: boolean;
}

export function WeeklyCalendar({
  appointments,
  timezone,
  onStatusChange,
  isPending,
}: WeeklyCalendarProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedApt, setSelectedApt] = useState<Appointment | null>(null);
  const [nowMs] = useState(() => Date.now());

  const todayStr = useMemo(() => {
    const nowInTz = new TZDate(nowMs, timezone);
    return format(nowInTz, "yyyy-MM-dd");
  }, [nowMs, timezone]);

  const weekDays = useMemo(() => {
    const base = new TZDate(nowMs, timezone);
    const monday = startOfWeek(addDays(base, weekOffset * 7), {
      weekStartsOn: 1,
    });
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(monday, i);
      const dateStr = format(d, "yyyy-MM-dd");
      return {
        dateStr,
        weekday: format(d, "EEE", { locale: ptBR }),
        dayNum: format(d, "dd"),
        monthShort: format(d, "MMM", { locale: ptBR }),
        isToday: dateStr === todayStr,
      };
    });
  }, [nowMs, timezone, weekOffset, todayStr]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const apt of appointments) {
      const dateKey = formatInTimezone(apt.starts_at, timezone, "yyyy-MM-dd");
      const list = map.get(dateKey) ?? [];
      list.push(apt);
      map.set(dateKey, list);
    }
    return map;
  }, [appointments, timezone]);

  const weekRangeLabel = `${weekDays[0].dayNum} ${weekDays[0].monthShort} – ${weekDays[6].dayNum} ${weekDays[6].monthShort}`;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setWeekOffset((w) => w - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setWeekOffset(0)}
          >
            Hoje
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setWeekOffset((w) => w + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="ml-2 text-sm font-semibold capitalize text-slate-800 dark:text-slate-100">
            {weekRangeLabel}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Confirmado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            Concluído
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            Cancelado
          </span>
        </div>
      </div>

      {/* 7-day Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
        {weekDays.map((day) => {
          const dayApts = appointmentsByDate.get(day.dateStr) ?? [];
          return (
          <div
            key={day.dateStr}
            className={cn(
              "flex min-h-[200px] flex-col rounded-xl border p-2.5",
              day.isToday
                ? "border-emerald-400 bg-emerald-50/30 dark:border-emerald-700 dark:bg-emerald-950/30"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/50"
            )}
          >
            <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
                {day.weekday}
              </span>
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold",
                  day.isToday
                    ? "bg-emerald-600 text-white"
                    : "text-slate-800 dark:text-slate-200"
                )}
              >
                {day.dayNum}
              </span>
            </div>

              <div className="flex-1 space-y-2">
                {dayApts.length === 0 ? (
                  <p className="pt-4 text-center text-[11px] text-slate-400 dark:text-slate-600">
                    Livre
                  </p>
                ) : (
                  dayApts.map((apt) => (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => setSelectedApt(apt)}
                      className={cn(
                        "w-full rounded-lg border p-2 text-left text-xs transition-all cursor-pointer",
                        apt.status === "confirmed" &&
                          "border-emerald-200 bg-emerald-50 text-emerald-950 hover:border-emerald-400 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:border-emerald-600",
                        apt.status === "completed" &&
                          "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700",
                        apt.status === "cancelled" &&
                          "border-red-100 bg-red-50/60 text-red-700 line-through opacity-75 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                      )}
                    >
                      <div className="flex items-center gap-1 font-semibold">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>
                          {formatInTimezone(apt.starts_at, timezone, "HH:mm")}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-medium">
                        {apt.customer_name}
                      </p>
                      <p className="truncate text-[10px] opacity-75">
                        {apt.service_name}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Appointment Detail Drawer */}
      {selectedApt && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedApt.customer_name}
                </span>
                <Badge
                  variant={
                    selectedApt.status === "confirmed"
                      ? "success"
                      : selectedApt.status === "completed"
                      ? "secondary"
                      : "destructive"
                  }
                >
                  {selectedApt.status === "confirmed"
                    ? "Confirmado"
                    : selectedApt.status === "completed"
                    ? "Concluído"
                    : "Cancelado"}
                </Badge>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {selectedApt.service_name} ·{" "}
                <strong>
                  {formatInTimezone(selectedApt.starts_at, timezone)}
                </strong>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedApt.customer_email}
                {selectedApt.customer_phone ? ` · ${selectedApt.customer_phone}` : ""}
                {selectedApt.notes ? ` · "${selectedApt.notes}"` : ""}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {selectedApt.status === "confirmed" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => {
                      onStatusChange(selectedApt.id, "completed");
                      setSelectedApt(null);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Concluir
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => {
                      onStatusChange(selectedApt.id, "cancelled");
                      setSelectedApt(null);
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                    Cancelar
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedApt(null)}
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
