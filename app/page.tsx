"use client";

import { useState, useRef, useEffect } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import Link from "next/link";

// ─── Types ────────────────────────────────────────────────────────────────────

interface JargonItem { term: string; plain: string }
interface TranslatedBullet {
  original: string;
  civilian: string;
  jargon: JargonItem[];
  keywords: string[];
}
interface TranslateResult {
  summary: string;
  bullets: TranslatedBullet[];
  tailored: boolean;
  remaining?: number;
}
interface AuthUser {
  id: string;
  email: string;
  token: string;
}

// ─── Example data ─────────────────────────────────────────────────────────────

const EXAMPLE_CYBER = {
  bullets: [
    "Served as ISSM for 12 classified systems; maintained ATO packages in eMASS for 3 consecutive years with zero failed assessments.",
    "Led 4-person team conducting RMF Step 4 assessments; documented 47 controls in 90 days, reducing POA&M findings by 31%.",
    "Authored and enforced OPSEC program for 400-person wing; identified and remediated 3 critical data spills in FY23.",
  ],
  role: "Information System Security Manager",
  sector: "Defense contractor" as const,
  context: "USAF, 17S, O-3",
};

const EXAMPLE_MEDIC = {
  bullets: [
    "Provided emergency trauma care as 68W for 18-person rifle company; treated 34 casualties with zero preventable deaths.",
    "Managed battalion aid station inventory of 600+ line items valued at $180K; reduced expired stock waste by 40%.",
    "Trained 90 Soldiers in self/buddy aid (tourniquet, MARCH protocol); unit sustained zero mishaps across 12-month rotation.",
  ],
  role: "Operations Manager",
  sector: "Commercial" as const,
  context: "Army, 68W, E-5",
};

// ─── Small components ─────────────────────────────────────────────────────────

function BlockLabel({ n, label }: { n: string; label: string }) {
  return (
    <div style={{ marginBottom: "0.375rem" }}>
      <span className="eyebrow">BLOCK {n} — {label}</span>
    </div>
  );
}

function Stamp({ type }: { type: "MIL" | "CIV" }) {
  return (
    <span className={`stamp ${type === "MIL" ? "stamp-mil" : "stamp-civ"}`}>
      {type}
    </span>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      onClick={copy}
      style={{
        fontFamily: "ui-monospace, monospace",
        fontSize: "0.6rem",
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        padding: "0.2rem 0.5rem",
        border: "1px solid var(--line)",
        borderRadius: "2px",
        background: copied ? "var(--od-green)" : "transparent",
        color: copied ? "#fff" : "var(--ink-soft)",
        cursor: "pointer",
        transition: "all 0.15s",
        flexShrink: 0,
      }}
    >
      {copied ? "COPIED" : "COPY"}
    </button>
  );
}

// ─── Modal shell ──────────────────────────────────────────────────────────────

