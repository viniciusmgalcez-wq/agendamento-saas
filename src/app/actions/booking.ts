"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAppUrl, isStripeConfigured, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getStripeClient, refundDeposit } from "@/lib/stripe";
import {
  anonymizeDemoAppointmentByToken,
  cancelDemoAppointmentByToken,
  createDemoAppointment,
  getDemoAppointmentByToken,
  getDemoState,
  joinDemoWaitlist,
  popDemoNextWaitlist,
  rescheduleDemoAppointmentByToken,
} from "@/lib/demo-store";
import { getBusySlotsForOrg } from "@/lib/queries";
import { formatInTimezone, getDayUtcRange } from "@/lib/slots";
import {
  sendBookingConfirmationEmail,
  sendWaitlistOpeningEmail,
} from "@/lib/email";
import { dispatchOrganizationWebhooks } from "@/lib/webhooks";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createBookingSchema,
  waitlistSchema,
  type CreateBookingInput,
  type WaitlistInput,
} from "@/lib/validations";
import type { BusySlot } from "@/types/database";

export async function getBusySlotsForDateAction(
  orgSlug: string,
  dateStr: string,
  timezone: string,
  staffId?: string | null
): Promise<BusySlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return [];
  }
  const { from, to } = getDayUtcRange(dateStr, timezone);
  return getBusySlotsForOrg(orgSlug, from, to, staffId);
}

export interface CreateBookingResult {
  ok: boolean;
  error?: string;
  conflict?: boolean;
  rateLimited?: boolean;
  checkoutUrl?: string;
  booking?: {
    id: string;
    cancellationToken: string;
    organizationName: string;
    organizationTimezone: string;
    serviceName: string;
    staffName?: string | null;
    startsAtUtc: string;
    endsAtUtc: string;
    /** T-05 (RF-04): serviço tem sinal e Stripe não está configurado — sinal será pago no local. */
    payOnSite?: boolean;
    /** T-05: valor do sinal em centavos, para exibição leiga do aviso. */
    depositCents?: number;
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

    await dispatchOrganizationWebhooks(
      result.appointment.organization_id,
      "appointment.created",
      {
        appointment_id: result.appointment.id,
        service_name: result.appointment.service_name,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        starts_at: result.appointment.starts_at,
        ends_at: result.appointment.ends_at,
      }
    );

    revalidatePath(`/agendar/${input.orgSlug}`);
    revalidatePath("/dashboard");

    // T-05 (RF-04): paridade demo — sinal configurado sem pagamento online
    // significa sinal pago no local, comunicado no retorno.
    const demoDepositCents =
      getDemoState().services.find((s) => s.id === input.serviceId)
        ?.deposit_cents ?? 0;

    return {
      ok: true,
      booking: {
        id: result.appointment.id,
        cancellationToken: result.appointment.cancellation_token,
        organizationName: result.orgName,
        organizationTimezone: result.orgTimezone,
        serviceName: result.appointment.service_name ?? "Serviço",
        staffName: result.appointment.staff_name ?? null,
        startsAtUtc: result.appointment.starts_at,
        endsAtUtc: result.appointment.ends_at,
        payOnSite: demoDepositCents > 0,
        depositCents: demoDepositCents,
      },
    };
  }

  const supabase = await createClient();
  const requirePayment = isStripeConfigured();
  const { data, error } = await supabase.rpc("create_public_appointment", {
    p_org_slug: input.orgSlug,
    p_service_id: input.serviceId,
    p_starts_at: input.startsAtUtc,
    p_customer_name: input.customerName,
    p_customer_email: input.customerEmail,
    p_customer_phone: input.customerPhone || null,
    p_notes: input.notes || null,
    p_staff_id: input.staffId || null,
    p_require_payment: requirePayment,
  });

  if (error) {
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
    deposit_cents: number;
    staff_name?: string | null;
    starts_at: string;
    ends_at: string;
    status: string;
  };

