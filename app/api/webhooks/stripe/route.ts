import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase";
import type Stripe from "stripe";

// Disable body parsing — Stripe needs the raw body for signature verification
export const config = { api: { bodyParser: false } };

async function getRawBody(req: NextRequest): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  const reader = req.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("Missing STRIPE_WEBHOOK_SECRET");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await getRawBody(req);
  const stripe = getStripe();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const db = createServiceClient();

  try {
    switch (event.type) {
      // ── One-time purchase OR subscription first payment ──────────────────
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id ?? session.metadata?.user_id;
        const plan = session.metadata?.plan as string | undefined;
        const stripeCustomerId = typeof session.customer === "string"
          ? session.customer
          : session.customer?.id ?? null;
        const stripeSubscriptionId = typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id ?? null;

        if (!userId || !plan) {
          console.error("Missing userId or plan in session metadata", session.id);
          break;
        }

        if (plan === "pass_12") {
          await db.from("entitlements").insert({
            user_id: userId,
            plan: "pass_12",
            status: "active",
            runs_remaining: 20,
            stripe_customer_id: stripeCustomerId,
          });
        } else if (plan === "sub_29") {
          // Upsert in case subscription.updated fires first
          await db.from("entitlements").upsert(
            {
              user_id: userId,
              plan: "sub_29",
              status: "active",
              stripe_customer_id: stripeCustomerId,
              stripe_subscription_id: stripeSubscriptionId,
            },
            { onConflict: "stripe_subscription_id" }
          );
        }
        break;
      }

      // ── Subscription cancelled / expired ─────────────────────────────────
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await db
          .from("entitlements")
          .update({ status: "canceled" })
          .eq("stripe_subscription_id", sub.id);
        break;
      }

      // ── Subscription renewed (optional — keeps status active) ─────────────
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const status = sub.status === "active" ? "active" : "canceled";
        await db
          .from("entitlements")
          .update({ status })
          .eq("stripe_subscription_id", sub.id);
        break;
      }

      default:
        // Ignore unhandled events
        break;
    }
  } catch (err) {
    console.error("Error processing webhook event:", event.type, err);
    // Return 200 anyway — Stripe will retry on 5xx, not on 200
  }

  return NextResponse.json({ received: true });
}
