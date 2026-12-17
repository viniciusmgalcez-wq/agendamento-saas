export type PlanType = "free" | "pro";
export type BrandAccentColor =
  | "emerald"
  | "blue"
  | "indigo"
  | "violet"
  | "rose"
  | "amber"
  | "slate";
export type BrandBorderRadius = "sharp" | "rounded" | "pill";
export type BrandFontFamily = "inter" | "jakarta" | "ibm" | "merriweather";

export type DashboardTabId =
  | "appointments"
  | "waitlist"
  | "staff"
  | "services"
  | "availability"
  | "overrides"
  | "branding"
  | "webhooks"
  | "history"
  | "share"
  | "lgpd"
  | "settings";

export type SidebarGroupId = "operation" | "catalog" | "customization";

export interface OrganizationSidebarConfig {
  collapsed: boolean;
  collapsedGroups: SidebarGroupId[];
  hiddenItems: DashboardTabId[];
  itemOrder: DashboardTabId[];
  pinnedItems: DashboardTabId[];
}

export interface OrganizationThemeConfig {
  accentColor: BrandAccentColor;
  fontFamily?: BrandFontFamily;
  logoUrl: string;
  coverBannerText: string;
  defaultTheme: "system" | "light" | "dark";
  borderRadius: BrandBorderRadius;
  hidePoweredBy: boolean;
}
export type AppointmentStatus =
  | "pending_payment"
  | "confirmed"
  | "cancelled"
  | "completed";

export interface StaffMember {
  id: string;
  organization_id: string;
  name: string;
  role_title: string | null;
  email: string | null;
  active: boolean;
  created_at?: string;
}

export interface PublicStaffMember {
  id: string;
  name: string;
  role_title: string | null;
}

export interface Organization {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string | null;
  timezone: string;
  plan: PlanType;
  theme_config?: OrganizationThemeConfig;
  sidebar_config?: OrganizationSidebarConfig;
  reminders_enabled?: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  price_cents: number;
  deposit_cents: number;
  active: boolean;
  created_at?: string;
}

export interface AvailabilityBreak {
  label: string;
  /** Format: HH:mm (24h) */
  start_time: string;
  /** Format: HH:mm (24h) */
  end_time: string;
}

export interface AvailabilityRule {
  id?: string;
  organization_id?: string;
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  day_of_week: number;
  /** Format: HH:mm (24h) */
  start_time: string;
  /** Format: HH:mm (24h) */
  end_time: string;
  enabled: boolean;
  breaks?: AvailabilityBreak[];
}

export interface AvailabilityOverride {
  id: string;
  organization_id?: string;
  /** Format: YYYY-MM-DD */
  override_date: string;
  is_blocked: boolean;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
}

export interface Appointment {
  id: string;
  cancellation_token: string;
  organization_id: string;
  service_id: string;
  staff_id?: string | null;
  staff_name?: string | null;
  service_name?: string;
  service_price_cents?: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  notes: string | null;
  /** ISO 8601 UTC string */
  starts_at: string;
  /** ISO 8601 UTC string */
  ends_at: string;
  status: AppointmentStatus;
  payment_expires_at?: string | null;
  customer_confirmed_at?: string | null;
  stripe_payment_intent_id?: string | null;
  refunded_at?: string | null;
  confirmation_email_sent_at?: string | null;
  created_at: string;
}

export interface BusySlot {
  /** ISO 8601 UTC string */
  starts_at: string;
  /** ISO 8601 UTC string */
  ends_at: string;
}

export interface PublicService {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  price_cents: number;
  deposit_cents: number;
}

export interface PublicOrganization {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  timezone: string;
  theme_config?: OrganizationThemeConfig;
  services: PublicService[];
  availability_rules: AvailabilityRule[];
  availability_overrides: AvailabilityOverride[];
  staff_members: PublicStaffMember[];
}

export interface PublicAppointmentView {
  id: string;
  cancellation_token: string;
  customer_name: string;
  customer_email: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  notes: string | null;
  customer_confirmed_at?: string | null;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  organization_name: string;
  organization_slug: string;
  organization_timezone: string;
}

export type AppointmentEventType =
  | "created"
  | "rescheduled"
  | "cancelled"
  | "completed"
  | "anonymized";

export interface AppointmentEvent {
  id: string;
  appointment_id: string;
  organization_id: string;
  event_type: AppointmentEventType;
  actor: "customer" | "owner" | "system";
  metadata: Record<string, unknown>;
  created_at: string;
}

export type WaitlistStatus = "waiting" | "notified" | "booked" | "cancelled";

export interface WaitlistEntry {
  id: string;
  organization_id: string;
  service_id: string;
  service_name?: string;
  /** Format: YYYY-MM-DD */
  preferred_date: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  status: WaitlistStatus;
  notified_at: string | null;
  created_at: string;
}

export type WebhookEventType =
  | "appointment.created"
  | "appointment.rescheduled"
  | "appointment.cancelled"
  | "appointment.confirmed"
  | "webhook.test";

export interface OrganizationWebhook {
  id: string;
  organization_id: string;
  url: string;
  secret: string;
  events: string[];
  active: boolean;
  created_at: string;
}

export interface WebhookDelivery {
  id: string;
  webhook_id: string;
  organization_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  response_status: number | null;
  response_body: string | null;
  success: boolean;
  delivered_at: string;
}

export type SecurityAuditCategory =
  | "auth"
  | "access_control"
  | "data_privacy"
  | "webhook"
  | "configuration";

export type SecurityAuditSeverity = "info" | "warning" | "critical";

export interface SecurityAuditLog {
  id: string;
  organization_id: string | null;
  user_id: string | null;
  event_category: SecurityAuditCategory;
  action: string;
  severity: SecurityAuditSeverity;
  ip_hash: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
