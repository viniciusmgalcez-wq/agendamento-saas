import Stripe from "stripe";
import { isStripeConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

let stripeInstance: Stripe | null = null;

export function getStripeClient(): Stripe | null {
  if (!isStripeConfigured()) {
    return null;
  }
  if (!stripeInstance) {
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY!);
  }
  return stripeInstance;
}

export type RefundDepositReason =
  | "not_paid"
  | "already_refunded"
  | "completed"
  | "no_show"
  | "not_configured"
  | "refund_failed";

export interface RefundDepositResult {
  ok: boolean;
  reason?: RefundDepositReason;
}

export type RefundableAppointment = {
  id: string;
  status: string;
  stripe_payment_intent_id?: string | null;
  refunded_at?: string | null;
};

/**
 * Reembolsa INTEGRALMENTE o sinal de um agendamento via Stripe (DT-04:
 * integral sempre, sem prazo mínimo), no máximo 1× por agendamento (RNF-02).
 *
 * Idempotência no servidor (mesmo padrão do webhook, T-02): o refunded_at é
 * reivindicado com um update condicional
 * `.eq("id", id).is("refunded_at", null)` com returning — somente quem
 * executa a transição chama `refunds.create`. Chamadas repetidas ou corridas
 * (duplo cancelamento) não reembolsam de novo.
 *
 * O valor não é passado ao `refunds.create`: sem `amount`, o Stripe reembolsa
 * o valor total restante do PaymentIntent — reembolso integral por semântica
 * da API.
 *
 * RNF-05: qualquer falha é apenas logada — a função nunca lança; em caso de
 * erro do Stripe, refunded_at volta a null (estado para reprocesso manual) e
 * o cancelamento do chamador não é afetado.
 */
export async function refundDeposit(
  appointment: RefundableAppointment
): Promise<RefundDepositResult> {
  const paymentIntentId = appointment.stripe_payment_intent_id;

  // Sem sinal pago: nada a reembolsar, nenhuma escrita no banco.
  if (!paymentIntentId) {
    return { ok: false, reason: "not_paid" };
  }

  // Já reembolsado (chamada repetida): idempotência rápida no nível de leitura.
  if (appointment.refunded_at) {
    return { ok: false, reason: "already_refunded" };
  }

  // RF-02 (T-R01): agendamentos fechados por attendance — 'completed' e
  // 'no_show' — nunca recebem reembolso automático. Quando o status lido pelo
  // caller já é 'cancelled' (pós-transição), o gate REAL é a transição
  // condicional do chamador (update .eq("status", "confirmed") com returning):
  // só chega aqui com 'cancelled' se a transição confirmed→cancelled foi
  // efetivada.
  if (appointment.status === "completed") {
    return { ok: false, reason: "completed" };
  }
  if (appointment.status === "no_show") {
    return { ok: false, reason: "no_show" };
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return { ok: false, reason: "not_configured" };
  }

  const claimedAt = new Date().toISOString();

  // Trava de idempotência: só quem pegar a transição (rows > 0) reembolsa.
  const supabase = createAdminClient();
  const { data: claimedRows, error: claimError } = await supabase
    .from("appointments")
    .update({ refunded_at: claimedAt })
    .eq("id", appointment.id)
    .is("refunded_at", null)
    .select("id");

  if (claimError) {
    console.error("[Stripe refund] Claim update failed:", claimError);
    return { ok: false, reason: "refund_failed" };
  }

  if (!Array.isArray(claimedRows) || claimedRows.length === 0) {
    // Outra execução já reivindicou/executou o reembolso.
    return { ok: false, reason: "already_refunded" };
  }

  try {
    await stripe.refunds.create({ payment_intent: paymentIntentId });
    return { ok: true };
  } catch (refundErr) {
    // RNF-05: log + estado para reprocesso manual (refunded_at volta a null).
    console.error("[Stripe refund] Refund failed:", refundErr);
    try {
      await supabase
        .from("appointments")
        .update({ refunded_at: null })
        .eq("id", appointment.id)
        .eq("refunded_at", claimedAt);
    } catch (revertErr) {
      console.error("[Stripe refund] Revert claim failed:", revertErr);
    }
    return { ok: false, reason: "refund_failed" };
  }
}
