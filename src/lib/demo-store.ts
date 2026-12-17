import { addDays, addMinutes, format } from "date-fns";
import { TZDate } from "@date-fns/tz";
import { DEFAULT_SIDEBAR_CONFIG } from "@/lib/sidebar";
import type {
  Appointment,
  AppointmentEvent,
  AppointmentStatus,
  AvailabilityOverride,
  AvailabilityRule,
  BusySlot,
  Organization,
  OrganizationWebhook,
  PublicAppointmentView,
  PublicOrganization,
  SecurityAuditLog,
  Service,
  StaffMember,
  WaitlistEntry,
  WaitlistStatus,
  WebhookDelivery,
} from "@/types/database";

/**
 * Demo-mode parity with migration 12
 * (20261216000012_reminder_2h_and_attendance.sql): reminder idempotency
 * windows, customer attendance confirmation and the organization-level
 * reminder toggle. Declared as local intersections so the demo store stays
 * type-compatible whether or not the shared types already declare them.
 */
interface ReminderTrackingFields {
  reminder_24h_sent_at: string | null;
  reminder_2h_sent_at: string | null;
  customer_confirmed_at: string | null;
}

type DemoAppointment = Appointment & ReminderTrackingFields;

type DemoOrganization = Organization & { reminders_enabled: boolean };

interface DemoState {
  organization: DemoOrganization;
  staffMembers: StaffMember[];
  services: Service[];
  availabilityRules: AvailabilityRule[];
  availabilityOverrides: AvailabilityOverride[];
  appointments: DemoAppointment[];
  appointmentEvents: AppointmentEvent[];
  waitlistEntries: WaitlistEntry[];
  webhooks: OrganizationWebhook[];
  webhookDeliveries: WebhookDelivery[];
  securityAuditLogs: SecurityAuditLog[];
}

const DEMO_ORG_ID = "22222222-2222-4222-8222-222222222222";
const DEMO_OWNER_ID = "11111111-1111-4111-8111-111111111111";

function getNextBusinessDay(daysAhead: number, hour: number, minute: number): Date {
  let candidate = addDays(new Date(), daysAhead);
  while (candidate.getDay() === 0 || candidate.getDay() === 6) {
    candidate = addDays(candidate, 1);
  }
  const zoned = new TZDate(
    candidate.getFullYear(),
    candidate.getMonth(),
    candidate.getDate(),
    hour,
    minute,
    0,
    "America/Sao_Paulo"
  );
  return new Date(zoned.getTime());
}

