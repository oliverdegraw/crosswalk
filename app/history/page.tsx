"use client";

import { useState, useEffect } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import Link from "next/link";

interface JargonItem { term: string; plain: string }
interface TranslatedBullet {
  original: string;
  civilian: string;
  jargon: JargonItem[];
  keywords: string[];
}
interface TranslateOutput {
  summary: string;
  bullets: TranslatedBullet[];
  tailored: boolean;
}
interface TranslationRow {
  id: string;
  created_at: string;
  input: { role?: string; sector?: string; bullets?: string[] };
  output: TranslateOutput;
}

function Stamp({ type }: { type: "MIL" | "CIV" }) {
  return (
    <span style={{
      fontFamily: "ui-monospace, monospace",
      fontSize: "0.6rem",
      fontWeight: 700,
      letterSpacing: "0.12em",
      padding: "0.15rem 0.4rem",
      borderRadius: "2px",
      flexShrink: 0,
      background: type === "MIL" ? "var(--stamp-red)" : "var(--od-green)",
      color: "#fff",
    }}>
      {type}
    </span>
  );
}

export default function HistoryPage() {
  const [rows, setRows] = useState<TranslationRow[] | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseBrowser();
    sb.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        setRows([]);
        return;
      }
      setUserEmail(session.user.email ?? null);
      const { data, error } = await sb
        .from("translations")
        .select("id, created_at, input, output")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) {
        setError(error.message);
        setRows([]);
      } else {
        setRows((data ?? []) as TranslationRow[]);
      }
    });
  }, []);

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function fmt(iso: string) {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short", day: "numeric", year: "numeric",
    });
  }

  const eyebrow: React.CSSProperties = {
    fontFamily: "ui-monospace, monospace",
    fontSize: "0.6rem",
    letterSpacing: "0.1em",
    textTransform: "uppercase" as const,
    color: "var(--ink-soft)",
  };

  return (
    <main style={{ maxWidth: "800px", margin: "0 auto", padding: "2rem 1.25rem 3rem", width: "100%" }}>
      {/* Nav */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem" }}>
        <div>
          <div style={{ ...eyebrow, marginBottom: "0.375rem" }}>
            FORM DD-XWLK-H // TRANSLATION HISTORY
          </div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.01em", margin: 0, lineHeight: 1.2 }}>
            My Translations
          </h1>
          {userEmail && (
            <p style={{ marginTop: "0.25rem", fontSize: "0.8rem", color: "var(--ink-soft)" }}>{userEmail}</p>
          )}
        </div>
        <Link href="/"
          style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.65rem", letterSpacing: "0.08em", textTransform: "uppercase", padding: "0.25rem 0.6rem", border: "1px solid var(--ink-soft)", borderRadius: "2px", color: "var(--ink-soft)", textDecoration: "none" }}>
          ← NEW TRANSLATION
        </Link>
      </div>

      {/* Not signed in */}
      {rows !== null && rows.length === 0 && !userEmail && !error && (
        <div style={{ padding: "2rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)", textAlign: "center" }}>
          <p style={{ ...eyebrow, marginBottom: "0.75rem" }}>ACCESS DENIED // AUTHENTICATION REQUIRED</p>
          <p style={{ fontSize: "0.875rem", color: "var(--ink-soft)", marginBottom: "1.25rem" }}>
            Sign in or create a free account to view saved translations.
          </p>
          <Link href="/"
            style={{ display: "inline-block", padding: "0.625rem 1.25rem", background: "var(--stamp-red)", color: "#fff", border: "none", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", textDecoration: "none" }}>
            GO TO CROSSWALK
          </Link>
        </div>
      )}

      {/* Loading */}
      {rows === null && (
        <div style={{ ...eyebrow, padding: "2rem 0" }}>LOADING RECORDS...</div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: "1rem", border: "1px solid var(--stamp-red)", borderRadius: "2px", background: "rgba(168,53,42,0.06)", color: "var(--stamp-red)", fontFamily: "ui-monospace, monospace", fontSize: "0.8rem" }}>
          ERROR // {error}
        </div>
      )}

      {/* Empty state (signed in, no translations yet) */}
      {rows !== null && rows.length === 0 && userEmail && !error && (
        <div style={{ padding: "2rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)", textAlign: "center" }}>
          <p style={{ ...eyebrow, marginBottom: "0.75rem" }}>NO RECORDS ON FILE</p>
          <p style={{ fontSize: "0.875rem", color: "var(--ink-soft)", marginBottom: "1.25rem" }}>
            Your saved translations will appear here after you run a translation while signed in.
          </p>
          <Link href="/"
            style={{ display: "inline-block", padding: "0.625rem 1.25rem", background: "var(--stamp-red)", color: "#fff", border: "none", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", textDecoration: "none" }}>
            START TRANSLATING
          </Link>
        </div>
      )}

      {/* Translation list */}
      {rows && rows.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {rows.map((row) => {
            const isOpen = expanded.has(row.id);
            return (
              <div key={row.id} style={{ border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)", overflow: "hidden" }}>
                {/* Row header */}
                <button
                  onClick={() => toggleExpand(row.id)}
                  style={{ width: "100%", padding: "0.875rem 1rem", background: "transparent", border: "none", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem", textAlign: "left" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem", marginBottom: "0.25rem" }}>
                      {row.input.role ?? "Unknown Role"}
                    </div>
                    <div style={{ ...eyebrow }}>
                      {fmt(row.created_at)}
                      {row.input.sector ? ` // ${row.input.sector.toUpperCase()}` : ""}
                      {" // "}{row.output.bullets?.length ?? 0} BULLET{(row.output.bullets?.length ?? 0) !== 1 ? "S" : ""}
                    </div>
                  </div>
                  <span style={{ ...eyebrow, flexShrink: 0 }}>{isOpen ? "▲ COLLAPSE" : "▼ EXPAND"}</span>
                </button>

                {/* BLUF (always visible in collapsed) */}
                {!isOpen && (
                  <div style={{ padding: "0 1rem 0.875rem", fontSize: "0.825rem", color: "var(--ink-soft)", lineHeight: 1.55, borderTop: "1px dashed var(--line)", paddingTop: "0.625rem" }}>
                    {row.output.summary}
                  </div>
                )}

                {/* Full expanded view */}
                {isOpen && (
                  <div style={{ borderTop: "1px solid var(--line)" }}>
                    {/* BLUF */}
                    <div style={{ padding: "0.875rem 1rem", background: "rgba(22,36,47,0.03)", borderBottom: "1px solid var(--line)" }}>
                      <div style={{ ...eyebrow, marginBottom: "0.375rem" }}>BLUF — PROFESSIONAL SUMMARY</div>
                      <p style={{ margin: 0, fontSize: "0.875rem", lineHeight: 1.65 }}>{row.output.summary}</p>
                    </div>
                    {/* Bullets */}
                    {row.output.bullets?.map((bullet, i) => (
                      <div key={i} style={{ borderBottom: i < row.output.bullets.length - 1 ? "1px solid var(--line)" : "none" }}>
                        <div style={{ padding: "0.6rem 1rem", borderBottom: "1px dashed var(--line)", display: "flex", gap: "0.625rem", alignItems: "flex-start" }}>
                          <Stamp type="MIL" />
                          <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--ink-soft)", fontFamily: "ui-monospace, monospace", lineHeight: 1.5, flex: 1 }}>{bullet.original}</p>
                        </div>
                        <div style={{ padding: "0.6rem 1rem", display: "flex", gap: "0.625rem", alignItems: "flex-start", background: "rgba(70,96,60,0.03)" }}>
                          <Stamp type="CIV" />
                          <div style={{ flex: 1 }}>
                            <p style={{ margin: 0, fontSize: "0.825rem", lineHeight: 1.6 }}>{bullet.civilian}</p>
                            {bullet.keywords.length > 0 && (
                              <div style={{ marginTop: "0.375rem", display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                                {bullet.keywords.map((kw, ki) => (
                                  <span key={ki} style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.55rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", padding: "0.1rem 0.35rem", background: "var(--highlight)", borderRadius: "2px" }}>
                                    {kw}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
