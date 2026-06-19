import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashIp } from "@/lib/limits";
import { createServiceClient } from "@/lib/supabase";

const Schema = z.object({
  email: z.string().email().max(254),
  source: z.string().max(50).optional(),
  website: z.string().max(0).optional(), // honeypot
});

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
  }

  const { email, source, website } = parsed.data;

  // Honeypot — silent success for bots
  if (website && website.length > 0) {
    return NextResponse.json({ ok: true, remaining: 8 });
  }

  const ip = getClientIp(req);
  const ipHash = hashIp(ip);

  const db = createServiceClient();

  // Upsert lead — if email already exists, update ip_hash and source
  const { error } = await db.from("leads").upsert(
    { email, ip_hash: ipHash, source: source ?? "inline_modal" },
    { onConflict: "email" }
  );

  if (error) {
    console.error("Failed to upsert lead:", error.message);
    // Don't block the user — return success anyway
  }

  return NextResponse.json({ ok: true, remaining: 8 });
}
