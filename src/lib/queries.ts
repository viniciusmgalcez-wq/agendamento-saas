import { normalizeThemeConfig } from "@/lib/branding";
import { normalizeSidebarConfig } from "@/lib/sidebar";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  getDemoAppointmentByToken,
  getDemoBusySlots,
  getDemoPublicOrganization,
  getDemoState,
} from "@/lib/demo-store";
import type {
  Appointment,
  AppointmentEvent,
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
  WebhookDelivery,
} from "@/types/database";

export async function getPublicOrganizationBySlug(
  slug: string
): Promise<PublicOrganization | null> {
  if (!isSupabaseConfigured()) {
    return getDemoPublicOrganization(slug);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_organization", {
    p_slug: slug,
  });

  if (error || !data) {
    return null;
  }

  const parsed = data as PublicOrganization;
  return {
    ...parsed,
    theme_config: normalizeThemeConfig(parsed.theme_config),
    services: (parsed.services ?? []).map((s) => ({
      ...s,
      buffer_minutes: s.buffer_minutes ?? 0,
      deposit_cents: s.deposit_cents ?? 0,
    })),
    availability_overrides: parsed.availability_overrides ?? [],
    staff_members: parsed.staff_members ?? [],
  };
}

export async function getBusySlotsForOrg(
  slug: string,
  fromIso: string,
  toIso: string,
  staffId?: string | null
): Promise<BusySlot[]> {
  if (!isSupabaseConfigured()) {
    return getDemoBusySlots(slug, fromIso, toIso, staffId);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_busy_slots", {
    p_org_slug: slug,
    p_from: fromIso,
    p_to: toIso,
    p_staff_id: staffId || null,
  });

  if (error || !data) {
    return [];
  }

  return data as BusySlot[];
}

export async function getPublicAppointmentByToken(
  token: string
): Promise<PublicAppointmentView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return null;
  }

  if (!isSupabaseConfigured()) {
    return getDemoAppointmentByToken(token);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_appointment_by_token", {
    p_token: token,
  });

  if (error || !data) {
    return null;
  }

  return data as PublicAppointmentView;
}

export interface DashboardData {
  mode: "supabase" | "demo";
  userEmail: string;
  organization: Organization;
  staffMembers: StaffMember[];
  services: Service[];
  availabilityRules: AvailabilityRule[];
  availabilityOverrides: AvailabilityOverride[];
  appointments: Appointment[];
  appointmentEvents: AppointmentEvent[];
  waitlistEntries: WaitlistEntry[];
  webhooks: OrganizationWebhook[];
  webhookDeliveries: WebhookDelivery[];
  securityAuditLogs: SecurityAuditLog[];
}

