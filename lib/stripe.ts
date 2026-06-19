import Stripe from "stripe";

let instance: Stripe | null = null;

export function getStripe(): Stripe {
  if (!instance) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("Missing STRIPE_SECRET_KEY");
    instance = new Stripe(key, { apiVersion: "2025-02-24.acacia" });
  }
  return instance;
}

export const PLANS = {
  pass_12: {
    name: "Translation Pass",
    description: "20 translations, never expire",
    price: 1200, // cents
    priceId: () => process.env.STRIPE_PASS12_PRICE_ID!,
    mode: "payment" as const,
  },
  sub_29: {
    name: "Pro Subscription",
    description: "100 translations/day",
    price: 2900, // cents
    priceId: () => process.env.STRIPE_SUB29_PRICE_ID!,
    mode: "subscription" as const,
  },
} as const;

export type PlanKey = keyof typeof PLANS;