function createInitialDemoState(): DemoState {
  const nowIso = new Date().toISOString();
  const sampleStart1 = getNextBusinessDay(1, 10, 0);
  const sampleStart2 = getNextBusinessDay(1, 14, 0);
  const sampleStart3 = getNextBusinessDay(2, 11, 0);
  const blockedDate = format(addDays(new Date(), 6), "yyyy-MM-dd");

  return {
    organization: {
      id: DEMO_ORG_ID,
      owner_id: DEMO_OWNER_ID,
      name: "Clínica Aurora",
      slug: "clinica-aurora",
      description:
        "Atendimento personalizado em nutrição clínica, avaliação metabólica e acompanhamento esportivo.",
      timezone: "America/Sao_Paulo",
      plan: "pro",
      reminders_enabled: true,
      theme_config: {
        accentColor: "emerald",
        fontFamily: "inter",
        logoUrl: "",
        coverBannerText: "",
        defaultTheme: "system",
        borderRadius: "rounded",
        hidePoweredBy: false,
      },
      sidebar_config: {
        ...DEFAULT_SIDEBAR_CONFIG,
        collapsedGroups: [...DEFAULT_SIDEBAR_CONFIG.collapsedGroups],
        hiddenItems: [...DEFAULT_SIDEBAR_CONFIG.hiddenItems],
        itemOrder: [...DEFAULT_SIDEBAR_CONFIG.itemOrder],
        pinnedItems: [...DEFAULT_SIDEBAR_CONFIG.pinnedItems],
      },
      stripe_customer_id: null,
      stripe_subscription_id: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    staffMembers: [
      {
        id: "99999999-9999-4999-8999-999999999991",
        organization_id: DEMO_ORG_ID,
        name: "Dra. Camila Rocha",
        role_title: "Nutricionista Clínica",
        email: "camila@clinicaaurora.dev",
        active: true,
        created_at: nowIso,
      },
      {
        id: "99999999-9999-4999-8999-999999999992",
        organization_id: DEMO_ORG_ID,
        name: "Dr. Henrique Silva",
        role_title: "Nutricionista Esportivo",
        email: "henrique@clinicaaurora.dev",
        active: true,
        created_at: nowIso,
      },
    ],
    services: [
      {
        id: "33333333-3333-4333-8333-333333333331",
        organization_id: DEMO_ORG_ID,
        name: "Consulta Inicial",
        description:
          "Avaliação completa, bioimpedância e plano alimentar personalizado.",
        duration_minutes: 60,
        buffer_minutes: 15,
        price_cents: 28000,
        deposit_cents: 5000,
        active: true,
        created_at: nowIso,
      },
      {
        id: "33333333-3333-4333-8333-333333333332",
        organization_id: DEMO_ORG_ID,
        name: "Retorno de Acompanhamento",
        description:
          "Ajuste de metas, revisão de exames e evolução de resultados.",
        duration_minutes: 30,
        buffer_minutes: 0,
        price_cents: 15000,
        deposit_cents: 0,
        active: true,
        created_at: nowIso,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        organization_id: DEMO_ORG_ID,
        name: "Orientação Online Rápida",
        description:
          "Sessão objetiva por vídeo para dúvidas pontuais e ajustes.",
        duration_minutes: 45,
        buffer_minutes: 10,
        price_cents: 19000,
        deposit_cents: 0,
        active: true,
        created_at: nowIso,
      },
    ],
    availabilityRules: [
      { day_of_week: 0, start_time: "09:00", end_time: "13:00", enabled: false, breaks: [] },
      { day_of_week: 1, start_time: "09:00", end_time: "18:00", enabled: true, breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }] },
      { day_of_week: 2, start_time: "09:00", end_time: "18:00", enabled: true, breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }] },
      { day_of_week: 3, start_time: "09:00", end_time: "18:00", enabled: true, breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }] },
      { day_of_week: 4, start_time: "09:00", end_time: "18:00", enabled: true, breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }] },
      { day_of_week: 5, start_time: "09:00", end_time: "17:00", enabled: true, breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }] },
      { day_of_week: 6, start_time: "09:00", end_time: "13:00", enabled: false, breaks: [] },
    ],
    availabilityOverrides: [
      {
        id: "55555555-5555-4555-8555-555555555551",
        organization_id: DEMO_ORG_ID,
        override_date: blockedDate,
        is_blocked: true,
        start_time: null,
        end_time: null,
        reason: "Congresso de Nutrição Clínica",
      },
    ],
    appointments: [
      {
        id: "44444444-4444-4444-8444-444444444441",
        cancellation_token: "66666666-6666-4666-8666-666666666661",
        organization_id: DEMO_ORG_ID,
        service_id: "33333333-3333-4333-8333-333333333331",
        service_name: "Consulta Inicial",
        service_price_cents: 28000,
        customer_name: "Lucas Ferreira",
        customer_email: "lucas.ferreira@example.com",
        customer_phone: "(11) 98888-1234",
        notes: "Primeira avaliação nutricional",
        reminder_24h_sent_at: null,
        reminder_2h_sent_at: null,
        customer_confirmed_at: null,
        starts_at: sampleStart1.toISOString(),
        ends_at: addMinutes(sampleStart1, 75).toISOString(),
        status: "confirmed",
        created_at: nowIso,
      },
      {
        id: "44444444-4444-4444-8444-444444444442",
        cancellation_token: "66666666-6666-4666-8666-666666666662",
        organization_id: DEMO_ORG_ID,
        service_id: "33333333-3333-4333-8333-333333333332",
        service_name: "Retorno de Acompanhamento",
        service_price_cents: 15000,
        customer_name: "Mariana Costa",
        customer_email: "mariana.costa@example.com",
        customer_phone: "(11) 97777-5678",
        notes: "Trazer exames de sangue",
        reminder_24h_sent_at: null,
        reminder_2h_sent_at: null,
        customer_confirmed_at: null,
        starts_at: sampleStart2.toISOString(),
        ends_at: addMinutes(sampleStart2, 30).toISOString(),
        status: "confirmed",
        created_at: nowIso,
      },
      {
        id: "44444444-4444-4444-8444-444444444443",
        cancellation_token: "66666666-6666-4666-8666-666666666663",
        organization_id: DEMO_ORG_ID,
        service_id: "33333333-3333-4333-8333-333333333333",
        service_name: "Orientação Online Rápida",
        service_price_cents: 19000,
        customer_name: "Rafael Mendes",
        customer_email: "rafael.mendes@example.com",
        customer_phone: "(21) 99123-4567",
        notes: "Revisão de suplementação",
        reminder_24h_sent_at: null,
        reminder_2h_sent_at: null,
        customer_confirmed_at: null,
        starts_at: sampleStart3.toISOString(),
        ends_at: addMinutes(sampleStart3, 55).toISOString(),
        status: "completed",
        created_at: nowIso,
      },
    ],
    appointmentEvents: [
      {
        id: "77777777-7777-4777-8777-777777777771",
        appointment_id: "44444444-4444-4444-8444-444444444441",
        organization_id: DEMO_ORG_ID,
        event_type: "created",
        actor: "customer",
        metadata: {
          customer_name: "Lucas Ferreira",
          starts_at: sampleStart1.toISOString(),
        },
        created_at: nowIso,
      },
      {
        id: "77777777-7777-4777-8777-777777777772",
        appointment_id: "44444444-4444-4444-8444-444444444443",
        organization_id: DEMO_ORG_ID,
        event_type: "completed",
        actor: "owner",
        metadata: {
          customer_name: "Rafael Mendes",
          starts_at: sampleStart3.toISOString(),
        },
        created_at: nowIso,
      },
    ],
    waitlistEntries: [
      {
        id: "88888888-8888-4888-8888-888888888881",
        organization_id: DEMO_ORG_ID,
        service_id: "33333333-3333-4333-8333-333333333331",
        service_name: "Consulta Inicial",
        preferred_date: format(sampleStart1, "yyyy-MM-dd"),
        customer_name: "Fernanda Alves",
        customer_email: "fernanda.alves@example.com",
        customer_phone: "(11) 96666-4321",
        status: "waiting",
        notified_at: null,
        created_at: nowIso,
      },
    ],
    webhooks: [],
    webhookDeliveries: [],
    securityAuditLogs: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
        organization_id: DEMO_ORG_ID,
        user_id: DEMO_OWNER_ID,
        event_category: "auth",
        action: "login_google_success",
        severity: "info",
        ip_hash: "8f434346648f6b96",
        user_agent: "Mozilla/5.0",
        metadata: { provider: "google" },
        created_at: nowIso,
      },
    ],
  };
}

