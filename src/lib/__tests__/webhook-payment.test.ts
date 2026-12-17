import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const constructEventMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());
const sendConfirmationMock = vi.hoisted(() => vi.fn());
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));

vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({
    webhooks: { constructEvent: constructEventMock },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: fromMock }),
}));

vi.mock("@/lib/email", () => ({
  sendBookingConfirmationEmail: sendConfirmationMock,
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
}));

import { POST } from "@/app/api/webhooks/stripe/route";

const WEBHOOK_SECRET = "whsec_test_secret";

interface CapturedUpdate {
  payload: Record<string, unknown> | null;
  filters: Array<[string, unknown]>;
  rows: Array<Record<string, unknown>> | null;
  error: unknown;
}

/** Chainable Supabase update builder: update(payload).eq(c, v)...[.select()] */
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

function makeCompletedSession(overrides: Record<string, unknown> = {}) {
  return {
    id: "cs_test_123",
    payment_intent: "pi_test_123",
    customer: "cus_test_1",
    subscription: null,
    metadata: {
      type: "appointment_deposit",
      appointment_id: "apt-1",
      cancellation_token: "tok-1",
    },
    ...overrides,
  };
}

function makeConfirmedAppointmentRow() {
  return {
    id: "apt-1",
    customer_email: "cliente@example.com",
    customer_name: "Cliente Um",
    starts_at: "2026-12-22T10:00:00.000Z",
    cancellation_token: "tok-1",
    service_name: "Consulta Inicial",
    confirmation_email_sent_at: null,
    organizations: { name: "Clínica Aurora", timezone: "America/Sao_Paulo" },
  };
}

function makeRequest() {
  return POST(
    new Request("https://agendaflow.test/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=abc" },
      body: "{}",
    })
  );
}

describe("POST /api/webhooks/stripe — checkout.session.completed (appointment_deposit)", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
    constructEventMock.mockReset();
    fromMock.mockReset();
    sendConfirmationMock.mockReset();
    sendConfirmationMock.mockResolvedValue({ sent: true });
    isSupabaseConfiguredMock.mockReturnValue(true);
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("confirms the appointment, stores the payment intent and sends the confirmation email once (first delivery)", async () => {
    const row = makeConfirmedAppointmentRow();
    const statusUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [row],
      error: null,
    };
    const timestampUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: null,
      error: null,
    };
    fromMock.mockImplementation(() => {
      const next = fromMock.mock.calls.length === 1 ? statusUpdate : timestampUpdate;
      return makeUpdateBuilder(next);
    });
    constructEventMock.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makeCompletedSession() },
    });

    const res = await makeRequest();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ received: true });

    // Update guardado: confirma o agendamento, limpa a expiração e persiste o PI
    expect(statusUpdate.payload).toEqual({
      status: "confirmed",
      payment_expires_at: null,
      stripe_checkout_session_id: "cs_test_123",
      stripe_payment_intent_id: "pi_test_123",
    });
    expect(statusUpdate.filters).toEqual([
      ["id", "apt-1"],
      ["status", "pending_payment"],
    ]);

    // E-mail de confirmação enviado exatamente 1× com os dados do agendamento
    expect(sendConfirmationMock).toHaveBeenCalledTimes(1);
    expect(sendConfirmationMock).toHaveBeenCalledWith({
      to: "cliente@example.com",
      customerName: "Cliente Um",
      organizationName: "Clínica Aurora",
      serviceName: "Consulta Inicial",
      startsAtUtc: "2026-12-22T10:00:00.000Z",
      timezone: "America/Sao_Paulo",
      cancellationToken: "tok-1",
    });

    // Marca confirmation_email_sent_at após o envio
    expect(fromMock).toHaveBeenCalledTimes(2);
    expect(timestampUpdate.payload).toHaveProperty("confirmation_email_sent_at");
    expect(
      typeof timestampUpdate.payload!.confirmation_email_sent_at
    ).toBe("string");
    expect(timestampUpdate.filters).toEqual([["id", "apt-1"]]);
  });

  it("does NOT resend the email on webhook re-delivery (already confirmed: 0 rows updated)", async () => {
    const statusUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [],
      error: null,
    };
    fromMock.mockImplementation(() => makeUpdateBuilder(statusUpdate));
    constructEventMock.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makeCompletedSession() },
    });

    const res = await makeRequest();

    expect(res.status).toBe(200);
    expect(sendConfirmationMock).not.toHaveBeenCalled();
    // Nenhuma segunda query (timestamp) é necessária
    expect(fromMock).toHaveBeenCalledTimes(1);
  });

  it("does NOT resend the email when confirmation_email_sent_at is already set", async () => {
    const row = {
      ...makeConfirmedAppointmentRow(),
      confirmation_email_sent_at: "2026-12-21T09:00:00.000Z",
    };
    const statusUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [row],
      error: null,
    };
    fromMock.mockImplementation(() => makeUpdateBuilder(statusUpdate));
    constructEventMock.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makeCompletedSession() },
    });

    const res = await makeRequest();

    expect(res.status).toBe(200);
    expect(sendConfirmationMock).not.toHaveBeenCalled();
    expect(fromMock).toHaveBeenCalledTimes(1);
  });

  it("normalizes a non-string session.payment_intent to null and still confirms", async () => {
    const row = makeConfirmedAppointmentRow();
    const statusUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [row],
      error: null,
    };
    const timestampUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: null,
      error: null,
    };
    fromMock.mockImplementation(() => {
      const next = fromMock.mock.calls.length === 1 ? statusUpdate : timestampUpdate;
      return makeUpdateBuilder(next);
    });
    constructEventMock.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: makeCompletedSession({
          payment_intent: { id: "pi_expanded" } as unknown as string,
        }),
      },
    });

    const res = await makeRequest();

    expect(res.status).toBe(200);
    expect(statusUpdate.payload).toMatchObject({
      status: "confirmed",
      stripe_payment_intent_id: null,
    });
    expect(sendConfirmationMock).toHaveBeenCalledTimes(1);
  });

  it("does not break the webhook when the email send fails (RNF-05)", async () => {
    const row = makeConfirmedAppointmentRow();
    const statusUpdate: CapturedUpdate = {
      payload: null,
      filters: [],
      rows: [row],
      error: null,
    };
    fromMock.mockImplementation(() => makeUpdateBuilder(statusUpdate));
    constructEventMock.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makeCompletedSession() },
    });
    sendConfirmationMock.mockRejectedValue(new Error("Resend indisponível"));

    const res = await makeRequest();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ received: true });
    expect(consoleErrorSpy).toHaveBeenCalled();
  });
});
