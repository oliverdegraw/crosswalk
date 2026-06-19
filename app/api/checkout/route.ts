import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStripe, PLANS, PlanKey } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase";

const Schema = z.object({
  plan: z.enum(["pass_12", "sub_29"]),
});

export async function POST(req: NextRequest) {
  // Parse body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  const { plan } = parsed.data;

  // Require auth
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const token = authHeader.slice(7);
  const db = createServiceClient();
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  }

  // Block if price IDs not configured
  const planConfig = PLANS[plan as PlanKey];
  const priceId = planConfig.priceId();
  if (!priceId) {
    return NextResponse.json({ error: "Payment not yet configured" }, { status: 503 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: planConfig.mode,
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: user.id,
    customer_email: user.email,
    success_url: `${appUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/pricing`,
    metadata: { plan, user_id: user.id },
    ...(planConfig.mode === "subscription"
      ? {
          subscription_data: {
            metadata: { plan, user_id: user.id },
          },
        }
      : {}),
  });

  return NextResponse.json({ url: session.url });
}
