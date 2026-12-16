import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBookingReminderEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

interface ClaimedReminder {
  id: string;
  cancellation_token: string;
  customer_name: string;
  customer_email: string;
  starts_at: string;
  service_name: string;
  organization_name: string;
  organization_timezone: string;
}

/**
 * Vercel Cron endpoint for idempotent 24h appointment reminders.
 * Uses PostgreSQL `claim_due_reminders` (FOR UPDATE SKIP LOCKED) so concurrent
 * executions never send duplicate emails.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      mode: "demo",
      claimed: 0,
      sent: 0,
    });
  }

  const admin = createAdminClient();

  // Release expired pending_payment holds and purge expired PII per LGPD Art. 15/16 (365 days)
  const [{ data: releasedHolds }, { data: purgedPii }] = await Promise.all([
    admin.rpc("release_expired_payment_holds"),
    admin.rpc("purge_expired_pii", { p_retention_days: 365 }),
  ]);

  const { data, error } = await admin.rpc("claim_due_reminders", {
    p_window_hours: 24,
    p_limit: 50,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 500 }
    );
  }

  const reminders = (data ?? []) as ClaimedReminder[];
  let sentCount = 0;

  for (const item of reminders) {
    const res = await sendBookingReminderEmail({
      to: item.customer_email,
      customerName: item.customer_name,
      organizationName: item.organization_name,
      serviceName: item.service_name,
      startsAtUtc: item.starts_at,
      timezone: item.organization_timezone,
      cancellationToken: item.cancellation_token,
    });
    if (res.sent || res.skipped) {
      sentCount++;
    }
  }

  return NextResponse.json({
    ok: true,
    releasedHolds: Number(releasedHolds ?? 0),
    purgedPii: Number(purgedPii ?? 0),
    claimed: reminders.length,
    processed: sentCount,
  });
}