const globalForDemo = globalThis as unknown as {
  __agendaFlowDemoV8?: DemoState;
};

export function getDemoState(): DemoState {
  if (
    !globalForDemo.__agendaFlowDemoV8 ||
    !Array.isArray(globalForDemo.__agendaFlowDemoV8.securityAuditLogs)
  ) {
    globalForDemo.__agendaFlowDemoV8 = createInitialDemoState();
  }
  return globalForDemo.__agendaFlowDemoV8;
}

export function getDemoPublicOrganization(slug: string): PublicOrganization | null {
  const state = getDemoState();
  if (state.organization.slug !== slug) return null;

  return {
    id: state.organization.id,
    name: state.organization.name,
    slug: state.organization.slug,
    description: state.organization.description,
    timezone: state.organization.timezone,
    theme_config: state.organization.theme_config,
    services: state.services
      .filter((s) => s.active)
      .map(
        ({
          id,
          name,
          description,
          duration_minutes,
          buffer_minutes,
          price_cents,
          deposit_cents,
        }) => ({
          id,
          name,
          description,
          duration_minutes,
          buffer_minutes,
          price_cents,
          deposit_cents,
        })
      ),
    availability_rules: state.availabilityRules.filter((r) => r.enabled),
    availability_overrides: state.availabilityOverrides,
    staff_members: state.staffMembers
      .filter((st) => st.active)
      .map(({ id, name, role_title }) => ({ id, name, role_title })),
  };
}

