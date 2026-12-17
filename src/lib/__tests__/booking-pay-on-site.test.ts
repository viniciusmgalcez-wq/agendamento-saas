import { beforeEach, describe, expect, it, vi } from "vitest";

// T-05 (RF-04): com sinal configurado e Stripe NÃO configurado (caso atual da
// produção), o agendamento é confirmado imediatamente e o retorno comunica
// "pagar no local" (payOnSite) — nunca fica preso em pending_payment.
const revalidatePathMock = vi.hoisted(() => vi.fn());
const headersMock = vi.hoisted(() => vi.fn(async () => ({ get: () => null })));
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));
const isStripeConfiguredMock = vi.hoisted(() => vi.fn(() => false));
const createClientMock = vi.hoisted(() => vi.fn());
const getStripeClientMock = vi.hoisted(() => vi.fn((): unknown => null));
const checkoutCreateMock = vi.hoisted(() => vi.fn());
const sendConfirmationEmailMock = vi.hoisted(() =>
  vi.fn(async () => undefined)
);
const dispatchWebhooksMock = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

vi.mock("next/headers", () => ({ headers: headersMock }));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
  isStripeConfigured: isStripeConfiguredMock,
  isResendConfigured: vi.fn(() => false),
  getAppUrl: vi.fn(() => "http://localhost:3000"),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => {
    throw new Error("admin client não deve ser usado nos testes da action");
  }),
}));

vi.mock("@/lib/email", () => ({
  sendBookingConfirmationEmail: sendConfirmationEmailMock,
  sendWaitlistOpeningEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/webhooks", () => ({
  dispatchOrganizationWebhooks: dispatchWebhooksMock,
}));

vi.mock("@/lib/queries", () => ({
  getBusySlotsForOrg: vi.fn(async () => []),
}));

vi.mock("@/lib/stripe", () => ({
  getStripeClient: getStripeClientMock,
  refundDeposit: vi.fn(async () => ({ ok: true })),
}));

import { createBookingAction } from "@/app/actions/booking";
import { getDemoState } from "@/lib/demo-store";

const RPC_RETURN = {
  id: "77777777-7777-4777-8777-777777777771",
  cancellation_token: "88888888-8888-4888-8888-888888888881",
  organization_name: "Clínica Aurora",
  organization_slug: "clinica-aurora",
  organization_timezone: "America/Sao_Paulo",
  service_name: "Consulta Inicial",
  deposit_cents: 5000,
  staff_id: null,
  staff_name: null,
  starts_at: "2027-06-15T12:00:00.000Z",
  ends_at: "2027-06-15T13:15:00.000Z",
  status: "confirmed",
  payment_expires_at: null,
};

function makeRpcClient(rpcReturn: Record<string, unknown>) {
  return {
    rpc: vi.fn(async () => ({ data: rpcReturn, error: null })),
  };
}

describe("createBookingAction — fallback sem Stripe (T-05, RF-04)", () => {
  beforeEach(() => {
    revalidatePathMock.mockReset();
    isStripeConfiguredMock.mockReturnValue(false);
    isSupabaseConfiguredMock.mockReturnValue(true);
    getStripeClientMock.mockReturnValue(null);
    checkoutCreateMock.mockReset();
    sendConfirmationEmailMock.mockClear();
    dispatchWebhooksMock.mockClear();
    createClientMock.mockReset();
  });

  it("sem Stripe e serviço com sinal: RPC com p_require_payment=false, sem Checkout, retorno com payOnSite=true", async () => {
    const client = makeRpcClient({ ...RPC_RETURN, status: "confirmed" });
    createClientMock.mockResolvedValue(client);

    const result = await createBookingAction({
      orgSlug: "clinica-aurora",
      serviceId: "33333333-3333-4333-8333-333333333331",
      startsAtUtc: "2027-06-15T12:00:00.000Z",
      customerName: "Maria Oliveira",
      customerEmail: "maria@example.com",
      customerPhone: "",
      notes: "",
    });

    expect(result.ok).toBe(true);
    // RPC criou confirmado (nunca pending_payment sem Stripe)
    expect(client.rpc).toHaveBeenCalledWith(
      "create_public_appointment",
      expect.objectContaining({ p_require_payment: false })
    );
    // NÃO chama Checkout
    expect(getStripeClientMock).not.toHaveBeenCalled();
    expect(checkoutCreateMock).not.toHaveBeenCalled();
    expect(result.checkoutUrl).toBeUndefined();
    // Comunicação: sinal será pago no local (flag nova no contrato)
    expect(result.booking?.payOnSite).toBe(true);
    expect(result.booking?.depositCents).toBe(5000);
    // Continua confirmado com e-mail de confirmação
    expect(sendConfirmationEmailMock).toHaveBeenCalledTimes(1);
  });

  it("com Stripe configurado: comportamento atual mantido (Checkout criado, sem payOnSite)", async () => {
    isStripeConfiguredMock.mockReturnValue(true);
    getStripeClientMock.mockReturnValue({
      checkout: { sessions: { create: checkoutCreateMock } },
    });
    checkoutCreateMock.mockResolvedValue({
      url: "https://checkout.stripe.com/pay/cs_test_1",
    });
    const client = makeRpcClient({
      ...RPC_RETURN,
      status: "pending_payment",
      payment_expires_at: "2027-06-15T12:30:00.000Z",
    });
    createClientMock.mockResolvedValue(client);

    const result = await createBookingAction({
      orgSlug: "clinica-aurora",
      serviceId: "33333333-3333-4333-8333-333333333331",
      startsAtUtc: "2027-06-15T12:00:00.000Z",
      customerName: "Maria Oliveira",
      customerEmail: "maria@example.com",
      customerPhone: "",
      notes: "",
    });

    expect(client.rpc).toHaveBeenCalledWith(
      "create_public_appointment",
      expect.objectContaining({ p_require_payment: true })
    );
    expect(checkoutCreateMock).toHaveBeenCalledTimes(1);
    expect(result.checkoutUrl).toBe("https://checkout.stripe.com/pay/cs_test_1");
    expect(result.booking?.payOnSite).toBeFalsy();
  });

  it("paridade demo: serviço com sinal, sem Supabase/Stripe → confirmado direto com payOnSite=true", async () => {
    isSupabaseConfiguredMock.mockReturnValue(false);

    const result = await createBookingAction({
      orgSlug: getDemoState().organization.slug,
      serviceId: "33333333-3333-4333-8333-333333333331", // Consulta Inicial, sinal 5000
      startsAtUtc: "2027-06-15T12:00:00.000Z",
      customerName: "Maria Oliveira",
      customerEmail: "maria@example.com",
      customerPhone: "",
      notes: "",
    });

    expect(result.ok).toBe(true);
    expect(result.checkoutUrl).toBeUndefined();
    expect(result.booking?.cancellationToken).toBeTruthy();
    expect(result.booking?.payOnSite).toBe(true);
    expect(result.booking?.depositCents).toBe(5000);
  });
});