  // If service requires upfront deposit and Stripe is active, create a 15-min Checkout hold
  if (created.status === "pending_payment" && created.deposit_cents > 0) {
    const stripe = getStripeClient();
    if (stripe) {
      const appUrl = getAppUrl();
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: input.customerEmail,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
        line_items: [
          {
            price_data: {
              currency: "brl",
              unit_amount: created.deposit_cents,
              product_data: {
                name: `Sinal: ${created.service_name} — ${created.organization_name}`,
              },
            },
            quantity: 1,
          },
        ],
        metadata: {
          type: "appointment_deposit",
          appointment_id: created.id,
          cancellation_token: created.cancellation_token,
        },
        success_url: `${appUrl}/agendamento/${created.cancellation_token}?payment=success`,
        cancel_url: `${appUrl}/agendar/${input.orgSlug}?payment=cancelled`,
      });

      if (session.url) {
        return {
          ok: true,
          checkoutUrl: session.url,
          booking: {
            id: created.id,
            cancellationToken: created.cancellation_token,
            organizationName: created.organization_name,
            organizationTimezone: created.organization_timezone,
            serviceName: created.service_name,
            staffName: created.staff_name ?? null,
            startsAtUtc: created.starts_at,
            endsAtUtc: created.ends_at,
          },
        };
      }
    }
  }

  await sendBookingConfirmationEmail({
    to: input.customerEmail,
    customerName: input.customerName,
    organizationName: created.organization_name,
    serviceName: created.service_name,
    startsAtUtc: created.starts_at,
    timezone: created.organization_timezone,
    cancellationToken: created.cancellation_token,
  });

  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();
    const { data: orgRow } = await admin
      .from("organizations")
      .select("id")
      .eq("slug", input.orgSlug)
      .maybeSingle();
    if (orgRow?.id) {
      await dispatchOrganizationWebhooks(orgRow.id, "appointment.created", {
        appointment_id: created.id,
        service_name: created.service_name,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        starts_at: created.starts_at,
        ends_at: created.ends_at,
      });
    }
  } catch (whErr) {
    console.error("[Webhook create dispatch]", whErr);
  }

  revalidatePath(`/agendar/${input.orgSlug}`);
  revalidatePath("/dashboard");

  // T-05 (RF-04): sinal configurado e Stripe NÃO configurado (produção atual) —
  // o RPC já confirmou direto (p_require_payment=false); o retorno comunica
  // que o sinal será pago no local. Nunca fica preso em pending_payment.
  const payOnSite = !requirePayment && created.deposit_cents > 0;

  return {
    ok: true,
    booking: {
      id: created.id,
      cancellationToken: created.cancellation_token,
      organizationName: created.organization_name,
      organizationTimezone: created.organization_timezone,
      serviceName: created.service_name,
      staffName: created.staff_name ?? null,
      startsAtUtc: created.starts_at,
      endsAtUtc: created.ends_at,
      payOnSite,
      depositCents: created.deposit_cents,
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
    const existing = getDemoAppointmentByToken(token);
    const ok = cancelDemoAppointmentByToken(token);
    if (!ok) {
      // T-R02 (paridade migration 12): a RPC de produção só cancela
      // 'confirmed' e retorna NULL nos demais casos (pending_payment,
      // completed, cancelled) — a action de produção responde exatamente
      // esta mensagem. O demo emite a mesma mensagem para o mesmo cenário.
      return {
        ok: false,
        error: "Não foi possível cancelar este agendamento.",
      };
    }

    if (existing) {
      const dateStr = formatInTimezone(
        existing.starts_at,
        existing.organization_timezone,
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

    revalidatePath(`/agendamento/${token}`);
    if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { data: beforeCancel } = await supabase.rpc("get_appointment_by_token", {
    p_token: token,
  });

  const { data, error } = await supabase.rpc("cancel_appointment_by_token", {
    p_token: token,
  });

  if (error || !data) {
    return {
      ok: false,
      error: "Não foi possível cancelar este agendamento.",
    };
  }

  // RF-01/DT-04: cancelamento confirmado com sinal pago dispara o reembolso
  // INTEGRAL automático (uma única vez — RNF-02). A RPC só cancela
  // status='confirmed', então agendamentos 'completed' nunca chegam aqui
  // (RF-02). RNF-05: falha do refund NÃO quebra nem reverte o cancelamento —
  // apenas log; refundDeposit mantém estado para reprocesso manual.
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();

    // T-R03 (RNF-03): resolve a organização a partir do slug retornado pela
    // RPC get_appointment_by_token e FILTRA a busca do payment row por
    // organization_id — o refund por token só pode atingir a própria org.
    let orgId: string | null = null;
    if (beforeCancel) {
      const slugInfo = beforeCancel as { organization_slug?: string };
      if (slugInfo.organization_slug) {
        const { data: orgRow } = await admin
          .from("organizations")
          .select("id")
          .eq("slug", slugInfo.organization_slug)
          .maybeSingle();
        orgId = (orgRow as { id?: string } | null)?.id ?? null;
      }
      // Fail-closed (review rodada 2): sem organization_id resolvido, a busca
      // NÃO cai para cancellation_token apenas — o refund é pulado com log.
      if (!orgId) {
        console.error(
          "[Refund deposit] skipped: organização não resolvida a partir do slug (guard multi-tenant)"
        );
      }
    }

    type PaymentRow = {
      id: string;
      status: string;
      stripe_payment_intent_id: string | null;
      refunded_at: string | null;
    };
    let payRow: PaymentRow | null = null;
    if (!(beforeCancel && !orgId)) {
      let payQuery = admin
        .from("appointments")
        .select("id, status, stripe_payment_intent_id, refunded_at")
        .eq("cancellation_token", token);
      if (orgId) {
        payQuery = payQuery.eq("organization_id", orgId);
      }
      const result = await payQuery.maybeSingle();
      payRow = (result.data as PaymentRow | null) ?? null;
    }

    if (payRow?.stripe_payment_intent_id && !payRow.refunded_at) {
      const refund = await refundDeposit(payRow);
      if (!refund.ok && refund.reason !== "already_refunded") {
        console.error(
          "[Refund deposit] reembolso pendente de reprocesso manual:",
          refund.reason
        );
      }
    }
  } catch (refundErr) {
    console.error("[Refund deposit] skipped:", refundErr);
  }
  // Trigger FIFO waitlist notification if an opening was created
  if (beforeCancel) {
    const info = beforeCancel as {
      starts_at: string;
      organization_slug: string;
      organization_timezone: string;
    };
    try {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const admin = createAdminClient();
      const { data: orgRow } = await admin
        .from("organizations")
        .select("id")
        .eq("slug", info.organization_slug)
        .maybeSingle();

      if (orgRow?.id) {
        const dateStr = formatInTimezone(
          info.starts_at,
          info.organization_timezone,
          "yyyy-MM-dd"
        );
        const { data: popped } = await admin.rpc("pop_next_waitlist_entry", {
          p_organization_id: orgRow.id,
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
    } catch (waitlistErr) {
      console.error("[Waitlist notify] skipped:", waitlistErr);
    }
  }

  revalidatePath(`/agendamento/${token}`);
  if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function anonymizeBookingByTokenAction(
  token: string,
  orgSlug?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return { ok: false, error: "Token inválido." };
  }

  if (!isSupabaseConfigured()) {
    const ok = anonymizeDemoAppointmentByToken(token);
    if (!ok) return { ok: false, error: "Agendamento não encontrado." };
    revalidatePath(`/agendamento/${token}`);
    if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("anonymize_appointment_by_token", {
    p_token: token,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message || "Não foi possível anonimizar os dados.",
    };
  }

  revalidatePath(`/agendamento/${token}`);
  if (orgSlug) revalidatePath(`/agendar/${orgSlug}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function joinWaitlistAction(
  rawInput: WaitlistInput
): Promise<{ ok: boolean; error?: string }> {
  const parsed = waitlistSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos para lista de espera.",
    };
  }

  const input = parsed.data;
  const headerStore = await headers();
  const clientIp =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`waitlist:${clientIp}:${input.orgSlug}`, {
    maxRequests: 8,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return {
      ok: false,
      error: `Muitas tentativas. Aguarde ${rl.retryAfterSeconds}s e tente novamente.`,
    };
  }

  if (!isSupabaseConfigured()) {
    const res = joinDemoWaitlist(input);
    if (!res.ok) return { ok: false, error: res.error };
    revalidatePath("/dashboard");
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("join_public_waitlist", {
    p_org_slug: input.orgSlug,
    p_service_id: input.serviceId,
    p_preferred_date: input.preferredDate,
    p_customer_name: input.customerName,
    p_customer_email: input.customerEmail,
    p_customer_phone: input.customerPhone || null,
  });

  if (error) {
    return { ok: false, error: error.message || "Erro ao entrar na lista de espera." };
  }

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