export function getDemoBusySlots(
  slug: string,
  fromIso: string,
  toIso: string,
  staffId?: string | null
): BusySlot[] {
  const state = getDemoState();
  if (state.organization.slug !== slug) return [];

  const fromMs = new Date(fromIso).getTime();
  const toMs = new Date(toIso).getTime();

  return state.appointments
    .filter((a) => {
      if (a.status === "cancelled") return false;
      if (staffId && a.staff_id && a.staff_id !== staffId) return false;
      const startMs = new Date(a.starts_at).getTime();
      const endMs = new Date(a.ends_at).getTime();
      return startMs < toMs && endMs > fromMs;
    })
    .map(({ starts_at, ends_at }) => ({ starts_at, ends_at }))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export function createDemoAppointment(input: {
  orgSlug: string;
  serviceId: string;
  staffId?: string;
  startsAtUtc: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  notes?: string;
}):
  | { ok: true; appointment: Appointment; orgName: string; orgTimezone: string }
  | { ok: false; code: "CONFLICT" | "NOT_FOUND" | "PAST"; message: string } {
  const state = getDemoState();

  if (state.organization.slug !== input.orgSlug) {
    return { ok: false, code: "NOT_FOUND", message: "Organização não encontrada." };
  }

  const service = state.services.find((s) => s.id === input.serviceId && s.active);
  if (!service) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Serviço não encontrado ou inativo.",
    };
  }

  const startDate = new Date(input.startsAtUtc);
  if (startDate.getTime() <= Date.now()) {
    return { ok: false, code: "PAST", message: "Não é possível agendar no passado." };
  }

  const endDate = addMinutes(
    startDate,
    service.duration_minutes + service.buffer_minutes
  );
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const activeStaff = state.staffMembers.filter((s) => s.active);
  let chosenStaff = input.staffId
    ? activeStaff.find((s) => s.id === input.staffId)
    : activeStaff.find(
        (s) =>
          !state.appointments.some((existing) => {
            if (existing.status === "cancelled" || existing.staff_id !== s.id)
              return false;
            const exStart = new Date(existing.starts_at).getTime();
            const exEnd = new Date(existing.ends_at).getTime();
            return startMs < exEnd && endMs > exStart;
          })
      );

  if (!chosenStaff && activeStaff.length > 0 && !input.staffId) {
    chosenStaff = activeStaff[0];
  }

  const hasConflict = state.appointments.some((existing) => {
    if (existing.status === "cancelled") return false;
    if (chosenStaff && existing.staff_id && existing.staff_id !== chosenStaff.id) {
      return false;
    }
    const exStart = new Date(existing.starts_at).getTime();
    const exEnd = new Date(existing.ends_at).getTime();
    return startMs < exEnd && endMs > exStart;
  });

  if (hasConflict) {
    return {
      ok: false,
      code: "CONFLICT",
      message:
        "Este horário acabou de ser reservado. Escolha outro horário disponível.",
    };
  }

  const appointment: DemoAppointment = {
    id: crypto.randomUUID(),
    cancellation_token: crypto.randomUUID(),
    organization_id: state.organization.id,
    service_id: service.id,
    staff_id: chosenStaff?.id ?? null,
    staff_name: chosenStaff?.name ?? null,
    service_name: service.name,
    service_price_cents: service.price_cents,
    customer_name: input.customerName.trim(),
    customer_email: input.customerEmail.trim().toLowerCase(),
    customer_phone: input.customerPhone?.trim() || null,
    notes: input.notes?.trim() || null,
    starts_at: startDate.toISOString(),
    ends_at: endDate.toISOString(),
    status: "confirmed",
    reminder_24h_sent_at: null,
    reminder_2h_sent_at: null,
    customer_confirmed_at: null,
    created_at: new Date().toISOString(),
  };

  state.appointments.push(appointment);
  state.appointmentEvents.unshift({
    id: crypto.randomUUID(),
    appointment_id: appointment.id,
    organization_id: state.organization.id,
    event_type: "created",
    actor: "customer",
    metadata: {
      customer_name: appointment.customer_name,
      starts_at: appointment.starts_at,
    },
    created_at: new Date().toISOString(),
  });
  return {
    ok: true,
    appointment,
    orgName: state.organization.name,
    orgTimezone: state.organization.timezone,
  };
}

export function updateDemoAppointmentStatus(
  id: string,
  status: AppointmentStatus
): boolean {
  const state = getDemoState();
  const target = state.appointments.find((a) => a.id === id);
  if (!target) return false;
  // Paridade T-R01 (RF-02): o refund simulado ocorre SOMENTE na transição
  // confirmed→cancelled efetivada — 'completed'/'no_show' (origem ou
  // tentativa forjada) nunca marcam refunded_at.
  const wasConfirmed = target.status === "confirmed";
  // Paridade T-R01 (review rodada 2): a produção só efetiva transições a
  // partir de 'confirmed' (update condicional) — o demo espelha o gate.
  if (!wasConfirmed) return false;
  target.status = status;
  // Paridade T-04 (RF-01/RNF-04): cancelamento pelo dono de agendamento com
  // sinal pago (payment intent simulado, ainda não reembolsado) marca
  // refunded_at — sem chamadas externas.
  if (
    status === "cancelled" &&
    wasConfirmed &&
    target.stripe_payment_intent_id &&
    !target.refunded_at
  ) {
    target.refunded_at = new Date().toISOString();
  }
  if (status === "cancelled" || status === "completed") {
    state.appointmentEvents.unshift({
      id: crypto.randomUUID(),
      appointment_id: target.id,
      organization_id: state.organization.id,
      event_type: status,
      actor: "owner",
      metadata: {
        customer_name: target.customer_name,
        starts_at: target.starts_at,
      },
      created_at: new Date().toISOString(),
    });
  }
  return true;
}

