import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.hoisted(() => vi.fn());
const sendReminderMock = vi.hoisted(() => vi.fn());
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: rpcMock }),
}));

vi.mock("@/lib/email", () => ({
  sendBookingReminderEmail: sendReminderMock,
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
}));

import { GET } from "@/app/api/cron/reminders/route";

const CRON_SECRET = "test-cron-secret";

function makeItem(id: string) {
  return {
    id,
    cancellation_token: `cancel-${id}`,
    customer_name: `Cliente ${id}`,
    customer_email: `${id}@example.com`,
    starts_at: "2026-12-22T10:00:00.000Z",
    service_name: "Consulta Inicial",
    organization_name: "Clínica Aurora",
    organization_timezone: "America/Sao_Paulo",
  };
}

function makeRequest(withAuth: boolean) {
  return GET(
    new Request("https://agendaflow.test/api/cron/reminders", {
      headers: withAuth ? { authorization: `Bearer ${CRON_SECRET}` } : {},
    })
  );
}

describe("GET /api/cron/reminders", () => {
  let originalSecret: string | undefined;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = CRON_SECRET;

    rpcMock.mockReset();
    // RPCs de manutenção (release_expired_payment_holds / purge_expired_pii)
    // respondem por padrão; claim_due_reminders é sobrescrito por teste.
    rpcMock.mockImplementation((fn: string) => {
      if (fn === "claim_due_reminders") {
        return Promise.resolve({ data: { h24: [], h2: [] }, error: null });
      }
      return Promise.resolve({ data: 0, error: null });
    });
    sendReminderMock.mockReset();
    isSupabaseConfiguredMock.mockReturnValue(true);
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalSecret;
    }
    consoleErrorSpy.mockRestore();
  });

  it("returns 401 when CRON_SECRET is configured and the request has no Authorization header", async () => {
    const res = await makeRequest(false);

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(sendReminderMock).not.toHaveBeenCalled();
  });

  it("returns 401 when the Authorization header does not match CRON_SECRET", async () => {
    const res = await GET(
      new Request("https://agendaflow.test/api/cron/reminders", {
        headers: { authorization: "Bearer wrong-secret" },
      })
    );

    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("sends the remaining reminders when one email fails (loop is not interrupted)", async () => {
    const item1 = makeItem("item-1");
    const item2 = makeItem("item-2");
    const item3 = makeItem("item-3");

    rpcMock.mockImplementation((fn: string) => {
      if (fn === "claim_due_reminders") {
        return Promise.resolve({
          data: { h24: [item1, item2], h2: [item3] },
          error: null,
        });
      }
      return Promise.resolve({ data: 0, error: null });
    });
    sendReminderMock.mockImplementation((params: { to: string }) => {
      if (params.to === item1.customer_email) {
        return Promise.reject(new Error("Resend indisponível"));
      }
      return Promise.resolve({ sent: true });
    });

    const res = await makeRequest(true);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.claimed).toBe(3);
    // item2 (h24) e item3 (h2) tentaram ser enviados apesar da falha no item1
    expect(sendReminderMock).toHaveBeenCalledTimes(3);
    expect(sendReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: item2.customer_email })
    );
    expect(sendReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: item3.customer_email })
    );
    expect(body.sent).toBe(2);
    expect(body.failed).toBe(1);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it("returns ok:true with sent=0 and failed=0 when both windows come back empty", async () => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === "claim_due_reminders") {
        return Promise.resolve({ data: { h24: [], h2: [] }, error: null });
      }
      return Promise.resolve({ data: 0, error: null });
    });

    const res = await makeRequest(true);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      mode: "supabase",
      claimed: 0,
      sent: 0,
      failed: 0,
    });
    expect(sendReminderMock).not.toHaveBeenCalled();
  });

  it("passes straight through without CRON_SECRET in the environment (current behavior)", async () => {
    delete process.env.CRON_SECRET;

    const res = await makeRequest(false);
    const body = await res.json();

    // Sem segredo configurado o endpoint não exige Authorization e responde ok.
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });
});
