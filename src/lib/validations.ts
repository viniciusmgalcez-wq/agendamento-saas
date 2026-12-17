import { z } from "zod";
import { isSafeWebhookUrl } from "@/lib/security";
import {
  DASHBOARD_TAB_IDS,
  MAX_PINNED_ITEMS,
  SIDEBAR_GROUP_IDS,
} from "@/lib/sidebar";

export const createBookingSchema = z.object({
  orgSlug: z.string().min(2).max(100),
  serviceId: z
    .string()
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      "Serviço inválido"
    ),
  staffId: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    .optional()
    .or(z.literal("")),
  startsAtUtc: z.string().datetime({ message: "Horário inválido" }),
  customerName: z
    .string()
    .trim()
    .min(2, "Informe seu nome completo")
    .max(120, "Nome muito longo"),
  customerEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido")
    .max(160),
  customerPhone: z
    .string()
    .trim()
    .max(30, "Telefone muito longo")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .trim()
    .max(500, "Observação deve ter no máximo 500 caracteres")
    .optional()
    .or(z.literal("")),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nome do serviço deve ter ao menos 2 caracteres")
    .max(100),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(10, "Duração mínima de 10 minutos")
    .max(480, "Duração máxima de 480 minutos"),
  bufferMinutes: z.coerce
    .number()
    .int()
    .min(0, "Buffer não pode ser negativo")
    .max(120, "Buffer máximo de 120 minutos")
    .default(0),
  priceCents: z.coerce
    .number()
    .int()
    .min(0, "Preço não pode ser negativo"),
  depositCents: z.coerce
    .number()
    .int()
    .min(0, "Sinal não pode ser negativo")
    .default(0),
});

export type ServiceInput = z.infer<typeof serviceSchema>;

export const availabilityBreakSchema = z
  .object({
    label: z.string().trim().min(1, "Informe o nome do intervalo").max(40),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, "Formato HH:mm"),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, "Formato HH:mm"),
  })
  .refine((data) => data.end_time > data.start_time, {
    message: "Término do intervalo deve ser maior que o início",
    path: ["end_time"],
  });

export const availabilityRuleSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, "Formato HH:mm"),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, "Formato HH:mm"),
    enabled: z.boolean(),
    breaks: z.array(availabilityBreakSchema).max(6).default([]),
  })
  .refine((data) => !data.enabled || data.end_time > data.start_time, {
    message: "Horário de término deve ser maior que o de início",
    path: ["end_time"],
  })
  .refine(
    (data) =>
      !data.enabled ||
      data.breaks.every(
        (b) => b.start_time >= data.start_time && b.end_time <= data.end_time
      ),
    {
      message: "Todos os intervalos devem estar dentro do horário de expediente",
      path: ["breaks"],
    }
  );

export const updateAvailabilitySchema = z.object({
  rules: z.array(availabilityRuleSchema).length(7),
});

export const availabilityOverrideSchema = z
  .object({
    overrideDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
    isBlocked: z.boolean(),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    reason: z.string().trim().max(140).optional().or(z.literal("")),
  })
  .refine(
    (data) =>
      data.isBlocked ||
      (Boolean(data.startTime) &&
        Boolean(data.endTime) &&
        data.endTime! > data.startTime!),
    {
      message: "Para horário especial, informe início e término válidos.",
      path: ["endTime"],
    }
  );

export type AvailabilityOverrideInput = z.infer<typeof availabilityOverrideSchema>;

export const organizationSettingsSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug deve conter apenas letras minúsculas, números e hífens"
    ),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  timezone: z.string().min(2).max(64),
  reminders_enabled: z.boolean().optional().default(true),
});

export const loginSchema = z.object({
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(6, "Senha deve ter ao menos 6 caracteres"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, "Nome do negócio deve ter ao menos 2 caracteres")
    .max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug deve conter apenas letras minúsculas, números e hífens"
    ),
  timezone: z.string().min(2).max(64),
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(6, "Senha deve ter ao menos 6 caracteres"),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const waitlistSchema = z.object({
  orgSlug: z.string().min(2).max(100),
  serviceId: z
    .string()
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      "Serviço inválido"
    ),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
  customerName: z.string().trim().min(2, "Informe seu nome completo").max(120),
  customerEmail: z.string().trim().email("Informe um e-mail válido").max(160),
  customerPhone: z.string().trim().max(30).optional().or(z.literal("")),
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;

export const webhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Informe uma URL válida (https://...)")
    .superRefine((u, ctx) => {
      const check = isSafeWebhookUrl(u);
      if (!check.safe) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.reason ?? "URL bloqueada pela política de segurança.",
        });
      }
    }),
  events: z
    .array(
      z.enum([
        "appointment.created",
        "appointment.rescheduled",
        "appointment.cancelled",
        "appointment.confirmed",
      ])
    )
    .min(1, "Selecione pelo menos um evento"),
});

export type WebhookInput = z.infer<typeof webhookSchema>;

export const staffSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(100),
  roleTitle: z.string().trim().max(80).optional().or(z.literal("")),
  email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")),
});

export type StaffInput = z.infer<typeof staffSchema>;

export const brandingSchema = z.object({
  accentColor: z.enum([
    "emerald",
    "blue",
    "indigo",
    "violet",
    "rose",
    "amber",
    "slate",
  ]),
  fontFamily: z.enum(["inter", "jakarta", "ibm", "merriweather"]).default("inter"),
  logoUrl: z
    .string()
    .trim()
    .max(300, "URL da logo muito longa")
    .refine(
      (u) => u === "" || /^https:\/\/.+/i.test(u),
      "A logo deve ser uma URL HTTPS válida (https://...)"
    )
    .default(""),
  coverBannerText: z
    .string()
    .trim()
    .max(160, "Banner deve ter no máximo 160 caracteres")
    .default(""),
  defaultTheme: z.enum(["system", "light", "dark"]).default("system"),
  borderRadius: z.enum(["sharp", "rounded", "pill"]).default("rounded"),
  hidePoweredBy: z.boolean().default(false),
});

export type BrandingInput = z.infer<typeof brandingSchema>;

const dashboardTabEnum = z.enum(DASHBOARD_TAB_IDS);
const sidebarGroupEnum = z.enum(SIDEBAR_GROUP_IDS);

export const sidebarConfigSchema = z.object({
  collapsed: z.boolean().default(false),
  collapsedGroups: z.array(sidebarGroupEnum).max(SIDEBAR_GROUP_IDS.length).default([]),
  hiddenItems: z.array(dashboardTabEnum).max(DASHBOARD_TAB_IDS.length).default([]),
  itemOrder: z.array(dashboardTabEnum).max(DASHBOARD_TAB_IDS.length).default([]),
  pinnedItems: z.array(dashboardTabEnum).max(MAX_PINNED_ITEMS).default([]),
});

export type SidebarConfigInput = z.infer<typeof sidebarConfigSchema>;

export const deleteAccountSchema = z.object({
  confirmationText: z
    .string()
    .trim()
    .refine((val) => val.toUpperCase() === "EXCLUIR", {
      message: 'Digite "EXCLUIR" para confirmar a exclusão da conta.',
    }),
  acknowledgePermanent: z.literal(true, {
    error: "Confirme que entende que a exclusão é permanente.",
  }),
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
