import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDueReminders } from "@/lib/reminders";
import { resetRateLimitStore } from "@/lib/rate-limit";

const rpcMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());
const dispatchMock = vi.hoisted(() => vi.fn());
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: rpcMock, from: fromMock }),
}));

vi.mock("@/lib/webhooks", () => ({
  dispatchOrganizationWebhooks: dispatchMock,
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
}));

import { GET as confirmGET } from "@/app/api/appointments/[token]/confirmar/route";

const NOW = new Date("2026-12-21T12:00:00.000Z");

function makeInput(overrides: Partial<Parameters<typeof getDueReminders>[0]> = {}) {
  return {
    startsAt: "2026-12-21T22:00:00.000Z", // 10h from NOW (inside 24h window)
    now: NOW,
    reminder24hSentAt: null,
    reminder2hSentAt: null,
    status: "confirmed",
    remindersEnabled: true,
    ...overrides,
  };
}

describe("getDueReminders", () => {
  it("returns h24 when the appointment is inside the 24h window and nothing was sent yet", () => {
    // starts_at = now + 10h -> 0 < diff <= 24h
    const due = getDueReminders(makeInput());

    expect(due).toEqual(["h24"]);
  });

  it("returns h2 when the appointment is inside the 2h window and the 24h reminder was already sent", () => {
    // starts_at = now + 90min -> 0 < diff <= 2h
    const due = getDueReminders(
      makeInput({
        startsAt: "2026-12-21T13:30:00.000Z",
        reminder24hSentAt: "2026-12-21T06:00:00.000Z",
      })
    );

    expect(due).toEqual(["h2"]);
  });

  it("returns both h24 and h2 (in order) when both windows are due and neither was sent", () => {
    const due = getDueReminders(
      makeInput({ startsAt: "2026-12-21T13:30:00.000Z" })
    );

    expect(due).toEqual(["h24", "h2"]);
  });

  it("returns [] when the appointment is outside both windows", () => {
    // More than 24h away
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-22T12:00:01.000Z" }))
    ).toEqual([]);

    // Starts in the past or exactly now (RPC requires starts_at > now())
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-21T11:59:59.000Z" }))
    ).toEqual([]);
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-21T12:00:00.000Z" }))
    ).toEqual([]);
  });

  it("respects window boundaries: exactly at the window edge is due, one millisecond past is not", () => {
    // Exactly now + 24h -> starts_at <= now + 24h -> due
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-22T12:00:00.000Z" }))
    ).toEqual(["h24"]);

    // Exactly now + 2h with 24h already sent -> due for h2
    expect(
      getDueReminders(
        makeInput({
          startsAt: "2026-12-21T14:00:00.000Z",
          reminder24hSentAt: "2026-12-21T06:00:00.000Z",
        })
      )
    ).toEqual(["h2"]);
  });

  it("returns [] for a cancelled appointment even inside the window", () => {
    const due = getDueReminders(makeInput({ status: "cancelled" }));

    expect(due).toEqual([]);
  });

  it("returns [] for a completed appointment", () => {
    const due = getDueReminders(makeInput({ status: "completed" }));

    expect(due).toEqual([]);
  });

  it("returns [] when the organization has reminders_enabled = false", () => {
    const due = getDueReminders(makeInput({ remindersEnabled: false }));

    expect(due).toEqual([]);
  });

  it("does not resend a reminder that was already sent", () => {
    expect(
      getDueReminders(
        makeInput({ reminder24hSentAt: "2026-12-21T06:00:00.000Z" })
      )
    ).toEqual([]);

    expect(
      getDueReminders(
        makeInput({
          startsAt: "2026-12-21T13:30:00.000Z",
          reminder24hSentAt: "2026-12-21T06:00:00.000Z",
          reminder2hSentAt: "2026-12-21T11:00:00.000Z",
        })
      )
    ).toEqual([]);
  });

  it("restarts the reminder cycle after a reschedule (sent columns nulled)", () => {
    // Before reschedule: reminders already sent -> nothing due
    const before = getDueReminders(
      makeInput({
        reminder24hSentAt: "2026-12-20T12:00:00.000Z",
        reminder2hSentAt: "2026-12-21T11:00:00.000Z",
      })
    );
    expect(before).toEqual([]);

    // After reschedule: columns reset to NULL with a new starts_at -> due again
    const after = getDueReminders(
      makeInput({
        startsAt: "2026-12-22T10:00:00.000Z",
        reminder24hSentAt: null,
        reminder2hSentAt: null,
      })
    );
    expect(after).toEqual(["h24"]);
  });
});