function Modal({ onClose, children }: { onClose?: () => void; children: React.ReactNode }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 50,
        background: "rgba(22,36,47,0.55)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: "1rem",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "2px",
          padding: "1.75rem 2rem",
          width: "100%",
          maxWidth: "420px",
          boxShadow: "0 4px 24px rgba(22,36,47,0.18)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Home() {
  const [bulletsText, setBulletsText] = useState("");
  const [role, setRole] = useState("");
  const [sector, setSector] = useState<"Commercial" | "Defense contractor" | "Federal civilian">("Commercial");
  const [context, setContext] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [dwellOk, setDwellOk] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadEmail, setLeadEmail] = useState("");
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadDone, setLeadDone] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDwellOk(true), 2000);
    const sb = getSupabaseBrowser();
    sb.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? "", token: session.access_token });
      }
    });
    if (document.cookie.includes("crosswalk_lead=1")) setLeadDone(true);
    return () => clearTimeout(t);
  }, []);

  type ExampleData = { bullets: string[]; role: string; sector: typeof sector; context: string };
  function loadExample(ex: ExampleData) {
    setBulletsText(ex.bullets.join("\n"));
    setRole(ex.role);
    setSector(ex.sector);
    setContext(ex.context);
    setResult(null);
    setError(null);
    setElapsed(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dwellOk) return;
    const bullets = bulletsText.split("\n").map((b) => b.trim()).filter(Boolean);
    if (bullets.length === 0 || !role.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setElapsed(null);
    const t0 = Date.now();
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (user?.token) headers["Authorization"] = `Bearer ${user.token}`;
      const res = await fetch("/api/translate", {
        method: "POST",
        headers,
        body: JSON.stringify({ bullets, role, sector, context: context || undefined }),
      });
      const data = await res.json() as TranslateResult & { error?: string };
      setElapsed(((Date.now() - t0) / 1000).toFixed(1));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        if (res.status === 429 && !user) setTimeout(() => setShowAuthModal(true), 400);
        return;
      }
      setResult(data);
      if (data.remaining !== undefined) {
        setRemaining(data.remaining);
        if (data.remaining <= 1 && !leadDone && !user) setTimeout(() => setShowLeadModal(true), 1200);
      }
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!leadEmail) return;
    setLeadSubmitting(true);
    try {
      await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: leadEmail }),
      });
    } catch { /* fail silently */ } finally {
      document.cookie = "crosswalk_lead=1; max-age=604800; path=/; SameSite=Lax";
      setLeadDone(true);
      setShowLeadModal(false);
      setRemaining(8);
      setLeadSubmitting(false);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    const sb = getSupabaseBrowser();
    try {
      if (authMode === "signup") {
        const { data, error } = await sb.auth.signUp({ email: authEmail, password: authPassword });
        if (error) { setAuthError(error.message); return; }
        if (data.session) {
          setUser({ id: data.session.user.id, email: data.session.user.email ?? "", token: data.session.access_token });
          setShowAuthModal(false);
        } else {
          setAuthError("Check your email to confirm your account, then sign in.");
        }
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email: authEmail, password: authPassword });
        if (error) { setAuthError(error.message); return; }
        setUser({ id: data.session.user.id, email: data.session.user.email ?? "", token: data.session.access_token });
        setShowAuthModal(false);
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await getSupabaseBrowser().auth.signOut();
    setUser(null);
  }

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "0.625rem 0.75rem", border: "1px solid var(--line)",
    borderRadius: "2px", background: "var(--panel)", color: "var(--ink)",
    fontSize: "0.875rem", outline: "none", boxSizing: "border-box",
  };

  const monoBtn: React.CSSProperties = {
    fontFamily: "ui-monospace, monospace", fontSize: "0.65rem", letterSpacing: "0.08em",
    textTransform: "uppercase", padding: "0.25rem 0.6rem", border: "1px solid var(--ink-soft)",
    borderRadius: "2px", background: "transparent", color: "var(--ink-soft)", cursor: "pointer",
  };

  const allCivilian = result ? result.bullets.map((b) => `• ${b.civilian}`).join("\n") : "";

  return (
    <>
      <main style={{ maxWidth: "800px", margin: "0 auto", padding: "2rem 1.25rem 3rem", width: "100%" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "2rem" }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>FORM DD-XWLK // TRANSLATION REQUEST</div>
            <h1 style={{ fontSize: "1.625rem", fontWeight: 700, letterSpacing: "-0.01em", color: "var(--ink)", margin: 0, lineHeight: 1.2 }}>Crosswalk</h1>
            <p style={{ marginTop: "0.375rem", fontSize: "0.875rem", color: "var(--ink-soft)" }}>
              Translate military resume bullets into ATS-ready civilian language. Any branch, any MOS/AFSC/rating.
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.375rem", flexShrink: 0, marginLeft: "1rem", paddingTop: "0.125rem" }}>
            {user ? (
              <>
                <span style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.6rem", color: "var(--ink-soft)", letterSpacing: "0.04em" }}>{user.email}</span>
                <div style={{ display: "flex", gap: "0.375rem" }}>
                  <Link href="/history" style={{ ...monoBtn, textDecoration: "none", display: "inline-block" }}>MY TRANSLATIONS</Link>
                  <Link href="/pricing" style={{ ...monoBtn, textDecoration: "none", display: "inline-block" }}>UPGRADE</Link>
                  <button style={monoBtn} onClick={handleSignOut}>SIGN OUT</button>
                </div>
              </>
            ) : (
              <div style={{ display: "flex", gap: "0.375rem" }}>
                <Link href="/pricing" style={{ ...monoBtn, textDecoration: "none", display: "inline-block" }}>PRICING</Link>
                <button style={monoBtn} onClick={() => { setAuthMode("signup"); setShowAuthModal(true); }}>
                  SIGN IN / CREATE ACCOUNT
                </button>
              </div>
            )}
            {remaining !== null && !user && (
              <span style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.6rem", color: remaining <= 1 ? "var(--stamp-red)" : "var(--ink-soft)", letterSpacing: "0.04em" }}>
                {remaining} free translation{remaining !== 1 ? "s" : ""} remaining today
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <span className="eyebrow">LOAD EXAMPLE:</span>
          {([
            { label: "USAF ISSM / 17S", ex: EXAMPLE_CYBER },
            { label: "ARMY 68W / MEDIC", ex: EXAMPLE_MEDIC },
          ] as const).map(({ label, ex }) => (
            <button key={label} type="button" onClick={() => loadExample(ex)} style={monoBtn}>{label}</button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <input type="text" name="website" autoComplete="off" tabIndex={-1} aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }} />
          <div style={{ border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)", overflow: "hidden" }}>
            <div style={{ padding: "1.125rem 1.25rem", borderBottom: "1px solid var(--line)" }}>
              <BlockLabel n="01" label="MILITARY BULLETS" />
              <textarea value={bulletsText} onChange={(e) => setBulletsText(e.target.value)}
                placeholder="Paste your bullets here, one per line." rows={6} required
                style={{ ...inputStyle, resize: "vertical", fontFamily: "ui-monospace, monospace", fontSize: "0.8rem", lineHeight: 1.6 }} />
              <div className="eyebrow" style={{ marginTop: "0.375rem" }}>1-8 bullets, 350 chars each</div>
            </div>
            <div style={{ padding: "1.125rem 1.25rem", borderBottom: "1px solid var(--line)", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <BlockLabel n="02" label="TARGET ROLE" />
                <input type="text" value={role} onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Information System Security Manager" maxLength={80} required style={inputStyle} />
              </div>
              <div>
                <BlockLabel n="03" label="TARGET SECTOR" />
                <select value={sector} onChange={(e) => setSector(e.target.value as typeof sector)} style={{ ...inputStyle, cursor: "pointer" }}>
                  <option value="Commercial">Commercial</option>
                  <option value="Defense contractor">Defense contractor</option>
                  <option value="Federal civilian">Federal civilian</option>
                </select>
              </div>
            </div>
            <div style={{ padding: "1.125rem 1.25rem" }}>
              <BlockLabel n="04" label="CANDIDATE CONTEXT (OPTIONAL)" />
              <input type="text" value={context} onChange={(e) => setContext(e.target.value)}
                placeholder="Branch, job code, rank - e.g. USAF, 17S, O-3" maxLength={120} style={inputStyle} />
            </div>
          </div>
          <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "1rem" }}>
            <button type="submit" disabled={loading || !dwellOk}
              style={{ padding: "0.75rem 2rem", background: loading || !dwellOk ? "var(--ink-soft)" : "var(--stamp-red)", color: "#fff", border: "none", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.75rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", cursor: loading || !dwellOk ? "not-allowed" : "pointer", transition: "background 0.15s" }}>
              {loading ? "TRANSLATING..." : "TRANSLATE"}
            </button>
            {elapsed && <span className="eyebrow">{elapsed}s</span>}
          </div>
        </form>

        {error && (
          <div style={{ marginTop: "1.5rem", padding: "1rem 1.25rem", border: "1px solid var(--stamp-red)", borderRadius: "2px", background: "rgba(168,53,42,0.06)", color: "var(--stamp-red)", fontFamily: "ui-monospace, monospace", fontSize: "0.8rem" }}>
            <span style={{ fontWeight: 700, letterSpacing: "0.08em" }}>ERROR //</span>{" "}{error}
          </div>
        )}

        {result && (
          <div ref={resultRef} style={{ marginTop: "2.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem", flexWrap: "wrap" }}>
              <span className="eyebrow">TRANSLATION COMPLETE</span>
              {result.tailored && (
                <span style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.6rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", padding: "0.125rem 0.375rem", border: "1px solid var(--od-green)", borderRadius: "2px", color: "var(--od-green)" }}>
                  TAILORED TO POSTING
                </span>
              )}
              <CopyButton text={"SUMMARY:\n" + result.summary + "\n\nBULLETS:\n" + allCivilian} />
            </div>
            <div style={{ marginBottom: "1.5rem", padding: "1rem 1.25rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.5rem" }}>
                <span className="eyebrow">BLUF - PROFESSIONAL SUMMARY</span>
                <CopyButton text={result.summary} />
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.65 }}>{result.summary}</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
              {result.bullets.map((bullet, i) => (
                <div key={i} style={{ border: "1px solid var(--line)", borderRadius: "2px", background: "var(--panel)", overflow: "hidden" }}>
                  <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid var(--line)", display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
                    <Stamp type="MIL" />
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ink-soft)", fontFamily: "ui-monospace, monospace", lineHeight: 1.55, flex: 1 }}>{bullet.original}</p>
                  </div>
                  <div style={{ padding: "0.75rem 1rem", display: "flex", gap: "0.75rem", alignItems: "flex-start", background: "rgba(70,96,60,0.04)" }}>
                    <Stamp type="CIV" />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                        <p style={{ margin: 0, fontSize: "0.875rem", lineHeight: 1.6, flex: 1 }}>{bullet.civilian}</p>
                        <CopyButton text={bullet.civilian} />
                      </div>
                      {bullet.keywords.length > 0 && (
                        <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.375rem", flexWrap: "wrap" }}>
                          {bullet.keywords.map((kw, ki) => (
                            <span key={ki} style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.6rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", padding: "0.125rem 0.4rem", background: "var(--highlight)", borderRadius: "2px" }}>{kw}</span>
                          ))}
                        </div>
                      )}
                      {bullet.jargon.length > 0 && (
                        <div style={{ marginTop: "0.5rem", paddingTop: "0.5rem", borderTop: "1px dashed var(--line)", display: "flex", flexDirection: "column", gap: "0.125rem" }}>
                          {bullet.jargon.map((j, ji) => (
                            <div key={ji} style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.65rem", color: "var(--ink-soft)" }}>
                              <span style={{ fontWeight: 600, color: "var(--ink)" }}>{j.term}</span>{" "}{j.plain}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {showLeadModal && (
        <Modal onClose={() => setShowLeadModal(false)}>
          <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>INTEL REPORT // TRANSLATION LIMIT</div>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.5rem", lineHeight: 1.3 }}>
            {remaining === 0 ? "You\'ve used your free translations for today." : `${remaining} free translation${remaining !== 1 ? "s" : ""} left today.`}
          </h2>
          <p style={{ fontSize: "0.875rem", color: "var(--ink-soft)", margin: "0 0 1.25rem", lineHeight: 1.6 }}>
            Enter your email to unlock <strong>8 free translations per day</strong> — no credit card required.
          </p>
          <form onSubmit={handleLeadSubmit}>
            <input type="text" name="website" autoComplete="off" tabIndex={-1} aria-hidden="true"
              style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }} />
            <input type="email" required placeholder="you@example.com" value={leadEmail}
              onChange={(e) => setLeadEmail(e.target.value)}
              style={{ width: "100%", padding: "0.625rem 0.75rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--paper)", color: "var(--ink)", fontSize: "0.875rem", outline: "none", boxSizing: "border-box", marginBottom: "0.75rem" }} />
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button type="submit" disabled={leadSubmitting}
                style={{ flex: 1, padding: "0.625rem 1rem", background: "var(--stamp-red)", color: "#fff", border: "none", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", cursor: leadSubmitting ? "not-allowed" : "pointer" }}>
                {leadSubmitting ? "SUBMITTING..." : "UNLOCK 8/DAY FREE"}
              </button>
              <button type="button" onClick={() => setShowLeadModal(false)}
                style={{ padding: "0.625rem 0.875rem", background: "transparent", border: "1px solid var(--line)", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.7rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--ink-soft)", cursor: "pointer" }}>
                NOT NOW
              </button>
            </div>
            <p style={{ marginTop: "0.75rem", fontSize: "0.7rem", color: "var(--ink-soft)", fontFamily: "ui-monospace, monospace" }}>
              No spam. Unsubscribe anytime. Or{" "}
              <button type="button" onClick={() => { setShowLeadModal(false); setAuthMode("signup"); setShowAuthModal(true); }}
                style={{ background: "none", border: "none", padding: 0, color: "var(--ink)", textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>
                create a free account
              </button>{" "}for 10/day + saved history.
            </p>
          </form>
        </Modal>
      )}

      {showAuthModal && (
        <Modal onClose={() => setShowAuthModal(false)}>
          <div style={{ display: "flex", gap: 0, marginBottom: "1.25rem", borderBottom: "1px solid var(--line)" }}>
            {(["signup", "signin"] as const).map((mode) => (
              <button key={mode} type="button" onClick={() => { setAuthMode(mode); setAuthError(null); }}
                style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.65rem", letterSpacing: "0.08em", textTransform: "uppercase", padding: "0.375rem 0.75rem", border: "none", borderBottom: authMode === mode ? "2px solid var(--stamp-red)" : "2px solid transparent", background: "transparent", color: authMode === mode ? "var(--ink)" : "var(--ink-soft)", cursor: "pointer", fontWeight: authMode === mode ? 700 : 400, marginBottom: "-1px" }}>
                {mode === "signup" ? "CREATE ACCOUNT" : "SIGN IN"}
              </button>
            ))}
          </div>
          <p style={{ fontSize: "0.8rem", color: "var(--ink-soft)", margin: "0 0 1rem", lineHeight: 1.5 }}>
            {authMode === "signup" ? "Free account — 10 translations/day + saved history." : "Welcome back."}
          </p>
          <form onSubmit={handleAuthSubmit}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem", marginBottom: "1rem" }}>
              <input type="email" required placeholder="Email address" value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                style={{ width: "100%", padding: "0.625rem 0.75rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--paper)", color: "var(--ink)", fontSize: "0.875rem", outline: "none", boxSizing: "border-box" }} />
              <input type="password" required placeholder="Password" minLength={8} value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                style={{ width: "100%", padding: "0.625rem 0.75rem", border: "1px solid var(--line)", borderRadius: "2px", background: "var(--paper)", color: "var(--ink)", fontSize: "0.875rem", outline: "none", boxSizing: "border-box" }} />
            </div>
            {authError && (
              <div style={{ marginBottom: "0.75rem", padding: "0.5rem 0.75rem", border: "1px solid var(--stamp-red)", borderRadius: "2px", background: "rgba(168,53,42,0.06)", color: "var(--stamp-red)", fontFamily: "ui-monospace, monospace", fontSize: "0.72rem" }}>
                {authError}
              </div>
            )}
            <button type="submit" disabled={authLoading}
              style={{ width: "100%", padding: "0.7rem 1rem", background: "var(--stamp-red)", color: "#fff", border: "none", borderRadius: "2px", fontFamily: "ui-monospace, monospace", fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", cursor: authLoading ? "not-allowed" : "pointer" }}>
              {authLoading ? "..." : authMode === "signup" ? "CREATE FREE ACCOUNT" : "SIGN IN"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
