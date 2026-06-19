import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";

// claude-sonnet-4-6 pricing (per million tokens, as of 2025)
const COST_PER_M_INPUT = 3.0;   // $3.00
const COST_PER_M_OUTPUT = 15.0; // $15.00

// Daily spend limit — pause if we exceed this
const DAILY_SPEND_LIMIT_USD = parseFloat(
  process.env.DAILY_SPEND_LIMIT_USD ?? "50"
);

export async function GET(req: NextRequest) {
  // Verify cron secret so this can't be called by random actors
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceClient();

  // Sum tokens for today (UTC)
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const { data, error } = await db
    .from("usage_events")
    .select("input_tokens, output_tokens")
    .gte("created_at", todayStart.toISOString());

  if (error) {
    console.error("Failed to query usage_events:", error.message);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  const rows = data ?? [];
  const totalInputTokens = rows.reduce((s, r) => s + (r.input_tokens ?? 0), 0);
  const totalOutputTokens = rows.reduce((s, r) => s + (r.output_tokens ?? 0), 0);

  const estimatedCostUsd =
    (totalInputTokens / 1_000_000) * COST_PER_M_INPUT +
    (totalOutputTokens / 1_000_000) * COST_PER_M_OUTPUT;

  const shouldPause = estimatedCostUsd >= DAILY_SPEND_LIMIT_USD;

  // Update the paused flag
  const { error: flagError } = await db
    .from("system_flags")
    .upsert(
      {
        key: "paused",
        value: shouldPause ? "true" : "false",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

  if (flagError) {
    console.error("Failed to update system_flags:", flagError.message);
  }

  const result = {
    date: todayStart.toISOString().slice(0, 10),
    runs: rows.length,
    totalInputTokens,
    totalOutputTokens,
    estimatedCostUsd: parseFloat(estimatedCostUsd.toFixed(4)),
    limitUsd: DAILY_SPEND_LIMIT_USD,
    paused: shouldPause,
  };

  console.log("Spend check:", result);
  return NextResponse.json(result);
}
