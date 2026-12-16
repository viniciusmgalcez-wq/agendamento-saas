import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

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
        await supabase
          .from("appointments")
          .update({
            status: "confirmed",
            payment_expires_at: null,
            stripe_checkout_session_id: session.id,
          })
          .eq("id", session.metadata.appointment_id)
          .eq("status", "pending_payment");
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
