"use client";

import Link from "next/link";

export default function SuccessPage() {
  return (
    <main style={{ maxWidth: "560px", margin: "0 auto", padding: "4rem 1.25rem", textAlign: "center" }}>
      <div style={{
        fontFamily: "ui-monospace, monospace",
        fontSize: "0.6rem",
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        color: "var(--od-green)",
        marginBottom: "0.75rem",
      }}>
        MISSION ACCOMPLISHED // ACCESS GRANTED
      </div>
      <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.01em", margin: "0 0 0.75rem" }}>
        You&apos;re in.
      </h1>
      <p style={{ fontSize: "0.9rem", color: "var(--ink-soft)", lineHeight: 1.65, marginBottom: "2rem" }}>
        Your plan is active. Sign in to start translating — your full allocation is ready to deploy.
      </p>
      <Link
        href="/"
        style={{
          display: "inline-block",
          padding: "0.75rem 1.75rem",
          background: "var(--stamp-red)",
          color: "#fff",
          borderRadius: "2px",
          fontFamily: "ui-monospace, monospace",
          fontSize: "0.7rem",
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          textDecoration: "none",
        }}
      >
        START TRANSLATING →
      </Link>
    </main>
  );
}
