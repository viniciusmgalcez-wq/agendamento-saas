import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refundsCreateMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());
const isStripeConfiguredMock = vi.hoisted(() => vi.fn(() => true));

// Mock do construtor Stripe: apenas o método usado pelo refundDeposit
// (refunds.create). Nenhuma chamada de rede acontece nos testes.
vi.mock("stripe", () => {
  const StripeMock = class {
    refunds = { create: refundsCreateMock };
  };
  return { default: StripeMock };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: fromMock }),
}));

vi.mock("@/lib/env", () => ({
  isStripeConfigured: isStripeConfiguredMock,
}));

import { refundDeposit } from "@/lib/stripe";
import {
  cancelDemoAppointmentByToken,
  getDemoState,
} from "@/lib/demo-store";

interface CapturedUpdate {
  payload: Record<string, unknown> | null;
  filters: Array<[string, unknown]>;
  rows: Array<Record<string, unknown>> | null;
  error: unknown;
}

/** Chainable Supabase update builder: update(p).eq(c, v).is(c, null).select() */
function makeUpdateBuilder(captured: CapturedUpdate) {
  const builder: Record<string, unknown> = {
    update(payload: Record<string, unknown>) {
      captured.payload = payload;
      return builder;
    },
    eq(column: string, value: unknown) {
      captured.filters.push([column, value]);
      return builder;
    },
    is(column: string, value: unknown) {
      captured.filters.push([column, value]);
      return builder;
    },
    select() {
      return Promise.resolve({ data: captured.rows, error: captured.error });
    },
    then(
      resolve: (v: unknown) => unknown,
      reject: (e: unknown) => unknown
    ) {
      return Promise.resolve({
        data: captured.rows,
        error: captured.error,
      }).then(resolve, reject);
    },
  };
  return builder;
}

function makePaidAppointment(
  overrides: Record<string, unknown> = {}
): {
  id: string;
  status: string;
  stripe_payment_intent_id: string | null;
  refunded_at: string | null;
} {
  return {
    id: "apt-refund-1",
    status: "confirmed",
    stripe_payment_intent_id: "pi_test_refund_1",
    refunded_at: null,
    ...overrides,
  };
}

describe("refundDeposit", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    refundsCreateMock.mockReset();
    fromMock.mockReset();
    isStripeConfiguredMock.mockReturnValue(true);
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("refunds the full deposit once and marks refunded_at (first call)", async () => {
    const appointment = makePaidAppointment();
    const claimUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [{ id: appointment.id }],
      error: null,
    };
    fromMock.mockImplementation(() => makeUpdateBuilder(claimUpdate));
    refundsCreateMock.mockResolvedValue({ id: "re_test_1", status: "succeeded" });

    const result = await refundDeposit(appointment);

    expect(result).toEqual({ ok: true });

    // Trava de idempotência: update condicional com returning
    expect(fromMock).toHaveBeenCalledTimes(1);
    expect(claimUpdate.payload).toHaveProperty("refunded_at");
    expect(typeof claimUpdate.payload!.refunded_at).toBe("string");
    expect(claimUpdate.filters).toEqual([
      ["id", "apt-refund-1"],
      ["refunded_at", null],
    ]);

    // Reembolso INTEGRAL (DT-04): payment_intent + sem amount parcial
    expect(refundsCreateMock).toHaveBeenCalledTimes(1);
    const refundArgs = refundsCreateMock.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(refundArgs).toEqual({ payment_intent: "pi_test_refund_1" });
  });

  it("does NOT refund twice (idempotency: refunded_at already set)", async () => {
    const appointment = makePaidAppointment({
      refunded_at: "2026-12-20T10:00:00.000Z",
    });

    const result = await refundDeposit(appointment);

    expect(refundsCreateMock).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, reason: "already_refunded" });
  });

  it("does NOT refund an appointment without stripe_payment_intent_id", async () => {
    const appointment = makePaidAppointment({
      stripe_payment_intent_id: null,
    });

    const result = await refundDeposit(appointment);

    expect(refundsCreateMock).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, reason: "not_paid" });
  });

  it("does NOT refund a completed appointment (RF-02)", async () => {
    const appointment = makePaidAppointment({ status: "completed" });

    const result = await refundDeposit(appointment);

    expect(refundsCreateMock).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, reason: "completed" });
  });

  it("does NOT refund when another caller won the idempotency claim (0 rows)", async () => {
    const appointment = makePaidAppointment();
    const claimUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [], // update condicional não pegou a transição
      error: null,
    };
    fromMock.mockImplementation(() => makeUpdateBuilder(claimUpdate));

    const result = await refundDeposit(appointment);

    expect(refundsCreateMock).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, reason: "already_refunded" });
  });

  it("does NOT throw when the Stripe API fails (RNF-05) and keeps the row reprocessable", async () => {
    const appointment = makePaidAppointment();
    const claimUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [{ id: appointment.id }],
      error: null,
    };
    const revertUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: null,
      error: null,
    };
    fromMock.mockImplementation(() => {
      const next =
        fromMock.mock.calls.length === 1 ? claimUpdate : revertUpdate;
      return makeUpdateBuilder(next);
    });
    refundsCreateMock.mockRejectedValue(
      new Error("Stripe: charge_already_refunded")
    );

    await expect(refundDeposit(appointment)).resolves.toEqual({
      ok: false,
      reason: "refund_failed",
    });

    // Nenhum throw; falha logada
    expect(consoleErrorSpy).toHaveBeenCalled();

    // Estado para reprocesso manual: refunded_at volta a null (revert
    // condicional na marcação desta execução, sem sobrescrever corrida)
    expect(fromMock).toHaveBeenCalledTimes(2);
    expect(revertUpdate.payload).toEqual({ refunded_at: null });
    expect(revertUpdate.filters).toEqual([
      ["id", "apt-refund-1"],
      ["refunded_at", claimUpdate.payload!.refunded_at],
    ]);
  });
});

