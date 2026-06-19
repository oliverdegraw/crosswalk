import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  anthropic,
  MODEL,
  MAX_TOKENS,
  SYSTEM_PROMPT,
  buildUserMessage,
  parseModelJSON,
} from "@/lib/anthropic";
import { hashIp, checkLimit, logUsageEvent } from "@/lib/limits";
import { createServiceClient } from "@/lib/supabase";
import { PostHogClient } from "@/lib/posthog";

// ─── Request schema ───────────────────────────────────────────────────────
const RequestSchema = z.object({
  bullets: z
    .array(z.string().max(350))
    .min(1)
    .max(8),
  role: z.string().min(1).max(80),
  sector: z.enum(["Commercial", "Defense contractor", "Federal civilian"]),
  context: z.string().max(120).optional(),
  jobDescription: z.string().max(6000).optional(),
  // Honeypot field — must be absent/empty
  website: z.string().max(0).optional(),
});

// ─── IP extraction ────────────────────────────────────────────────────────
function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

// ─── Handler ──────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  // Parse + validate body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON", code: "bad_request" }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", code: "validation_error", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Honeypot check (basic bot friction)
  if (data.website && data.website.length > 0) {
    // Silently pretend it worked
    return NextResponse.json({ error: "Service unavailable", code: "bot_detected" }, { status: 503 });
  }

  // Get caller identity
  const ip = getClientIp(req);
  const ipHash = hashIp(ip);

  // Resolve authenticated user if present
  let userId: string | null = null;
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    try {
      const db = createServiceClient();
      const { data: user } = await db.auth.getUser(token);
      userId = user.user?.id ?? null;
    } catch {
      // Not authenticated — continue as anon
    }
  }

  // Enforce usage limit
  const limit = await checkLimit(ipHash, userId);
  if (!limit.allowed) {
    if (limit.tier === "paused") {
      return NextResponse.json(
        {
          error:
            "Crosswalk is temporarily offline due to high demand. Check back in a few hours.",
          code: "service_paused",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error:
          "You've used your free translations for today. Create a free account to get more, or upgrade for unlimited access.",
        code: "rate_limited",
        tier: limit.tier,
      },
      { status: 429 }
    );
  }

  // PostHog — run started
  const posthog = PostHogClient();
  const distinctId = userId ?? ipHash;
  posthog?.capture({
    distinctId,
    event: "demo_run_started",
    properties: {
      sector: data.sector,
      bullet_count: data.bullets.length,
      tailored: !!data.jobDescription,
    },
  });

  // Call model
  let rawText: string;
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(data) }],
    });

    const textBlock = message.content.find((b: { type: string }) => b.type === "text");
    rawText = textBlock?.type === "text" ? textBlock.text : "";
    inputTokens = message.usage.input_tokens;
    outputTokens = message.usage.output_tokens;
  } catch (err) {
    console.error("Anthropic API error:", err);
    return NextResponse.json(
      { error: "Translation service unavailable. Please try again.", code: "model_error" },
      { status: 502 }
    );
  }

  // Parse response
  let result;
  try {
    result = parseModelJSON(rawText);
    result.tailored = !!data.jobDescription;
  } catch (err) {
    console.error("JSON parse error:", err, "raw:", rawText.slice(0, 200));
    return NextResponse.json(
      { error: "Failed to parse translation. Please try again.", code: "parse_error" },
      { status: 502 }
    );
  }

  // Log usage (non-blocking)
  logUsageEvent({ ipHash, userId, inputTokens, outputTokens }).catch(console.error);

  // Save translation if authenticated (non-blocking)
  if (userId) {
    const db = createServiceClient();
    db.from("translations")
      .insert({
        user_id: userId,
        input: data,
        output: result,
      })
      .then(({ error }) => {
        if (error) console.error("Failed to save translation:", error.message);
      });
  }

  // PostHog — run completed
  posthog?.capture({
    distinctId,
    event: "demo_run_completed",
    properties: {
      sector: data.sector,
      bullet_count: data.bullets.length,
      tailored: result.tailored,
    },
  });
  await posthog?.shutdown();

  // Decrement pass_12 runs_remaining if applicable
  if (userId && limit.tier === "pass_12") {
    const db = createServiceClient();
    db.from("entitlements")
      .select("id, runs_remaining")
      .eq("user_id", userId)
      .eq("plan", "pass_12")
      .eq("status", "active")
      .limit(1)
      .maybeSingle()
      .then(({ data: ent }) => {
        if (ent) {
          const newCount = (ent.runs_remaining ?? 1) - 1;
          db.from("entitlements")
            .update({
              runs_remaining: newCount,
              status: newCount <= 0 ? "expired" : "active",
            })
            .eq("id", ent.id)
            .then(({ error }) => {
              if (error) console.error("Failed to decrement runs:", error.message);
            });
        }
      });
  }

  return NextResponse.json({ ...result, remaining: Math.max(0, limit.remaining - 1) });
}
