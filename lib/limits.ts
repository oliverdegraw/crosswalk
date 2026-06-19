import { createHash } from "crypto";
import { createServiceClient } from "./supabase";

// ─── Tier daily limits ────────────────────────────────────────────────────
export const TIER_LIMITS = {
  anon: 3,
  lead: 8,          // 3 base + 5 bonus after email capture
  free_account: 10,
  pass_12: 20,      // runs_remaining enforced separately
  sub_29: 100,      // fair-use soft cap
} as const;

// ─── IP hashing ───────────────────────────────────────────────────────────
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "crosswalk-default-salt";
  return createHash("sha256").update(ip + salt).digest("hex");
}

// ─── Count today's runs for a given ip_hash ───────────────────────────────
export async function countTodayRunsByIp(ipHash: string): Promise<number> {
  const db = createServiceClient();
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const { count, error } = await db
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .eq("kind", "translate")
    .gte("created_at", todayStart.toISOString());

  if (error) {
    console.error("DB error counting runs:", error);
    return 0; // fail-open: allow request if DB unavailable
  }
  return count ?? 0;
}

// ─── Count today's runs for an authenticated user ─────────────────────────
export async function countTodayRunsByUser(userId: string): Promise<number> {
  const db = createServiceClient();
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const { count, error } = await db
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", "translate")
    .gte("created_at", todayStart.toISOString());

  if (error) {
    console.error("DB error counting runs (user):", error);
    return 0; // fail-open
  }
  return count ?? 0;
}

// ─── Check if spend alert has paused the service ──────────────────────────
export async function isServicePaused(): Promise<boolean> {
  try {
    const db = createServiceClient();
    const { data } = await db
      .from("system_flags")
      .select("value")
      .eq("key", "paused")
      .maybeSingle();
    return data?.value === "true";
  } catch {
    return false; // If table doesn't exist yet, don't block
  }
}

// ─── Resolve caller tier and enforce limit ────────────────────────────────
export interface LimitResult {
  allowed: boolean;
  remaining: number;
  tier: string;
}

export async function checkLimit(
  ipHash: string,
  userId?: string | null
): Promise<LimitResult> {
  // Check spend pause first
  if (await isServicePaused()) {
    return { allowed: false, remaining: 0, tier: "paused" };
  }

  // Authenticated user — check entitlement
  if (userId) {
    const db = createServiceClient();

    // Check for active paid entitlement
    const { data: ent } = await db
      .from("entitlements")
      .select("plan, status, runs_remaining, expires_at")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (ent) {
      if (ent.plan === "pass_12") {
        const remaining = ent.runs_remaining ?? 0;
        if (
          remaining <= 0 ||
          (ent.expires_at && new Date(ent.expires_at as string) < new Date())
        ) {
          return { allowed: false, remaining: 0, tier: "pass_12_exhausted" };
        }
        return { allowed: true, remaining, tier: "pass_12" };
      }

      if (ent.plan === "sub_29") {
        const used = await countTodayRunsByUser(userId);
        const limit = TIER_LIMITS.sub_29;
        if (used >= limit) return { allowed: false, remaining: 0, tier: "sub_29" };
        return { allowed: true, remaining: limit - used, tier: "sub_29" };
      }
    }

    // Free account
    const used = await countTodayRunsByUser(userId);
    const limit = TIER_LIMITS.free_account;
    if (used >= limit) return { allowed: false, remaining: 0, tier: "free_account" };
    return { allowed: true, remaining: limit - used, tier: "free_account" };
  }

  // Anonymous — check if they've captured an email (lead tier)
  const db = createServiceClient();
  let lead: { id: unknown } | null = null;
  try {
    const { data } = await db
      .from("leads")
      .select("id")
      .eq("ip_hash", ipHash)
      .maybeSingle();
    lead = data;
  } catch {
    lead = null;
  }

  const tier = lead ? "lead" : "anon";
  const limit = lead ? TIER_LIMITS.lead : TIER_LIMITS.anon;
  const used = await countTodayRunsByIp(ipHash);

  if (used >= limit) return { allowed: false, remaining: 0, tier };
  return { allowed: true, remaining: limit - used, tier };
}

// ─── Log a usage event ────────────────────────────────────────────────────
export async function logUsageEvent({
  ipHash,
  userId,
  inputTokens,
  outputTokens,
}: {
  ipHash: string;
  userId?: string | null;
  inputTokens: number;
  outputTokens: number;
}): Promise<void> {
  const db = createServiceClient();
  const { error } = await db.from("usage_events").insert({
    ip_hash: ipHash,
    user_id: userId ?? null,
    kind: "translate",
    input_tokens: inputTokens,
    output_tokens: outputTokens,
  });
  if (error) {
    console.error("Failed to log usage event:", error.message);
  }
}
