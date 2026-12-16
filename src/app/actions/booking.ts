"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  cancelDemoAppointmentByToken,
  createDemoAppointment,
  rescheduleDemoAppointmentByToken,
} from "@/lib/demo-store";
import { getBusySlotsForOrg } from "@/lib/queries";
import { getDayUtcRange } from "@/lib/slots";
import { sendBookingConfirmationEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";
import { createBookingSchema, type CreateBookingInput } from "@/lib/validations";
import type { BusySlot } from "@/types/database";

export async function getBusySlotsForDateAction(
  orgSlug: string,
  dateStr: string,
  timezone: string
): Promise<BusySlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return [];
  }
  const { from, to } = getDayUtcRange(dateStr, timezone);
  return getBusySlotsForOrg(orgSlug, from, to);
}

export interface CreateBookingResult {
  ok: boolean;
  error?: string;
  conflict?: boolean;
  rateLimited?: boolean;
  booking?: {
    id: string;
    cancellationToken: string;
    organizationName: string;
    organizationTimezone: string;
    serviceName: string;
    startsAtUtc: string;
    endsAtUtc: string;
  };
}

export async function createBookingAction(
  rawInput: CreateBookingInput
): Promise<CreateBookingResult> {
  const parsed = createBookingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do agendamento inválidos.",
    };
  }

  const input = parsed.data;

  // Rate limit by client IP + orgSlug (10 booking attempts per minute)
  const headerStore = await headers();
  const forwardedFor = headerStore.get("x-forwarded-for");
  const clientIp = forwardedFor?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`booking:${clientIp}:${input.orgSlug}`, {
    maxRequests: 10,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return {
      ok: false,
      rateLimited: true,
      error: `Muitas tentativas de agendamento. Aguarde ${rl.retryAfterSeconds}s e tente novamente.`,
    };
  }

  if (!isSupabaseConfigured()) {
    const result = createDemoAppointment(input);
    if (!result.ok) {
      return {
        ok: false,
        conflict: result.code === "CONFLICT",
        error: result.message,
      };
    }

    await sendBookingConfirmationEmail({
      to: input.customerEmail,
      customerName: input.customerName,
      organizationName: result.orgName,
      serviceName: result.appointment.service_name ?? "Serviço",
      startsAtUtc: result.appointment.starts_at,
      timezone: result.orgTimezone,
      cancellationToken: result.appointment.cancellation_token,
    });

    revalidatePath(`/agendar/${input.orgSlug}`);
    revalidatePath("/dashboard");

    return {
      ok: true,
      booking: {
        id: result.appointment.id,
        cancellationToken: result.appointment.cancellation_token,
        organizationName: result.orgName,
        organizationTimezone: result.orgTimezone,
        serviceName: result.appointment.service_name ?? "Serviço",
        startsAtUtc: result.appointment.starts_at,
        endsAtUtc: result.appointment.ends_at,
      },
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_public_appointment", {
    p_org_slug: input.orgSlug,
    p_service_id: input.serviceId,
    p_starts_at: input.startsAtUtc,
    p_customer_name: input.customerName,
    p_customer_email: input.customerEmail,
    p_customer_phone: input.customerPhone || null,
    p_notes: input.notes || null,
  });

  if (error) {
    // 23P01 = exclusion_violation from EXCLUDE USING gist (no_overlapping_appointments)
    if (error.code === "23P01") {
      return {
        ok: false,
        conflict: true,
        error:
          "Este horário acabou de ser reservado por outro cliente. Escolha outro horário disponível.",
      };
    }
    return {
      ok: false,
      error: error.message || "Não foi possível concluir o agendamento.",
    };
  }

  const created = data as {
    id: string;
    cancellation_token: string;
    organization_name: string;
    organization_timezone: string;
    service_name: string;
    starts_at: string;
    ends_at: string;
  };

  await sendBookingConfirmationEmail({
    to: input.customerEmail,
    customerName: input.customerName,
    organizationName: created.organization_name,
    serviceName: created.service_name,
    startsAtUtc: created.starts_at,
    timezone: created.organization_timezone,
    cancellationToken: created.cancellation_token,
  });

  revalidatePath(`/agendar/${input.orgSlug}`);
  revalidatePath("/dashboard");

  return {
    ok: true,
    booking: {
      id: created.id,
      cancellationToken: created.cancellation_token,
      organizationName: created.organization_name,
      organizationTimezone: created.organization_timezone,
      serviceName: created.service_name,
      startsAtUtc: created.starts_at,
      endsAtUtc: created.ends_at,
    },
  };
}

export async function cancelBookingByTokenAction(
  token: string,
  orgSlug?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return { ok: false, error: "Token de agendamento inválido." };
  }

  if (!isSupabaseConfigured()) {
    const ok = cancelDemoAppointmentByToken(token);
    if (!ok) {
      return {
        ok: false,
        error: "Agendamento não encontrado ou já cancelado/concluído.",
      };
    }
    revalidatePath(`/agendamento/${token}`);
    if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_appointment_by_token", {
    p_token: token,
  });

  if (error || !data) {
    return {
      ok: false,
      error: "Não foi possível cancelar este agendamento.",
    };
  }

  revalidatePath(`/agendamento/${token}`);
  if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function rescheduleBookingByTokenAction(
  token: string,
  newStartsAtUtc: string,
  orgSlug?: string
): Promise<{
  ok: boolean;
  conflict?: boolean;
  error?: string;
  startsAtUtc?: string;
  endsAtUtc?: string;
}> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return { ok: false, error: "Token de agendamento inválido." };
  }

  if (Number.isNaN(Date.parse(newStartsAtUtc))) {
    return { ok: false, error: "Horário selecionado é inválido." };
  }

  if (!isSupabaseConfigured()) {
    const res = rescheduleDemoAppointmentByToken(token, newStartsAtUtc);
    if (!res.ok) {
      return {
        ok: false,
        conflict: res.code === "CONFLICT",
        error: res.message,
      };
    }
    revalidatePath(`/agendamento/${token}`);
    if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
    revalidatePath("/dashboard");
    return { ok: true, startsAtUtc: res.starts_at, endsAtUtc: res.ends_at };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reschedule_appointment_by_token", {
    p_token: token,
    p_new_starts_at: newStartsAtUtc,
  });

  if (error) {
    if (error.code === "23P01") {
      return {
        ok: false,
        conflict: true,
        error:
          "Este horário acabou de ser ocupado. Seu horário anterior foi preservado — escolha outro.",
      };
    }
    return {
      ok: false,
      error: error.message || "Não foi possível reagendar.",
    };
  }

  const updated = data as { starts_at: string; ends_at: string };
  revalidatePath(`/agendamento/${token}`);
  if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
  revalidatePath("/dashboard");

  return {
    ok: true,
    startsAtUtc: updated.starts_at,
    endsAtUtc: updated.ends_at,
  };
}
