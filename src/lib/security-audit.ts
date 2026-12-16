import { headers } from "next/headers";
import { isSupabaseConfigured } from "@/lib/env";
import { hashIdentifier } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDemoState } from "@/lib/demo-store";
import type { SecurityAuditCategory, SecurityAuditSeverity } from "@/types/database";

export interface LogSecurityEventParams {
  organizationId?: string | null;
  userId?: string | null;
  category: SecurityAuditCategory;
  action: string;
  severity?: SecurityAuditSeverity;
  metadata?: Record<string, unknown>;
}

/**
 * Writes an immutable security audit event (ISO/IEC 27001:2022 Annex A.8.15).
 * Never throws to callers so auth/business flows remain resilient.
 */
export async function logSecurityEvent(
  params: LogSecurityEventParams
): Promise<void> {
  try {
    let ipHash: string | null = null;
    let userAgent: string | null = null;

    try {
      const headerStore = await headers();
      const rawIp =
        headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        headerStore.get("x-real-ip") ||
        "unknown";
      ipHash = await hashIdentifier(rawIp);
      userAgent = (headerStore.get("user-agent") || "").slice(0, 180) || null;
    } catch {
      // Called outside request header scope
    }

    if (!isSupabaseConfigured()) {
      const state = getDemoState();
      state.securityAuditLogs.unshift({
        id: crypto.randomUUID(),
        organization_id: params.organizationId ?? state.organization.id,
        user_id: params.userId ?? state.organization.owner_id,
        event_category: params.category,
        action: params.action,
        severity: params.severity ?? "info",
        ip_hash: ipHash,
        user_agent: userAgent,
        metadata: params.metadata ?? {},
        created_at: new Date().toISOString(),
      });
      return;
    }

    const admin = createAdminClient();
    await admin.from("security_audit_logs").insert({
      organization_id: params.organizationId ?? null,
      user_id: params.userId ?? null,
      event_category: params.category,
      action: params.action,
      severity: params.severity ?? "info",
      ip_hash: ipHash,
      user_agent: userAgent,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error("[ISO 27001 audit log skipped]", err);
  }
}