describe("GET /api/appointments/[token]/confirmar", () => {
  const VALID_TOKEN = "123e4567-e89b-12d3-a456-426614174000";

  function makeRequest(token: string) {
    return confirmGET(
      new Request(
        `https://agendaflow.test/api/appointments/${token}/confirmar`
      ),
      { params: Promise.resolve({ token }) }
    );
  }

  beforeEach(() => {
    rpcMock.mockReset();
    dispatchMock.mockReset();
    resetRateLimitStore();
    isSupabaseConfiguredMock.mockReturnValue(true);
    // Default: admin lookup of organization_id succeeds for org-1
    fromMock.mockReset();
    fromMock.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: { organization_id: "org-1" }, error: null }),
        }),
      }),
    });
  });

  it("redirects 302 to ?confirmado=1 when the RPC confirms the appointment", async () => {
    rpcMock.mockResolvedValue({
      data: {
        id: "apt-1",
        customer_confirmed_at: "2026-12-21T10:00:00.000Z",
        status: "confirmed",
      },
      error: null,
    });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=1`
    );
    expect(rpcMock).toHaveBeenCalledWith("confirm_appointment_attendance", {
      p_token: VALID_TOKEN,
    });
  });

  it("is idempotent: calling twice invokes the RPC twice and keeps returning success", async () => {
    rpcMock.mockResolvedValue({
      data: {
        id: "apt-1",
        customer_confirmed_at: "2026-12-21T10:00:00.000Z",
        status: "confirmed",
      },
      error: null,
    });

    const first = await makeRequest(VALID_TOKEN);
    const second = await makeRequest(VALID_TOKEN);

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(first.status).toBe(302);
    expect(second.status).toBe(302);
    expect(second.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=1`
    );
  });

  it("redirects a non-UUID token to /agendamento without echoing it, without calling the RPC", async () => {
    const res = await makeRequest("../../etc/passwd?x=<script>");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "https://agendaflow.test/agendamento"
    );
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("redirects 302 to ?confirmado=0 when the RPC returns NULL (invalid token or not confirmed)", async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=0`
    );
  });

  it("redirects 302 to ?confirmado=0 when the RPC returns an error", async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: "database error" },
    });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=0`
    );
  });

  it("redirects 302 to ?confirmado=0 when the RPC throws", async () => {
    rpcMock.mockRejectedValue(new Error("connection refused"));

    const res = await makeRequest(VALID_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=0`
    );
  });

  it("dispatches the appointment.confirmed webhook once with the correct organization_id", async () => {
    rpcMock.mockResolvedValue({
      data: {
        id: "apt-1",
        customer_confirmed_at: "2026-12-21T10:00:00.000Z",
        status: "confirmed",
      },
      error: null,
    });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=1`
    );
    expect(dispatchMock).toHaveBeenCalledTimes(1);
    expect(dispatchMock).toHaveBeenCalledWith("org-1", "appointment.confirmed", {
      appointment_id: "apt-1",
      customer_confirmed_at: "2026-12-21T10:00:00.000Z",
      status: "confirmed",
    });
  });

  it("does not dispatch the webhook when the confirmation fails (RPC returns NULL)", async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=0`
    );
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it("does not dispatch the webhook when the organization_id lookup finds nothing", async () => {
    rpcMock.mockResolvedValue({
      data: { id: "apt-1", customer_confirmed_at: null, status: "confirmed" },
      error: null,
    });
    fromMock.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    });

    const res = await makeRequest(VALID_TOKEN);

    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=1`
    );
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it("keeps the success redirect even when the webhook dispatch fails", async () => {
    rpcMock.mockResolvedValue({
      data: {
        id: "apt-1",
        customer_confirmed_at: "2026-12-21T10:00:00.000Z",
        status: "confirmed",
      },
      error: null,
    });
    dispatchMock.mockRejectedValue(new Error("webhook endpoint down"));

    const res = await makeRequest(VALID_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=1`
    );
  });

  it("blocks the 11th confirmation from the same IP within 1 minute (rate limit)", async () => {
    rpcMock.mockResolvedValue({
      data: {
        id: "apt-1",
        customer_confirmed_at: "2026-12-21T10:00:00.000Z",
        status: "confirmed",
      },
      error: null,
    });

    for (let i = 0; i < 10; i++) {
      const res = await makeRequest(VALID_TOKEN);
      expect(res.headers.get("location")).toContain("confirmado=1");
    }
    expect(rpcMock).toHaveBeenCalledTimes(10);

    const blocked = await makeRequest(VALID_TOKEN);

    expect(blocked.status).toBe(302);
    expect(blocked.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${VALID_TOKEN}?confirmado=0`
    );
    // Rate-limited request never reaches the RPC
    expect(rpcMock).toHaveBeenCalledTimes(10);
    expect(dispatchMock).toHaveBeenCalledTimes(10);
  });

  it("confirms a demo appointment with ?confirmado=1 when Supabase is not configured (demo parity)", async () => {
    isSupabaseConfiguredMock.mockReturnValue(false);
    // Token semeado no demo-store (consulta confirmada, presença ainda não dada)
    const DEMO_TOKEN = "66666666-6666-4666-8666-666666666661";

    const res = await makeRequest(DEMO_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${DEMO_TOKEN}?confirmado=1`
    );
    // Ramo Supabase nunca é alcançado no modo demo
    expect(rpcMock).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it("redirects an unknown demo token with ?confirmado=0 when Supabase is not configured", async () => {
    isSupabaseConfiguredMock.mockReturnValue(false);
    const UNKNOWN_TOKEN = "99999999-9999-4999-8999-999999999999";

    const res = await makeRequest(UNKNOWN_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${UNKNOWN_TOKEN}?confirmado=0`
    );
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
