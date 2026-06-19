import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Crosswalk - Military-to-Civilian Resume Translator",
  description:
    "Translate military resume bullets into ATS-ready civilian language.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body
        className="min-h-full flex flex-col antialiased"
        style={{ background: "var(--paper)", color: "var(--ink)" }}
      >
        {/* UNCLASS banner */}
        <div
          style={{
            background: "var(--ink)",
            color: "var(--panel)",
            fontFamily: "ui-monospace, monospace",
            fontSize: "0.625rem",
            letterSpacing: "0.1em",
            textAlign: "center",
            padding: "0.3rem 1rem",
          }}
        >
          UNCLASS // REL TO: CIVILIAN HIRING MANAGERS
        </div>

        <div className="flex-1 flex flex-col">{children}</div>

        <footer
          style={{
            borderTop: "1px solid var(--line)",
            background: "var(--panel)",
            padding: "1.25rem 1.5rem",
            fontSize: "0.7rem",
            color: "var(--ink-soft)",
            textAlign: "center",
            lineHeight: 1.6,
          }}
        >
          <p>
            Military Crosswalk data from{" "}
            <a
              href="https://www.onetonline.org/"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--ink)", textDecoration: "underline" }}
            >
              O*NET / U.S. Department of Labor
            </a>{" "}
            (CC BY 4.0) and the Defense Manpower Data Center.
          </p>
          <p style={{ marginTop: "0.25rem" }}>
            Independent product - not affiliated with the DoD or any military branch.
          </p>
        </footer>
      </body>
    </html>
  );
}