export async function getDashboardData(): Promise<DashboardData | null> {
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    return {
      mode: "demo",
      userEmail: process.env.NEXT_PUBLIC_DEMO_EMAIL || "demo@agendaflow.dev",
      organization: {
        ...state.organization,
        theme_config: normalizeThemeConfig(state.organization.theme_config),
        sidebar_config: normalizeSidebarConfig(state.organization.sidebar_config),
      },
      staffMembers: [...(state.staffMembers ?? [])],
      services: state.services,
      availabilityRules: state.availabilityRules,
      availabilityOverrides: [...(state.availabilityOverrides ?? [])].sort((a, b) =>
        a.override_date.localeCompare(b.override_date)
      ),
      appointments: [...state.appointments].sort((a, b) =>
        a.starts_at.localeCompare(b.starts_at)
      ),
      appointmentEvents: [...(state.appointmentEvents ?? [])].slice(0, 30),
      waitlistEntries: [...(state.waitlistEntries ?? [])].sort((a, b) =>
        a.preferred_date.localeCompare(b.preferred_date)
      ),
      webhooks: [...(state.webhooks ?? [])],
      webhookDeliveries: [...(state.webhookDeliveries ?? [])].slice(0, 20),
      securityAuditLogs: [...(state.securityAuditLogs ?? [])].slice(0, 25),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!org) {
    return null;
  }

  const [
    staffRes,
    servicesRes,
    rulesRes,
    overridesRes,
    appointmentsRes,
    eventsRes,
    waitlistRes,
    webhooksRes,
    deliveriesRes,
    securityLogsRes,
  ] = await Promise.all([
    supabase
      .from("staff_members")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("services")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("availability_rules")
      .select("*")
      .eq("organization_id", org.id)
      .order("day_of_week", { ascending: true }),
    supabase
      .from("availability_overrides")
      .select("*")
      .eq("organization_id", org.id)
      .order("override_date", { ascending: true }),
    supabase
      .from("appointments")
      .select("*, services(name, price_cents), staff_members(name)")
      .eq("organization_id", org.id)
      .order("starts_at", { ascending: true }),
    supabase
      .from("appointment_events")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("waitlist_entries")
      .select("*, services(name)")
      .eq("organization_id", org.id)
      .order("preferred_date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("organization_webhooks")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("webhook_deliveries")
      .select("*")
      .eq("organization_id", org.id)
      .order("delivered_at", { ascending: false })
      .limit(20),
    supabase
      .from("security_audit_logs")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const rawRules = (rulesRes.data ?? []) as AvailabilityRule[];
  const fullWeekRules: AvailabilityRule[] = Array.from({ length: 7 }, (_, day) => {
    const existing = rawRules.find((r) => r.day_of_week === day);
    if (existing) {
      return {
        ...existing,
        start_time: existing.start_time.slice(0, 5),
        end_time: existing.end_time.slice(0, 5),
        breaks: Array.isArray(existing.breaks) ? existing.breaks : [],
      };
    }
    return {
      day_of_week: day,
      start_time: "09:00",
      end_time: "18:00",
      enabled: day >= 1 && day <= 5,
      breaks:
        day >= 1 && day <= 5
          ? [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }]
          : [],
    };
  });

  const overrides: AvailabilityOverride[] = (overridesRes.data ?? []).map((ov) => ({
    id: ov.id,
    organization_id: ov.organization_id,
    override_date: String(ov.override_date).slice(0, 10),
    is_blocked: Boolean(ov.is_blocked),
    start_time: ov.start_time ? String(ov.start_time).slice(0, 5) : null,
    end_time: ov.end_time ? String(ov.end_time).slice(0, 5) : null,
    reason: ov.reason ?? null,
  }));

  const appointments: Appointment[] = (appointmentsRes.data ?? []).map((row) => {
    const typed = row as Appointment & {
      services?: { name?: string; price_cents?: number } | null;
      staff_members?: { name?: string } | null;
    };
    return {
      id: typed.id,
      cancellation_token: typed.cancellation_token,
      organization_id: typed.organization_id,
      service_id: typed.service_id,
      staff_id: typed.staff_id ?? null,
      staff_name: typed.staff_members?.name ?? null,
      service_name: typed.services?.name ?? "Serviço",
      service_price_cents: typed.services?.price_cents ?? 0,
      customer_name: typed.customer_name,
      customer_email: typed.customer_email,
      customer_phone: typed.customer_phone,
      notes: typed.notes,
      starts_at: typed.starts_at,
      ends_at: typed.ends_at,
      status: typed.status,
      payment_expires_at: typed.payment_expires_at ?? null,
      customer_confirmed_at: typed.customer_confirmed_at ?? null,
      stripe_payment_intent_id: typed.stripe_payment_intent_id ?? null,
      refunded_at: typed.refunded_at ?? null,
      confirmation_email_sent_at: typed.confirmation_email_sent_at ?? null,
      created_at: typed.created_at,
    };
  });

  return {
    mode: "supabase",
    userEmail: user.email ?? "",
    organization: {
      ...(org as Organization),
      theme_config: normalizeThemeConfig((org as Organization).theme_config),
      sidebar_config: normalizeSidebarConfig((org as Organization).sidebar_config),
    },
    staffMembers: (staffRes.data ?? []) as StaffMember[],
    services: ((servicesRes.data ?? []) as Service[]).map((s) => ({
      ...s,
      buffer_minutes: s.buffer_minutes ?? 0,
      deposit_cents: s.deposit_cents ?? 0,
    })),
    availabilityRules: fullWeekRules,
    availabilityOverrides: overrides,
    appointments,
    appointmentEvents: (eventsRes.data ?? []) as AppointmentEvent[],
    waitlistEntries: (waitlistRes.data ?? []).map((row) => {
      const typed = row as WaitlistEntry & { services?: { name?: string } | null };
      return {
        id: typed.id,
        organization_id: typed.organization_id,
        service_id: typed.service_id,
        service_name: typed.services?.name ?? "Serviço",
        preferred_date: String(typed.preferred_date).slice(0, 10),
        customer_name: typed.customer_name,
        customer_email: typed.customer_email,
        customer_phone: typed.customer_phone,
        status: typed.status,
        notified_at: typed.notified_at,
        created_at: typed.created_at,
      };
    }),
    webhooks: (webhooksRes.data ?? []) as OrganizationWebhook[],
    webhookDeliveries: (deliveriesRes.data ?? []) as WebhookDelivery[],
    securityAuditLogs: (securityLogsRes.data ?? []) as SecurityAuditLog[],
  };
}
