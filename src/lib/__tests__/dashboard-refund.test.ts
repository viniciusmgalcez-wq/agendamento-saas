import { beforeEach, describe, expect, it, vi } from "vitest";

const refundDepositMock = vi.hoisted(() => vi.fn());
const revalidatePathMock = vi.hoisted(() => vi.fn());
const sendWaitlistEmailMock = vi.hoisted(() => vi.fn());
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));
const createClientMock = vi.hoisted(() => vi.fn());

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
  isStripeConfigured: vi.fn(() => true),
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
  sendWaitlistOpeningEmail: sendWaitlistEmailMock,
}));

// refundDeposit é mockado: a action deve APENAS delegar para ele (T-04),
// nunca reimplementar o reembolso.
vi.mock("@/lib/stripe", () => ({
  refundDeposit: refundDepositMock,
  getStripeClient: vi.fn(() => null),
}));

import { updateAppointmentStatusAction } from "@/app/actions/dashboard";
import {
  getDemoState,
  updateDemoAppointmentStatus,
} from "@/lib/demo-store";

interface AppointmentRow {
  id: string;
  organization_id: string;
  starts_at: string;
  status: string;
  stripe_payment_intent_id: string | null;
  refunded_at: string | null;
}

interface RecordedQuery {
  table: string;
  op: "select" | "update";
  payload: Record<string, unknown> | null;
  filters: Array<[string, unknown]>;
}

const RLS_ERROR = {
  message: 'new row violates row-level security policy for table "appointments"',
};

/**
 * Harness do client Supabase (user-scoped, createClient de @/lib/supabase/server).
 * Simula o comportamento de tenancy existente da action: updates de
 * agendamentos de outra organização são negados (RLS).
 */
function makeSupabaseHarness(config: {
  ownerId: string;
  ownerOrgId: string;
  appointments: AppointmentRow[];
}) {
  const queries: RecordedQuery[] = [];

  function resolve(table: string, q: RecordedQuery) {
    if (table === "organizations") {
      const ownerFilter = q.filters.find(([c]) => c === "owner_id");
      if (!ownerFilter || ownerFilter[1] !== config.ownerId) {
        return { data: null, error: RLS_ERROR };
      }
      return { data: { id: config.ownerOrgId }, error: null };
    }

    if (table === "appointments") {
      const matches = (a: AppointmentRow) =>
        q.filters.every(([c, v]) => (a as unknown as Record<string, unknown>)[c] === v);

      if (q.op === "update") {
        const target = config.appointments.find(matches);
        if (!target) {
          // PostgREST: update sem linhas correspondentes retorna 0 rows, sem erro
          return { data: [], error: null };
        }
        // RLS: update em agendamento de outra organização é bloqueado.
        if (target.organization_id !== config.ownerOrgId) {
          return { data: null, error: RLS_ERROR };
        }
        if (typeof q.payload?.status === "string") {
          target.status = q.payload.status;
        }
        // Update com .select(): retorna as linhas efetivamente atualizadas
        return { data: [{ id: target.id }], error: null };
      }

      const target = config.appointments.find(matches);
      return { data: target ? { ...target } : null, error: null };
    }

    return { data: null, error: null };
  }

  const fromMock = vi.fn((table: string) => {
    const q: RecordedQuery = {
      table,
      op: "select",
      payload: null,
      filters: [],
    };
    queries.push(q);
    const builder = {
      select() {
        return builder;
      },
      update(payload: Record<string, unknown>) {
        q.op = "update";
        q.payload = payload;
        return builder;
      },
      eq(column: string, value: unknown) {
        q.filters.push([column, value]);
        return builder;
      },
      is(column: string, value: unknown) {
        q.filters.push([column, value]);
        return builder;
      },
      maybeSingle() {
        return Promise.resolve(resolve(table, q));
      },
      then(
        res: (v: unknown) => unknown,
        rej: (e: unknown) => unknown
      ) {
        return Promise.resolve(resolve(table, q)).then(res, rej);
      },
    };
    return builder;
  });

  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: config.ownerId } } }),
    },
    from: fromMock,
    rpc: vi.fn(async () => ({ data: null, error: null })),
  };

  return { client, queries };
}

