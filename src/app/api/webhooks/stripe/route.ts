import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { sendBookingConfirmationEmail } from "@/lib/email";

export async function POST(request: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook not configured" },
      { status: 503 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  const rawBody = await request.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ received: true, mode: "demo" });
  }

  const supabase = createAdminClient();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;

      // Case A: Upfront deposit payment for a pending_payment appointment hold
      if (
        session.metadata?.type === "appointment_deposit" &&
        session.metadata.appointment_id
      ) {
        // session.payment_intent may arrive as a string (default) or an
        // expanded object — normalize to the raw id string or null.
        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : null;

        // The .eq("status", "pending_payment") guard makes this transition
        // idempotent: on webhook re-delivery the appointment is already
        // confirmed, so the update matches 0 rows. Only the delivery that
        // actually performs the pending_payment -> confirmed transition
        // (i.e. receives the updated row back via .select()) sends the
        // confirmation email — at most once per appointment (RNF-02).
        const { data: confirmedRows } = await supabase
          .from("appointments")
          .update({
            status: "confirmed",
            payment_expires_at: null,
            stripe_checkout_session_id: session.id,
            stripe_payment_intent_id: paymentIntentId,
          })
          .eq("id", session.metadata.appointment_id)
          .eq("status", "pending_payment")
          .select(
            "id, customer_email, customer_name, starts_at, cancellation_token, service_name, confirmation_email_sent_at, organizations(name, timezone)"
          );

        const appointment = (
          Array.isArray(confirmedRows) ? confirmedRows[0] : null
        ) as
          | {
              id: string;
              customer_email: string;
              customer_name: string;
              starts_at: string;
              cancellation_token: string;
              service_name: string | null;
              confirmation_email_sent_at: string | null;
              organizations: { name: string; timezone: string } | null;
            }
          | null
          | undefined;

        if (appointment && !appointment.confirmation_email_sent_at) {
          // Confirmation email must never break the webhook (RNF-05):
          // any failure is logged and the webhook still answers 200.
          try {
            await sendBookingConfirmationEmail({
              to: appointment.customer_email,
              customerName: appointment.customer_name,
              organizationName: appointment.organizations?.name ?? "",
              serviceName: appointment.service_name ?? "Serviço",
              startsAtUtc: appointment.starts_at,
              timezone: appointment.organizations?.timezone ?? "UTC",
              cancellationToken: appointment.cancellation_token,
            });

            await supabase
              .from("appointments")
              .update({ confirmation_email_sent_at: new Date().toISOString() })
              .eq("id", appointment.id);
          } catch (emailErr) {
            console.error(
              "[Stripe webhook] Confirmation email failed:",
              emailErr
            );
          }
        }
        break;
      }

      // Case B: Organization SaaS Pro subscription upgrade
      const orgId = session.metadata?.organization_id;
      if (orgId) {
        await supabase
          .from("organizations")
          .update({
            plan: "pro",
            stripe_customer_id:
              typeof session.customer === "string" ? session.customer : null,
            stripe_subscription_id:
              typeof session.subscription === "string"
                ? session.subscription
                : null,
          })
          .eq("id", orgId);
      }
      break;
    }

    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (
        session.metadata?.type === "appointment_deposit" &&
        session.metadata.appointment_id
      ) {
        await supabase
          .from("appointments")
          .update({ status: "cancelled" })
          .eq("id", session.metadata.appointment_id)
          .eq("status", "pending_payment");
      }
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      await supabase
        .from("organizations")
        .update({ plan: "free", stripe_subscription_id: null })
        .eq("stripe_subscription_id", subscription.id);
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