describe("cancelDemoAppointmentByToken — paridade Modo Demo (RNF-04)", () => {
  beforeEach(() => {
    refundsCreateMock.mockReset();
  });

  function findDemoAppointment(token: string) {
    const state = getDemoState();
    const apt = state.appointments.find(
      (a) => a.cancellation_token === token
    );
    if (!apt) throw new Error("Demo appointment de teste não encontrado");
    return apt;
  }

  it("marks refunded_at (data simulada) when cancelling a paid demo appointment", () => {
    const state = getDemoState();
    const apt = state.appointments.find(
      (a) => a.status === "confirmed" && a.refunded_at == null
    );
    if (!apt) throw new Error("Nenhum demo appointment confirmado disponível");
    apt.stripe_payment_intent_id = "pi_demo_simulado_1";
    apt.refunded_at = null;

    const ok = cancelDemoAppointmentByToken(apt.cancellation_token);

    expect(ok).toBe(true);
    expect(apt.status).toBe("cancelled");
    expect(typeof apt.refunded_at).toBe("string");
    // Paridade sem chamadas externas
    expect(refundsCreateMock).not.toHaveBeenCalled();
  });

  it("refuses a pending_payment hold (produção só cancela 'confirmed' — migration 12, T-R02)", () => {
    const state = getDemoState();
    const apt = state.appointments.find((a) => a.status === "confirmed");
    if (!apt) throw new Error("Nenhum demo appointment confirmado disponível");
    apt.status = "pending_payment";
    apt.stripe_payment_intent_id = null;
    apt.refunded_at = null;

    const ok = cancelDemoAppointmentByToken(apt.cancellation_token);

    // Paridade com a RPC cancel_appointment_by_token (migration 12): só
    // cancela 'confirmed' — pending_payment NÃO é cancelável por token.
    expect(ok).toBe(false);
    expect(apt.status).toBe("pending_payment");
    expect(apt.refunded_at).toBeNull();
    expect(refundsCreateMock).not.toHaveBeenCalled();
  });

  it("still refuses to cancel completed/cancelled demo appointments", () => {
    const completed = getDemoState().appointments.find(
      (a) => a.status === "completed"
    );
    if (!completed)
      throw new Error("Nenhum demo appointment completed disponível");
    const tokenCompleted = completed.cancellation_token;
    const before = findDemoAppointment(tokenCompleted);

    expect(cancelDemoAppointmentByToken(tokenCompleted)).toBe(false);
    expect(before.status).toBe("completed");
  });
});
