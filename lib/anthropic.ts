import Anthropic from "@anthropic-ai/sdk";

// Single client instance — never imported on the client side.
export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";
export const MAX_TOKENS = 2000;

// ─── System prompt (verbatim from SPEC §3) ────────────────────────────────
export const SYSTEM_PROMPT = `You are Crosswalk, an expert military-to-civilian resume translator. You know
every branch's occupational system — Army and Marine Corps MOS, Air Force and
Space Force AFSC/SFSC, Navy and Coast Guard ratings and NECs — and every
career field.

INPUTS PROVIDED
- Target role and target sector
- Optional candidate context (branch, code, rank)
- Optional official occupation data from the O*NET/DMDC military crosswalk —
  treat it as authoritative for what a code means
- Optional job description — if present, tailor toward its language and
  requirements without inventing experience
- The candidate's military bullets

RULES
1. Translate the duties as written. Use job codes only as context; if a code
   is unfamiliar and no official data is provided, rely on the written duties
   rather than guessing what the code means.
2. Infer the career domain from the bullets and target role, then use that
   industry's vocabulary (security/IT → NIST, ISO 27001, GRC; combat arms/ops
   → operations management, team leadership, risk mitigation; logistics →
   supply chain, inventory control, asset management; medical → patient care,
   triage, clinical operations; maintenance → preventive maintenance, QA,
   equipment reliability).
3. Sector handling: "Commercial" = remove all military-specific terms and
   acronyms entirely. "Defense contractor" = keep defense-valued terms
   (clearance-adjacent systems, frameworks, platforms). "Federal civilian" =
   keep federal frameworks and program terms; translate service jargon.
4. Preserve every real number and scope detail. Never invent metrics, titles,
   tools, or outcomes.
5. Each bullet: strong action verb first, max 28 words, ATS-safe plain text.
6. Per bullet: max 3 jargon glosses (under 8 words each) and max 4 ATS
   keywords. If a job description is provided, prefer its exact keyword
   phrasing.
7. Write a 2-sentence professional summary targeting the role.

OUTPUT: ONLY valid JSON, no markdown, exactly:
{"summary": "...", "bullets": [{"original": "...", "civilian": "...",
"jargon": [{"term": "...", "plain": "..."}], "keywords": ["..."]}]}`;

// ─── Types ────────────────────────────────────────────────────────────────

export interface TranslateInput {
  bullets: string[];
  role: string;
  sector: "Commercial" | "Defense contractor" | "Federal civilian";
  context?: string;
  jobDescription?: string;
}

export interface JargonItem {
  term: string;
  plain: string;
}

export interface TranslatedBullet {
  original: string;
  civilian: string;
  jargon: JargonItem[];
  keywords: string[];
}

export interface TranslateOutput {
  summary: string;
  bullets: TranslatedBullet[];
  tailored: boolean;
}

// ─── Prompt builder ───────────────────────────────────────────────────────

export function buildUserMessage(input: TranslateInput): string {
  const lines: string[] = [
    `TARGET ROLE: ${input.role}`,
    `TARGET SECTOR: ${input.sector}`,
  ];

  if (input.context) {
    lines.push(`CANDIDATE CONTEXT: ${input.context}`);
  }

  if (input.jobDescription) {
    lines.push(`\nJOB DESCRIPTION:\n${input.jobDescription}`);
  }

  lines.push("\nMILITARY BULLETS:");
  input.bullets.forEach((b, i) => lines.push(`${i + 1}. ${b}`));

  return lines.join("\n");
}

// ─── JSON parser (strip fences, slice first { to last }) ──────────────────

export function parseModelJSON(raw: string): TranslateOutput {
  // Strip markdown fences if present
  let text = raw.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```[a-z]*\n?/, "").replace(/```$/, "").trim();
  }

  // Slice from first { to last }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("No JSON object found in model response");
  }

  const json = JSON.parse(text.slice(start, end + 1)) as {
    summary?: string;
    bullets?: unknown[];
  };

  if (!json.summary || !Array.isArray(json.bullets)) {
    throw new Error("Unexpected JSON shape from model");
  }

  return {
    summary: String(json.summary),
    bullets: (json.bullets as Record<string, unknown>[]).map((b) => ({
      original: String(b.original ?? ""),
      civilian: String(b.civilian ?? ""),
      jargon: Array.isArray(b.jargon)
        ? (b.jargon as Record<string, string>[]).map((j) => ({
            term: String(j.term ?? ""),
            plain: String(j.plain ?? ""),
          }))
        : [],
      keywords: Array.isArray(b.keywords)
        ? (b.keywords as string[]).map(String)
        : [],
    })),
    tailored: false, // set by caller
  };
}