export function getDemoAppointmentByToken(
  token: string
): PublicAppointmentView | null {
  const state = getDemoState();
  const apt = state.appointments.find((a) => a.cancellation_token === token);
  if (!apt) return null;

  const service = state.services.find((s) => s.id === apt.service_id);
  return {
    id: apt.id,
    cancellation_token: apt.cancellation_token,
    customer_name: apt.customer_name,
    customer_email: apt.customer_email,
    starts_at: apt.starts_at,
    ends_at: apt.ends_at,
    status: apt.status,
    notes: apt.notes,
    service_name: service?.name ?? apt.service_name ?? "Serviço",
    duration_minutes: service?.duration_minutes ?? 30,
    price_cents: service?.price_cents ?? apt.service_price_cents ?? 0,
    organization_name: state.organization.name,
    organization_slug: state.organization.slug,
    organization_timezone: state.organization.timezone,
  };
}

/**
 * Migration-12 parity: a successful cancel or reschedule restarts the
 * reminder cycle and drops any attendance confirmation.
 */
function resetReminderCycle(apt: DemoAppointment): void {
  apt.reminder_24h_sent_at = null;
  apt.reminder_2h_sent_at = null;
  apt.customer_confirmed_at = null;
}

export function cancelDemoAppointmentByToken(token: string): boolean {
  const state = getDemoState();
  // Paridade migration 12 (T-R02): a RPC de produção cancel_appointment_by_token
  // só cancela status='confirmed' — pending_payment, completed e cancelled não
  // são canceláveis por token (a action responde com a mensagem de produção).
  const apt = state.appointments.find(
    (a) => a.cancellation_token === token && a.status === "confirmed"
  );
  if (!apt) return false;
  // Paridade T-03: cancelar um agendamento com sinal pago (payment intent
  // simulado, ainda não reembolsado) marca refunded_at com data simulada —
  // sem chamadas externas (RNF-04). O reembolso demo é sempre integral.
  if (apt.stripe_payment_intent_id && !apt.refunded_at) {
    apt.refunded_at = new Date().toISOString();
  }
  apt.status = "cancelled";
  resetReminderCycle(apt);
  state.appointmentEvents.unshift({
    id: crypto.randomUUID(),
    appointment_id: apt.id,
    organization_id: state.organization.id,
    event_type: "cancelled",
    actor: "customer",
    metadata: {
      customer_name: apt.customer_name,
      starts_at: apt.starts_at,
    },
    created_at: new Date().toISOString(),
  });
  return true;
}

export function rescheduleDemoAppointmentByToken(
  token: string,
  newStartsAtUtc: string
):
  | { ok: true; starts_at: string; ends_at: string }
  | { ok: false; code: "CONFLICT" | "NOT_FOUND" | "PAST"; message: string } {
  const state = getDemoState();
  const apt = state.appointments.find(
    (a) => a.cancellation_token === token && a.status === "confirmed"
  );
  if (!apt) {
    return { ok: false, code: "NOT_FOUND", message: "Reserva confirmada não encontrada." };
  }

  const newStart = new Date(newStartsAtUtc);
  if (newStart.getTime() <= Date.now()) {
    return { ok: false, code: "PAST", message: "Não é possível reagendar para o passado." };
  }

  const service = state.services.find((s) => s.id === apt.service_id);
  const totalMinutes =
    (service?.duration_minutes ?? 30) + (service?.buffer_minutes ?? 0);
  const newEnd = addMinutes(newStart, totalMinutes);

  const hasConflict = state.appointments.some((existing) => {
    if (existing.id === apt.id || existing.status === "cancelled") return false;
    const exStart = new Date(existing.starts_at).getTime();
    const exEnd = new Date(existing.ends_at).getTime();
    return newStart.getTime() < exEnd && newEnd.getTime() > exStart;
  });

  if (hasConflict) {
    return {
      ok: false,
      code: "CONFLICT",
      message: "O novo horário acabou de ser ocupado. Escolha outro horário livre.",
    };
  }

  const previousStartsAt = apt.starts_at;
  apt.starts_at = newStart.toISOString();
  apt.ends_at = newEnd.toISOString();
  resetReminderCycle(apt);

  state.appointmentEvents.unshift({
    id: crypto.randomUUID(),
    appointment_id: apt.id,
    organization_id: state.organization.id,
    event_type: "rescheduled",
    actor: "customer",
    metadata: {
      customer_name: apt.customer_name,
      previous_starts_at: previousStartsAt,
      new_starts_at: apt.starts_at,
    },
    created_at: new Date().toISOString(),
  });

  return { ok: true, starts_at: apt.starts_at, ends_at: apt.ends_at };
}