function makePaidAppointment(
  overrides: Partial<AppointmentRow> = {}
): AppointmentRow {
  return {
    id: "apt-t04-1",
    organization_id: "org-1",
    starts_at: "2026-12-30T10:00:00.000Z",
    status: "confirmed",
    stripe_payment_intent_id: "pi_test_t04_1",
    refunded_at: null,
    ...overrides,
  };
}

describe("updateAppointmentStatusAction — reembolso no cancelamento pelo dono (T-04)", () => {
  beforeEach(() => {
    refundDepositMock.mockReset();
    refundDepositMock.mockResolvedValue({ ok: true });
    sendWaitlistEmailMock.mockReset();
    revalidatePathMock.mockReset();
    isSupabaseConfiguredMock.mockReturnValue(true);
    createClientMock.mockReset();
  });

  it("cancela agendamento pago da própria org e chama refundDeposit 1× com os dados do appointment", async () => {
    const apt = makePaidAppointment();
    const harness = makeSupabaseHarness({
      ownerId: "owner-1",
      ownerOrgId: "org-1",
      appointments: [apt],
    });
    createClientMock.mockResolvedValue(harness.client);

    const result = await updateAppointmentStatusAction(apt.id, "cancelled");

    expect(result).toEqual({ ok: true });
    expect(apt.status).toBe("cancelled");

    // RF-01: reembolso integral automático — delegado ao refundDeposit (T-03)
    expect(refundDepositMock).toHaveBeenCalledTimes(1);
    expect(refundDepositMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: apt.id,
        status: "cancelled",
        stripe_payment_intent_id: "pi_test_t04_1",
        refunded_at: null,
      })
    );

    // RNF-03: a query de busca do appointment DEVE filtrar organization_id
    const refundSelect = harness.queries.find(
      (q) =>
        q.table === "appointments" &&
        q.op === "select" &&
        q.filters.some(([c, v]) => c === "organization_id" && v === "org-1") &&
        q.filters.some(([c, v]) => c === "id" && v === apt.id)
    );
    expect(refundSelect).toBeDefined();

    // Nunca reverte o cancelamento
    expect(apt.status).toBe("cancelled");
  });

  it("NÃO reembolsa (nem atualiza) agendamento de OUTRA organização — tenancy (RNF-03)", async () => {
    const apt = makePaidAppointment({ organization_id: "org-outra" });
    const harness = makeSupabaseHarness({
      ownerId: "owner-1",
      ownerOrgId: "org-1",
      appointments: [apt],
    });
    createClientMock.mockResolvedValue(harness.client);

    const result = await updateAppointmentStatusAction(apt.id, "cancelled");

    // Update bloqueado: comportamento existente de tenancy da action (RLS)
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/row-level security/i);
    expect(apt.status).toBe("confirmed");

    expect(refundDepositMock).not.toHaveBeenCalled();

    // A busca do reembolso, quando existe, nunca atravessa organizações
    const refundSelect = harness.queries.find(
      (q) =>
        q.table === "appointments" &&
        q.op === "select" &&
        q.filters.some(([c, v]) => c === "organization_id" && v === "org-1")
    );
    if (refundSelect) {
      expect(refundSelect.filters).toContainEqual(["id", apt.id]);
    }
  });

  it("NUNCA reembolsa agendamento JÁ 'completed' ao tentar transição para 'cancelled' (RF-02, T-R01)", async () => {
    const apt = makePaidAppointment({ status: "completed" });
    const harness = makeSupabaseHarness({
      ownerId: "owner-1",
      ownerOrgId: "org-1",
      appointments: [apt],
    });
    createClientMock.mockResolvedValue(harness.client);

    const result = await updateAppointmentStatusAction(apt.id, "cancelled");

    // Update condicional (.eq("status","confirmed")) casa 0 linhas:
    // a transição não é efetivada e o refund NUNCA é chamado.
    expect(result.ok).toBe(false);
    expect(apt.status).toBe("completed");
    expect(apt.refunded_at).toBeNull();
    expect(refundDepositMock).not.toHaveBeenCalled();
  });

  it("NUNCA reembolsa agendamento JÁ 'no_show' ao tentar transição para 'cancelled' (RF-02, T-R01)", async () => {
    const apt = makePaidAppointment({ status: "no_show" });
    const harness = makeSupabaseHarness({
      ownerId: "owner-1",
      ownerOrgId: "org-1",
      appointments: [apt],
    });
    createClientMock.mockResolvedValue(harness.client);

    const result = await updateAppointmentStatusAction(apt.id, "cancelled");

    expect(result.ok).toBe(false);
    expect(apt.status).toBe("no_show");
    expect(apt.refunded_at).toBeNull();
    expect(refundDepositMock).not.toHaveBeenCalled();
  });

  it("o update de status é condicional ao estado prévio 'confirmed' (T-R01)", async () => {
    const apt = makePaidAppointment();
    const harness = makeSupabaseHarness({
      ownerId: "owner-1",
      ownerOrgId: "org-1",
      appointments: [apt],
    });
    createClientMock.mockResolvedValue(harness.client);

    await updateAppointmentStatusAction(apt.id, "cancelled");

    const statusUpdate = harness.queries.find(
      (q) => q.table === "appointments" && q.op === "update"
    );
    expect(statusUpdate).toBeDefined();
    expect(statusUpdate!.filters).toContainEqual(["id", apt.id]);
    // trava de transição: só efetiva a partir de 'confirmed'
    expect(statusUpdate!.filters).toContainEqual(["status", "confirmed"]);
  });
});

