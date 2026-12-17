import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { confirmDemoAttendanceByToken } from "@/lib/demo-store";
import { checkRateLimit } from "@/lib/rate-limit";
import { dispatchOrganizationWebhooks } from "@/lib/webhooks";

export const dynamic = "force-dynamic";

/** Simple UUID format check so only sanitized tokens reach the redirect. */
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One-click attendance confirmation (T-06), target of the email CTA.
 * Calls the idempotent `confirm_appointment_attendance` RPC (migration 12) via
 * the admin client and redirects back to the manage-appointment page with
 * ?confirmado=1 (success) or ?confirmado=0 (failure). A non-UUID token is
 * never echoed back: it redirects to /agendamento without a query string.
 *
 * T-10: rate limited per client IP ("booking:confirm:{ip}", 10/min) and,
 * on a successful confirmation, fires the "appointment.confirmed" webhook.
 * The RPC does not return organization_id, so a single admin lookup by the
 * confirmed appointment id resolves it before dispatch (same pattern as
 * booking.ts). Dispatch failures never break the redirect.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;

  if (!UUID_REGEX.test(token)) {
    return NextResponse.redirect(new URL("/agendamento", request.url), 302);
  }

  // Rate limit by client IP (10 confirmation hits per minute)
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`booking:confirm:${clientIp}`, {
    maxRequests: 10,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return NextResponse.redirect(
      new URL(`/agendamento/${token}?confirmado=0`, request.url),
      302
    );
  }

  // Modo Demo (constituição item 6): paridade da confirmação em 1 clique
  // quando o Supabase não está configurado.
  if (!isSupabaseConfigured()) {
    const confirmed = confirmDemoAttendanceByToken(token) !== null;
    return NextResponse.redirect(
      new URL(`/agendamento/${token}?confirmado=${confirmed ? 1 : 0}`, request.url),
      302
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("confirm_appointment_attendance", {
      p_token: token,
    });

    const confirmed = !error && data !== null;

    if (confirmed) {
      // Fire-and-forget webhook: awaited but fully error-tolerant so the
      // redirect is never blocked by a failing integration.
      try {
        const confirmedAppointment = data as {
          id: string;
          customer_confirmed_at?: string | null;
          status?: string;
        };
        const { data: orgRow } = await admin
          .from("appointments")
          .select("organization_id")
          .eq("id", confirmedAppointment.id)
          .maybeSingle();

        if (orgRow?.organization_id) {
          await dispatchOrganizationWebhooks(
            orgRow.organization_id,
            "appointment.confirmed",
            {
              appointment_id: confirmedAppointment.id,
              customer_confirmed_at:
                confirmedAppointment.customer_confirmed_at ?? null,
              status: confirmedAppointment.status ?? "confirmed",
            }
          );
        }
      } catch (whErr) {
        console.error("[Webhook confirm dispatch]", whErr);
      }
    }

    return NextResponse.redirect(
      new URL(`/agendamento/${token}?confirmado=${confirmed ? 1 : 0}`, request.url),
      302
    );
  } catch {
    return NextResponse.redirect(
      new URL(`/agendamento/${token}?confirmado=0`, request.url),
      302
    );
  }
}
