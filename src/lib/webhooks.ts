import crypto from "crypto";
import { isSupabaseConfigured } from "@/lib/env";
import { isSafeWebhookUrl } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDemoState } from "@/lib/demo-store";
import type { OrganizationWebhook, WebhookEventType } from "@/types/database";

/**
 * Generates a cryptographically strong webhook signing secret (whsec_...).
 */
export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("hex")}`;
}

/**
 * Computes Stripe-style HMAC-SHA256 signature header:
 *   t=<unix_seconds>,v1=<hex_hmac_sha256(timestamp + "." + rawPayload)>
 */
export function signWebhookPayload(
  rawPayload: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): string {
  const signedContent = `${timestampSeconds}.${rawPayload}`;
  const digest = crypto
    .createHmac("sha256", secret)
    .update(signedContent, "utf8")
    .digest("hex");
  return `t=${timestampSeconds},v1=${digest}`;
}

/**
 * Verifies an incoming X-AgendaFlow-Signature header in constant time
 * and enforces replay tolerance (default 5 minutes).
 */
export function verifyWebhookSignature(
  rawPayload: string,
  signatureHeader: string,
  secret: string,
  {
    toleranceSeconds = 300,
    nowSeconds = Math.floor(Date.now() / 1000),
  }: { toleranceSeconds?: number; nowSeconds?: number } = {}
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, v] = kv.trim().split("=");
      return [k, v];
    })
  );

  const ts = Number(parts.t);
  const v1 = parts.v1;

  if (!Number.isFinite(ts) || !v1) {
    return false;
  }

  if (Math.abs(nowSeconds - ts) > toleranceSeconds) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${rawPayload}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const receivedBuf = Buffer.from(v1, "hex");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

async function deliverSingleWebhook(
  webhook: OrganizationWebhook,
  eventType: WebhookEventType,
  data: Record<string, unknown>
): Promise<{
  success: boolean;
  responseStatus: number | null;
  responseBody: string;
}> {
  const urlCheck = isSafeWebhookUrl(webhook.url);
  if (!urlCheck.safe) {
    return {
      success: false,
      responseStatus: null,
      responseBody: urlCheck.reason ?? "Blocked by SSRF policy",
    };
  }

  const envelope = {
    id: crypto.randomUUID(),
    event: eventType,
    created_at: new Date().toISOString(),
    data,
  };
  const rawBody = JSON.stringify(envelope);
  const signature = signWebhookPayload(rawBody, webhook.secret);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  let responseStatus: number | null = null;
  let responseBody = "";
  let success = false;

  try {
    const res = await fetch(webhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "AgendaFlow-Webhooks/1.0",
        "X-AgendaFlow-Event": eventType,
        "X-AgendaFlow-Signature": signature,
      },
      body: rawBody,
      signal: controller.signal,
    });
    responseStatus = res.status;
    responseBody = (await res.text()).slice(0, 500);
    success = res.ok;
  } catch (err) {
    responseBody =
      err instanceof Error ? err.message.slice(0, 500) : "Network error";
  } finally {
    clearTimeout(timeout);
  }

  // Persist delivery log
  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    state.webhookDeliveries.unshift({
      id: crypto.randomUUID(),
      webhook_id: webhook.id,
      organization_id: webhook.organization_id,
      event_type: eventType,
      payload: envelope,
      response_status: responseStatus,
      response_body: responseBody,
      success,
      delivered_at: new Date().toISOString(),
    });
  } else {
    try {
      const admin = createAdminClient();
      await admin.from("webhook_deliveries").insert({
        webhook_id: webhook.id,
        organization_id: webhook.organization_id,
        event_type: eventType,
        payload: envelope,
        response_status: responseStatus,
        response_body: responseBody,
        success,
      });
    } catch (logErr) {
      console.error("[Webhook log error]", logErr);
    }
  }

  return { success, responseStatus, responseBody };
}

/**
 * Dispatches an event to all active webhooks subscribed to `eventType`
 * for a given organization. Non-blocking safe: never throws to callers.
 */
export async function dispatchOrganizationWebhooks(
  organizationId: string,
  eventType: WebhookEventType,
  data: Record<string, unknown>
): Promise<void> {
  try {
    let targets: OrganizationWebhook[] = [];

    if (!isSupabaseConfigured()) {
      const state = getDemoState();
      targets = state.webhooks.filter(
        (w) =>
          w.organization_id === organizationId &&
          w.active &&
          (eventType === "webhook.test" || w.events.includes(eventType))
      );
    } else {
      const admin = createAdminClient();
      const { data: rows } = await admin
        .from("organization_webhooks")
        .select("*")
        .eq("organization_id", organizationId)
        .eq("active", true);

      targets = ((rows ?? []) as OrganizationWebhook[]).filter(
        (w) => eventType === "webhook.test" || w.events.includes(eventType)
      );
    }

    if (targets.length === 0) return;

    await Promise.allSettled(
      targets.map((webhook) => deliverSingleWebhook(webhook, eventType, data))
    );
  } catch (err) {
    console.error("[Webhook dispatch failed]", err);
  }
}

export async function testSingleWebhookDelivery(
  webhook: OrganizationWebhook
): Promise<{
  success: boolean;
  responseStatus: number | null;
  responseBody: string;
}> {
  return deliverSingleWebhook(webhook, "webhook.test", {
    message: "Evento de teste enviado pelo AgendaFlow",
    organization_id: webhook.organization_id,
  });
}