/**
 * Migration-12 parity with `confirm_appointment_attendance`: marks the
 * customer's attendance confirmation for a confirmed appointment. Idempotent —
 * the first timestamp is preserved on repeated calls. Returns the updated
 * appointment, or null when the token does not match a confirmed appointment.
 */
export function confirmDemoAttendanceByToken(token: string): DemoAppointment | null {
  const state = getDemoState();
  const apt = state.appointments.find(
    (a) => a.cancellation_token === token && a.status === "confirmed"
  );
  if (!apt) return null;
  apt.customer_confirmed_at = apt.customer_confirmed_at ?? new Date().toISOString();
  return apt;
}

/** Alias kept for callers that mirror the `confirmAttendance(token)` action. */
export const confirmAttendance = confirmDemoAttendanceByToken;

export function joinDemoWaitlist(input: {
  orgSlug: string;
  serviceId: string;
  preferredDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
}): { ok: true; entry: WaitlistEntry } | { ok: false; error: string } {
  const state = getDemoState();
  if (state.organization.slug !== input.orgSlug) {
    return { ok: false, error: "Organização não encontrada." };
  }
  const service = state.services.find((s) => s.id === input.serviceId && s.active);
  if (!service) {
    return { ok: false, error: "Serviço não encontrado." };
  }

  const entry: WaitlistEntry = {
    id: crypto.randomUUID(),
    organization_id: state.organization.id,
    service_id: service.id,
    service_name: service.name,
    preferred_date: input.preferredDate,
    customer_name: input.customerName.trim(),
    customer_email: input.customerEmail.trim().toLowerCase(),
    customer_phone: input.customerPhone?.trim() || null,
    status: "waiting",
    notified_at: null,
    created_at: new Date().toISOString(),
  };

  state.waitlistEntries.push(entry);
  return { ok: true, entry };
}

export function popDemoNextWaitlist(preferredDate: string): {
  entry: WaitlistEntry;
  orgName: string;
  orgSlug: string;
} | null {
  const state = getDemoState();
  const next = state.waitlistEntries.find(
    (w) => w.preferred_date === preferredDate && w.status === "waiting"
  );
  if (!next) return null;
  next.status = "notified";
  next.notified_at = new Date().toISOString();
  return {
    entry: next,
    orgName: state.organization.name,
    orgSlug: state.organization.slug,
  };
}

export function updateDemoWaitlistStatus(
  entryId: string,
  status: WaitlistStatus
): boolean {
  const state = getDemoState();
  const target = state.waitlistEntries.find((w) => w.id === entryId);
  if (!target) return false;
  target.status = status;
  if (status === "notified") {
    target.notified_at = new Date().toISOString();
  }
  return true;
}

export function anonymizeDemoAppointmentByToken(token: string): boolean {
  const state = getDemoState();
  const apt = state.appointments.find((a) => a.cancellation_token === token);
  if (!apt) return false;
  apt.customer_name = "Titular Anonimizado (LGPD)";
  apt.customer_email = `anonimizado+${apt.id.slice(0, 8)}@lgpd.invalid`;
  apt.customer_phone = null;
  apt.notes = null;
  if (apt.status === "confirmed") {
    apt.status = "cancelled";
  }
  state.appointmentEvents.unshift({
    id: crypto.randomUUID(),
    appointment_id: apt.id,
    organization_id: state.organization.id,
    event_type: "cancelled",
    actor: "customer",
    metadata: {
      customer_name: "Titular Anonimizado (LGPD)",
      reason: "LGPD Art. 18 self-service request",
    },
    created_at: new Date().toISOString(),
  });
  return true;
}
