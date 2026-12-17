"use server";

import { revalidatePath } from "next/cache";
import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  getDemoState,
  popDemoNextWaitlist,
  updateDemoAppointmentStatus,
  updateDemoWaitlistStatus,
} from "@/lib/demo-store";
import { sendWaitlistOpeningEmail } from "@/lib/email";
import { formatInTimezone } from "@/lib/slots";
import {
  getStripeClient,
  refundDeposit,
  type RefundableAppointment,
} from "@/lib/stripe";
import {
  dispatchOrganizationWebhooks,
  generateWebhookSecret,
  testSingleWebhookDelivery,
} from "@/lib/webhooks";
import {
  availabilityOverrideSchema,
  brandingSchema,
  organizationSettingsSchema,
  serviceSchema,
  sidebarConfigSchema,
  staffSchema,
  updateAvailabilitySchema,
  webhookSchema,
  type AvailabilityOverrideInput,
  type BrandingInput,
  type ServiceInput,
  type SidebarConfigInput,
  type StaffInput,
  type WebhookInput,
} from "@/lib/validations";
import { normalizeSidebarConfig } from "@/lib/sidebar";
import type {
  AppointmentStatus,
  AvailabilityRule,
  OrganizationWebhook,
  WaitlistStatus,
} from "@/types/database";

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
      deposit_cents: parsed.data.depositCents,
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
    deposit_cents: parsed.data.depositCents,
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
    breaks: r.breaks ?? [],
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
    reminders_enabled?: boolean;
  }
): Promise<ActionResponse> {
  const parsed = organizationSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  // Persist the reminders toggle only when the caller sent it explicitly,
  // so other saves of the same action never flip the organization's choice.
  const withReminders = typeof rawInput.reminders_enabled === "boolean";

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.organization.name = parsed.data.name;
    state.organization.slug = parsed.data.slug;
    state.organization.description = parsed.data.description || null;
    state.organization.timezone = parsed.data.timezone;
    if (withReminders) {
      state.organization.reminders_enabled = parsed.data.reminders_enabled;
    }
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
      ...(withReminders
        ? { reminders_enabled: parsed.data.reminders_enabled }
        : {}),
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
    const state = getDemoState();
    const target = state.appointments.find((a) => a.id === appointmentId);
    const updated = updateDemoAppointmentStatus(appointmentId, status);
    if (!updated) return { ok: false, error: "Agendamento não encontrado." };

    if (status === "cancelled" && target) {
      const dateStr = formatInTimezone(
        target.starts_at,
        state.organization.timezone,
        "yyyy-MM-dd"
      );
      const popped = popDemoNextWaitlist(dateStr);
      if (popped) {
        await sendWaitlistOpeningEmail({
          to: popped.entry.customer_email,
          customerName: popped.entry.customer_name,
          organizationName: popped.orgName,
          organizationSlug: popped.orgSlug,
          serviceName: popped.entry.service_name ?? "Serviço",
          preferredDate: popped.entry.preferred_date,
        });
      }
    }

    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { data: aptRow } = await supabase
    .from("appointments")
    .select("organization_id, starts_at, organizations(timezone)")
    .eq("id", appointmentId)
    .maybeSingle();

  // T-R01 (RF-02): update CONDICIONAL ao estado prévio 'confirmed', com
  // returning — a transição só é efetivada se a linha estava confirmada.
  // Transições forjadas a partir de 'completed'/'no_show' (ex.: para
  // 'cancelled') casam 0 linhas e não prosseguem para o refund.
  const { data: updatedRows, error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", appointmentId)
    .eq("status", "confirmed")
    .select("id");

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
    return {
      ok: false,
      error: "Agendamento não encontrado ou não está mais confirmado.",
    };
  }

  // T-04 (RF-01): cancelamento pelo DONO de agendamento com sinal pago (ainda
  // não reembolsado) dispara reembolso integral automático. SOMENTE em
  // transição para "cancelled" — qualquer outro status (ex.: completed) nunca
  // reembolsa (RF-02).
  if (status === "cancelled") {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      // RNF-03 (multi-tenancy): resolve a organização do dono autenticado e
      // busca o agendamento FILTRANDO organization_id — o refund só pode
      // atingir agendamentos da própria organização (RLS/admin client não
      // protegem sozinhos neste fluxo).
      const { data: orgRow } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();

      const ownerOrgId = orgRow ? (orgRow as { id: string }).id : null;

      if (ownerOrgId) {
        const { data: paidApt } = await supabase
          .from("appointments")
          .select("id, status, stripe_payment_intent_id, refunded_at")
          .eq("id", appointmentId)
          .eq("organization_id", ownerOrgId)
          .maybeSingle();

        if (
          paidApt &&
          paidApt.stripe_payment_intent_id &&
          !paidApt.refunded_at
        ) {
          try {
            // Reusa refundDeposit (T-03), idempotente e sem throw.
            await refundDeposit(paidApt as RefundableAppointment);
          } catch (refundErr) {
            // Guard defensivo: nenhuma falha de reembolso reverte o cancelamento.
            console.error(
              "[Dashboard] Falha no reembolso do cancelamento:",
              refundErr
            );
          }
        }
      }
    }
  }

  if (status === "cancelled" && aptRow) {
    const typed = aptRow as {
      organization_id: string;
      starts_at: string;
      organizations?: { timezone?: string } | { timezone?: string }[] | null;
    };
    const tz = Array.isArray(typed.organizations)
      ? typed.organizations[0]?.timezone ?? "America/Sao_Paulo"
      : typed.organizations?.timezone ?? "America/Sao_Paulo";
    const dateStr = formatInTimezone(typed.starts_at, tz, "yyyy-MM-dd");
    const { data: popped } = await supabase.rpc("pop_next_waitlist_entry", {
      p_organization_id: typed.organization_id,
      p_preferred_date: dateStr,
    });
    if (popped) {
      const next = popped as {
        customer_name: string;
        customer_email: string;
        preferred_date: string;
        service_name: string;
        organization_name: string;
        organization_slug: string;
      };
      await sendWaitlistOpeningEmail({
        to: next.customer_email,
        customerName: next.customer_name,
        organizationName: next.organization_name,
        organizationSlug: next.organization_slug,
        serviceName: next.service_name,
        preferredDate: next.preferred_date,
      });
    }
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateWaitlistStatusAction(
  entryId: string,
  status: WaitlistStatus
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const ok = updateDemoWaitlistStatus(entryId, status);
    if (!ok) return { ok: false, error: "Registro não encontrado." };
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const payload: Record<string, unknown> = { status };
  if (status === "notified") {
    payload.notified_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("waitlist_entries")
    .update(payload)
    .eq("id", entryId);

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

export async function createWebhookAction(
  organizationId: string,
  rawInput: WebhookInput
): Promise<ActionResponse> {
  const parsed = webhookSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Configuração de webhook inválida.",
    };
  }

  const secret = generateWebhookSecret();

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.webhooks.unshift({
      id: crypto.randomUUID(),
      organization_id: state.organization.id,
      url: parsed.data.url,
      secret,
      events: parsed.data.events,
      active: true,
      created_at: new Date().toISOString(),
    });
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("organization_webhooks").insert({
    organization_id: organizationId,
    url: parsed.data.url,
    secret,
    events: parsed.data.events,
    active: true,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function toggleWebhookAction(
  webhookId: string,
  active: boolean
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const target = state.webhooks.find((w) => w.id === webhookId);
    if (!target) return { ok: false, error: "Webhook não encontrado." };
    target.active = active;
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organization_webhooks")
    .update({ active })
    .eq("id", webhookId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteWebhookAction(
  webhookId: string
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.webhooks = state.webhooks.filter((w) => w.id !== webhookId);
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organization_webhooks")
    .delete()
    .eq("id", webhookId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function testWebhookAction(
  webhookId: string
): Promise<ActionResponse & { status?: number | null }> {
  let webhook: OrganizationWebhook | undefined;

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    webhook = state.webhooks.find((w) => w.id === webhookId);
  } else {
    const supabase = await createClient();
    const { data } = await supabase
      .from("organization_webhooks")
      .select("*")
      .eq("id", webhookId)
      .maybeSingle();
    webhook = (data ?? undefined) as OrganizationWebhook | undefined;
  }

  if (!webhook) {
    return { ok: false, error: "Webhook não encontrado." };
  }

  const result = await testSingleWebhookDelivery(webhook);
  revalidatePath("/dashboard");

  if (!result.success) {
    return {
      ok: false,
      status: result.responseStatus,
      error: `Falha na entrega (${result.responseStatus ?? "erro de rede"}): ${result.responseBody}`,
    };
  }

  return { ok: true, status: result.responseStatus };
}

export async function notifyOrgCancellationWebhook(
  organizationId: string,
  appointmentId: string
): Promise<void> {
  await dispatchOrganizationWebhooks(organizationId, "appointment.cancelled", {
    appointment_id: appointmentId,
    cancelled_at: new Date().toISOString(),
  });
}

export async function createStaffAction(
  organizationId: string,
  rawInput: StaffInput
): Promise<ActionResponse> {
  const parsed = staffSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do profissional inválidos.",
    };
  }

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.staffMembers.push({
      id: crypto.randomUUID(),
      organization_id: state.organization.id,
      name: parsed.data.name,
      role_title: parsed.data.roleTitle || null,
      email: parsed.data.email || null,
      active: true,
      created_at: new Date().toISOString(),
    });
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    role_title: parsed.data.roleTitle || null,
    email: parsed.data.email || null,
    active: true,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function toggleStaffAction(
  staffId: string,
  active: boolean
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const target = state.staffMembers.find((s) => s.id === staffId);
    if (!target) return { ok: false, error: "Profissional não encontrado." };
    target.active = active;
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("staff_members")
    .update({ active })
    .eq("id", staffId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteStaffAction(
  staffId: string
): Promise<ActionResponse> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.staffMembers = state.staffMembers.filter((s) => s.id !== staffId);
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("staff_members")
    .delete()
    .eq("id", staffId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateBrandingAction(
  organizationId: string,
  orgSlug: string,
  rawInput: BrandingInput
): Promise<ActionResponse> {
  const parsed = brandingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Configuração de aparência inválida.",
    };
  }

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.organization.theme_config = parsed.data;
    revalidatePath("/dashboard");
    revalidatePath(`/agendar/${state.organization.slug}`);
    revalidatePath(`/embed/${state.organization.slug}`);
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ theme_config: parsed.data })
    .eq("id", organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/agendar/${orgSlug}`);
  revalidatePath(`/embed/${orgSlug}`);
  return { ok: true };
}

export async function updateSidebarConfigAction(
  organizationId: string,
  rawInput: SidebarConfigInput
): Promise<ActionResponse> {
  const parsed = sidebarConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Configuração do menu lateral inválida.",
    };
  }

  const normalized = normalizeSidebarConfig(parsed.data);

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.organization.sidebar_config = normalized;
    state.organization.updated_at = new Date().toISOString();
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const { error } = await supabase
    .from("organizations")
    .update({ sidebar_config: normalized })
    .eq("id", organizationId)
    .eq("owner_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}
