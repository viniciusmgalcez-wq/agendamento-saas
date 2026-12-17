import { describe, expect, it } from "vitest";
import { getPaymentBadge } from "@/lib/payment-badge";

const baseAppointment = {
  id: "apt-1",
  status: "confirmed" as const,
  stripe_payment_intent_id: null as string | null,
  refunded_at: null as string | null,
};

describe("getPaymentBadge (RF-05, texto leigo RF-07)", () => {
  it('pending_payment → "Aguardando sinal"', () => {
    const badge = getPaymentBadge({
      ...baseAppointment,
      status: "pending_payment",
    });
    expect(badge).toEqual({ label: "Aguardando sinal", variant: "secondary" });
  });

  it('payment_intent sem reembolso → "Sinal pago"', () => {
    const badge = getPaymentBadge({
      ...baseAppointment,
      status: "confirmed",
      stripe_payment_intent_id: "pi_123",
    });
    expect(badge).toEqual({ label: "Sinal pago", variant: "success" });
  });

  it('refunded_at → "Sinal devolvido" (mesmo com payment_intent)', () => {
    const badge = getPaymentBadge({
      ...baseAppointment,
      status: "cancelled",
      stripe_payment_intent_id: "pi_123",
      refunded_at: "2026-01-01T10:00:00Z",
    });
    expect(badge).toEqual({ label: "Sinal devolvido", variant: "secondary" });
  });

  it("retorna null quando não há sinal envolvido (status confirmed sem payment_intent)", () => {
    expect(getPaymentBadge(baseAppointment)).toBeNull();
  });

  it("retorna null quando não há sinal envolvido (completed/cancelled sem payment_intent)", () => {
    expect(getPaymentBadge({ ...baseAppointment, status: "completed" })).toBeNull();
    expect(getPaymentBadge({ ...baseAppointment, status: "cancelled" })).toBeNull();
  });

  it('reembolso sem payment_intent ainda mostra "Sinal devolvido"', () => {
    const badge = getPaymentBadge({
      ...baseAppointment,
      status: "cancelled",
      refunded_at: "2026-01-01T10:00:00Z",
    });
    expect(badge).toEqual({ label: "Sinal devolvido", variant: "secondary" });
  });
});