describe("updateDemoAppointmentStatus — paridade Modo Demo (T-04, RNF-04)", () => {
  it("marca refunded_at (simulado) ao cancelar appointment demo com sinal pago", () => {
    const apt = getDemoState().appointments.find((a) => a.status === "confirmed");
    if (!apt) throw new Error("Nenhum demo appointment confirmado disponível");
    apt.stripe_payment_intent_id = "pi_demo_t04_1";
    apt.refunded_at = null;

    const ok = updateDemoAppointmentStatus(apt.id, "cancelled");

    expect(ok).toBe(true);
    expect(apt.status).toBe("cancelled");
    expect(typeof apt.refunded_at).toBe("string");
  });

  it("NÃO marca refunded_at ao marcar 'completed' (RF-02)", () => {
    const apt = getDemoState().appointments.find((a) => a.status === "confirmed");
    if (!apt) throw new Error("Nenhum demo appointment confirmado disponível");
    apt.stripe_payment_intent_id = "pi_demo_t04_2";
    apt.refunded_at = null;

    const ok = updateDemoAppointmentStatus(apt.id, "completed");

    expect(ok).toBe(true);
    expect(apt.status).toBe("completed");
    expect(apt.refunded_at).toBeNull();
  });

  it("NÃO marca refunded_at em transição forjada completed→cancelled (RF-02, T-R01)", () => {
    const apt = getDemoState().appointments[0];
    if (!apt) throw new Error("Nenhum demo appointment disponível");
    apt.status = "completed";
    apt.stripe_payment_intent_id = "pi_demo_t04_3";
    apt.refunded_at = null;

    const ok = updateDemoAppointmentStatus(apt.id, "cancelled");

    // Paridade produção (T-R01 rodada 2): transição só efetiva a partir de
    // 'confirmed' — origem 'completed' retorna false e não muda o status.
    expect(ok).toBe(false);
    expect(apt.status).toBe("completed");
    // Sem transição confirmed→cancelled efetivada: sem refund simulado
    expect(apt.refunded_at).toBeNull();
  });

  it("NÃO marca refunded_at em transição forjada no_show→cancelled (RF-02, T-R01)", () => {
    const apt = getDemoState().appointments[1];
    if (!apt) throw new Error("Nenhum demo appointment disponível");
    // 'no_show' não é um AppointmentStatus produzido hoje; o guard é
    // defesa-em-profundidade e opera sobre a string bruta do status.
    (apt as unknown as { status: string }).status = "no_show";
    apt.stripe_payment_intent_id = "pi_demo_t04_4";
    apt.refunded_at = null;

    const ok = updateDemoAppointmentStatus(apt.id, "cancelled");

    expect(ok).toBe(false);
    expect(apt.refunded_at).toBeNull();
  });
});
