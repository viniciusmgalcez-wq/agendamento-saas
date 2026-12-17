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
 * Vercel Cron endpoint for idempotent appointment reminders (24h and 2h windows).
 * Uses PostgreSQL `claim_due_reminders` (FOR UPDATE SKIP LOCKED) so concurrent
 * executions never send duplicate emails. A failing email does not abort the
 * remaining sends (RNF-06): errors are logged and counted per item.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    // Fail-open sem segredo é uma configuração perigosa em produção: qualquer
    // um poderia disparar o envio em massa. Alerta alto para correção imediata.
    console.error(
      "[cron/reminders] CRON_SECRET ausente em produção — endpoint exposto sem autenticação. Configure a variável de ambiente imediatamente."
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      mode: "demo",
      claimed: 0,
      sent: 0,
      failed: 0,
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

  const claimed = (data ?? {}) as {
    h24?: ClaimedReminder[] | null;
    h2?: ClaimedReminder[] | null;
  };

  // Both windows (24h and 2h) with the same per-item shape.
  const reminders = [
    ...(claimed.h24 ?? []),
    ...(claimed.h2 ?? []),
  ];
  let sentCount = 0;
  let failedCount = 0;

  // Per-item error tolerance (RNF-06): one failing email must not stop the others.
  for (const item of reminders) {
    try {
      if (await sendReminder(item)) {
        sentCount++;
      }
    } catch (err) {
      failedCount++;
      console.error(
        `[cron/reminders] failed to send reminder for appointment ${item.id}:`,
        err
      );
    }
  }

  return NextResponse.json({
    ok: true,
    mode: "supabase",
    releasedHolds: Number(releasedHolds ?? 0),
    purgedPii: Number(purgedPii ?? 0),
    claimed: reminders.length,
    sent: sentCount,
    failed: failedCount,
  });
}

async function sendReminder(item: ClaimedReminder): Promise<boolean> {
  const res = await sendBookingReminderEmail({
    to: item.customer_email,
    customerName: item.customer_name,
    organizationName: item.organization_name,
    serviceName: item.service_name,
    startsAtUtc: item.starts_at,
    timezone: item.organization_timezone,
    cancellationToken: item.cancellation_token,
  });
  return Boolean(res.sent || res.skipped);
}
