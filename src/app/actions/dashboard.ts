"use server";

import { revalidatePath } from "next/cache";
import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getDemoState, updateDemoAppointmentStatus } from "@/lib/demo-store";
import { getStripeClient } from "@/lib/stripe";
import {
  availabilityOverrideSchema,
  organizationSettingsSchema,
  serviceSchema,
  updateAvailabilitySchema,
  type AvailabilityOverrideInput,
  type ServiceInput,
} from "@/lib/validations";
import type { AppointmentStatus, AvailabilityRule } from "@/types/database";

export interface ActionResponse {
  ok: boolean;
  error?: string;
  url?: string;
}

export async function createServiceAction(
  organizationId: string,
  rawInput: ServiceInput
): Promise<ActionResponse> {
  const parsed = serviceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.services.push({
      id: crypto.randomUUID(),
      organization_id: state.organization.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      duration_minutes: parsed.data.durationMinutes,
      buffer_minutes: parsed.data.bufferMinutes,
      price_cents: parsed.data.priceCents,
      active: true,
      created_at: new Date().toISOString(),
    });
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("services").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    description: parsed.data.description || null,
    duration_minutes: parsed.data.durationMinutes,
    buffer_minutes: parsed.data.bufferMinutes,
    price_cents: parsed.data.priceCents,
    active: true,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function toggleServiceAction(
  serviceId: string,
  active: boolean
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const target = state.services.find((s) => s.id === serviceId);
    if (!target) return { ok: false, error: "Serviço não encontrado." };
    target.active = active;
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ active })
    .eq("id", serviceId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteServiceAction(
  serviceId: string
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const hasAppointments = state.appointments.some(
      (a) => a.service_id === serviceId
    );
    if (hasAppointments) {
      return {
        ok: false,
        error:
          "Este serviço já possui agendamentos vinculados. Desative-o em vez de excluir.",
      };
    }
    state.services = state.services.filter((s) => s.id !== serviceId);
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("services").delete().eq("id", serviceId);

  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        error:
          "Este serviço já possui agendamentos vinculados. Desative-o em vez de excluir.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateAvailabilityAction(
  organizationId: string,
  rules: AvailabilityRule[]
): Promise<ActionResponse> {
  const parsed = updateAvailabilitySchema.safeParse({ rules });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Horários inválidos.",
    };
  }

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.availabilityRules = parsed.data.rules;
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const rows = parsed.data.rules.map((r) => ({
    organization_id: organizationId,
    day_of_week: r.day_of_week,
    start_time: r.start_time,
    end_time: r.end_time,
    enabled: r.enabled,
  }));

  const { error } = await supabase
    .from("availability_rules")
    .upsert(rows, { onConflict: "organization_id,day_of_week" });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function upsertAvailabilityOverrideAction(
  organizationId: string,
  rawInput: AvailabilityOverrideInput
): Promise<ActionResponse> {
  const parsed = availabilityOverrideSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da exceção inválidos.",
    };
  }

  const { overrideDate, isBlocked, startTime, endTime, reason } = parsed.data;

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const existingIdx = state.availabilityOverrides.findIndex(
      (o) => o.override_date === overrideDate
    );
    const nextItem = {
      id:
        existingIdx >= 0
          ? state.availabilityOverrides[existingIdx].id
          : crypto.randomUUID(),
      organization_id: state.organization.id,
      override_date: overrideDate,
      is_blocked: isBlocked,
      start_time: isBlocked ? null : startTime || null,
      end_time: isBlocked ? null : endTime || null,
      reason: reason || null,
    };

    if (existingIdx >= 0) {
      state.availabilityOverrides[existingIdx] = nextItem;
    } else {
      state.availabilityOverrides.push(nextItem);
    }

    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("availability_overrides").upsert(
    {
      organization_id: organizationId,
      override_date: overrideDate,
      is_blocked: isBlocked,
      start_time: isBlocked ? null : startTime || null,
      end_time: isBlocked ? null : endTime || null,
      reason: reason || null,
    },
    { onConflict: "organization_id,override_date" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteAvailabilityOverrideAction(
  overrideId: string
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.availabilityOverrides = state.availabilityOverrides.filter(
      (o) => o.id !== overrideId
    );
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("availability_overrides")
    .delete()
    .eq("id", overrideId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateOrganizationAction(
  organizationId: string,
  rawInput: {
    name: string;
    slug: string;
    description?: string;
    timezone: string;
  }
): Promise<ActionResponse> {
  const parsed = organizationSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.organization.name = parsed.data.name;
    state.organization.slug = parsed.data.slug;
    state.organization.description = parsed.data.description || null;
    state.organization.timezone = parsed.data.timezone;
    state.organization.updated_at = new Date().toISOString();
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description || null,
      timezone: parsed.data.timezone,
    })
    .eq("id", organizationId);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Este slug já está em uso por outra organização." };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/agendar/${parsed.data.slug}`);
  return { ok: true };
}

export async function updateAppointmentStatusAction(
  appointmentId: string,
  status: AppointmentStatus
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const updated = updateDemoAppointmentStatus(appointmentId, status);
    if (!updated) return { ok: false, error: "Agendamento não encontrado." };
    const state = getDemoState();
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", appointmentId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function createStripeCheckoutAction(
  organizationId: string,
  userEmail: string
): Promise<ActionResponse> {
  const stripe = getStripeClient();
  const priceId = process.env.STRIPE_PRO_PRICE_ID;

  if (!stripe || !priceId) {
    return {
      ok: false,
      error:
        "Stripe não configurado neste ambiente. Defina STRIPE_SECRET_KEY e STRIPE_PRO_PRICE_ID no .env.local.",
    };
  }

  const appUrl = getAppUrl();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: userEmail,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { organization_id: organizationId },
    success_url: `${appUrl}/dashboard?checkout=success`,
    cancel_url: `${appUrl}/dashboard?checkout=cancelled`,
  });

  if (!session.url) {
    return { ok: false, error: "Não foi possível iniciar o checkout do Stripe." };
  }

  return { ok: true, url: session.url };
}
