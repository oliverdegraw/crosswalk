"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

type PlanKey = "pass_12" | "sub_29";

interface TierRow {
  tier: string;
  daily: string;
  price: string;
  cta: string;
  plan?: PlanKey;
  highlight?: boolean;
}

const TIERS: TierRow[] = [
  { tier: "Anonymous", daily: "3 / day", price: "Free", cta: "CURRENT" },
  { tier: "Email unlock", daily: "8 / day", price: "Free", cta: "ENTER EMAIL ON MAIN PAGE" },
  { tier: "Free account", daily: "10 / day", price: "Free", cta: "CREATE ACCOUNT" },
  { tier: "Translation Pass", daily: "20 runs (lifetime)", price: "$12 one-time", cta: "GET THE PASS", plan: "pass_12", highlight: true },
  { tier: "Pro", daily: "100 / day", price: "$29 / month", cta: "SUBSCRIBE", plan: "sub_29" },
];

const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  fontSize: "0.6rem",
  letterSpacing: "0.1em",
  textTransform: "uppercase" as const,
};

export default function PricingPage() {
  const [loading, setLoading] = useState<PlanKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout(plan: PlanKey) {
    setError(null);
    setLoading(plan);
    try {
      const sb = getSupabaseBrowser();
      const { data: { session } } = await sb.auth.getSession();
      if (!session) {
        // Redirect home; user will see the auth modal
        window.location.href = "/?auth=1";
        return;
      }

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json() as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? "Checkout failed. Please try again.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <main style={{ maxWidth: "860px", margin: "0 auto", padding: "2.5rem 1.25rem 4rem", width: "100%" }}>
      {/* Header */}
      <div style={{ marginBottom: "2.5rem" }}>
        <div style={{ ...mono, color: "var(--ink-soft)", marginBottom: "0.375rem" }}>
          FORM DD-XWLK-P // PRICING & ACCESS TIERS
        </div>
        <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.01em", margin: "0 0 0.5rem" }}>
          Choose your clearance level.
        </h1>
        <p style={{ fontSize: "0.9rem", color: "var(--ink-soft)", lineHeight: 1.65, maxWidth: "560px", margin: 0 }}>
          Start free. Upgrade when you need more firepower.
          All paid plans come with saved translation history.
        </p>
      </div>

      {/* Tier cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", marginBottom: "2rem" }}>
        {TIERS.map((row) => (
          <div
            key={row.tier}
            style={{
              border: row.highlight ? "2px solid var(--stamp-red)" : "1px solid var(--line)",
              borderRadius: "2px",
              background: "var(--panel)",
              padding: "1.25rem 1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              position: "relative",
            }}
          >
            {row.highlight && (
              <div style={{
                position: "absolute",
                top: "-1px",
                left: "50%",
                transform: "translateX(-50%)",
                background: "var(--stamp-red)",
                color: "#fff",
                ...mono,
                fontSize: "0.55rem",
                padding: "0.1rem 0.6rem",
                borderRadius: "0 0 2px 2px",
              }}>
                MOST POPULAR
              </div>
            )}

            <div style={{ ...mono, color: "var(--ink-soft)", fontSize: "0.55rem" }}>
              CLEARANCE LEVEL
            </div>
            <div style={{ fontWeight: 700, fontSize: "0.95rem", lineHeight: 1.2 }}>
              {row.tier}
            </div>

            <div style={{ borderTop: "1px dashed var(--line)", paddingTop: "0.5rem", marginTop: "0.25rem" }}>
              <div style={{ ...mono, color: "var(--ink-soft)", fontSize: "0.55rem", marginBottom: "0.2rem" }}>
                ALLOCATION
              </div>
              <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{row.daily}</div>
            </div>

            <div>
              <div style={{ ...mono, color: "var(--ink-soft)", fontSize: "0.55rem", marginBottom: "0.2rem" }}>
                COST
              </div>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: row.plan ? "var(--stamp-red)" : "inherit" }}>
                {row.price}
              </div>
            </div>

            <div style={{ marginTop: "auto", paddingTop: "0.75rem" }}>
              {row.plan ? (
                <button
                  onClick={() => handleCheckout(row.plan!)}
                  disabled={loading === row.plan}
                  style={{
                    width: "100%",
                    padding: "0.625rem",
                    background: row.highlight ? "var(--stamp-red)" : "transparent",
                    color: row.highlight ? "#fff" : "var(--ink)",
                    border: row.highlight ? "none" : "1px solid var(--line)",
                    borderRadius: "2px",
                    cursor: loading === row.plan ? "wait" : "pointer",
                    ...mono,
                    fontSize: "0.65rem",
                    opacity: loading === row.plan ? 0.7 : 1,
                  }}
                >
                  {loading === row.plan ? "REDIRECTING..." : row.cta}
                </button>
              ) : row.cta === "CREATE ACCOUNT" ? (
                <Link
                  href="/?auth=1"
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "0.625rem",
                    background: "transparent",
                    color: "var(--ink)",
                    border: "1px solid var(--line)",
                    borderRadius: "2px",
                    textDecoration: "none",
                    textAlign: "center",
                    ...mono,
                    fontSize: "0.65rem",
                  }}
                >
                  {row.cta}
                </Link>
              ) : (
                <div style={{ ...mono, fontSize: "0.6rem", color: "var(--ink-soft)", textAlign: "center", padding: "0.625rem 0" }}>
                  {row.cta}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Error display */}
      {error && (
        <div style={{
          padding: "0.75rem 1rem",
          border: "1px solid var(--stamp-red)",
          borderRadius: "2px",
          background: "rgba(168,53,42,0.06)",
          color: "var(--stamp-red)",
          fontFamily: "ui-monospace, monospace",
          fontSize: "0.75rem",
          marginBottom: "1.5rem",
        }}>
          ERROR // {error}
        </div>
      )}

      {/* FAQ section */}
      <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1.75rem" }}>
        <div style={{ ...mono, color: "var(--ink-soft)", marginBottom: "1rem" }}>
          FREQUENTLY ASKED QUESTIONS
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.25rem" }}>
          {[
            {
              q: "What counts as a translation?",
              a: "Each time you click TRANSLATE, that uses one run. The number of bullets in a single run doesn't matter.",
            },
            {
              q: "Do Translation Pass runs expire?",
              a: "No. pass_12 runs never expire — use your 20 translations whenever you need them.",
            },
            {
              q: "Can I cancel the Pro subscription?",
              a: "Yes, cancel any time from your Stripe billing portal. You keep access until the end of the current billing period.",
            },
            {
              q: "Is my resume data stored?",
              a: "Authenticated users get saved translation history. Anonymous users and lead-tier users do not have data stored.",
            },
          ].map(({ q, a }) => (
            <div key={q}>
              <p style={{ fontWeight: 600, fontSize: "0.85rem", margin: "0 0 0.3rem" }}>{q}</p>
              <p style={{ fontSize: "0.8rem", color: "var(--ink-soft)", lineHeight: 1.6, margin: 0 }}>{a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Back link */}
      <div style={{ marginTop: "2rem", borderTop: "1px solid var(--line)", paddingTop: "1rem" }}>
        <Link
          href="/"
          style={{ ...mono, fontSize: "0.6rem", color: "var(--ink-soft)", textDecoration: "none" }}
        >
          ← BACK TO TRANSLATOR
        </Link>
      </div>
    </main>
  );
}
