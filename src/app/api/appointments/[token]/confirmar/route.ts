import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;

  if (!UUID_REGEX.test(token)) {
    return NextResponse.redirect(new URL("/agendamento", request.url), 302);
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("confirm_appointment_attendance", {
      p_token: token,
    });

    const confirmed = !error && data !== null;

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
