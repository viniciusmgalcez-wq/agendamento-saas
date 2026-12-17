import type { Appointment } from "@/types/database";

export interface PaymentBadge {
  /** Texto leigo exibido ao dono do negócio (RF-07). */
  label: "Sinal pago" | "Sinal devolvido";
  variant: "secondary" | "success";
}

type PaymentBadgeSource = Pick<
  Appointment,
  "status" | "stripe_payment_intent_id" | "refunded_at"
>;

/**
 * Deriva o estado de pagamento de um agendamento para exibição no painel (RF-05, DT-10).
 * Retorna null quando o serviço não envolve sinal — nesse caso nenhum badge é exibido.
 * T-R04: pending_payment também retorna null — o badge de STATUS já exibe
 * "Aguardando sinal" no dashboard; exibir os dois seria duplicação.
 */
export function getPaymentBadge(
  appointment: PaymentBadgeSource
): PaymentBadge | null {
  if (appointment.refunded_at) {
    return { label: "Sinal devolvido", variant: "secondary" };
  }
  if (appointment.stripe_payment_intent_id) {
    return { label: "Sinal pago", variant: "success" };
  }
  return null;
}
