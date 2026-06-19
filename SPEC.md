# SPEC.md — Crosswalk, Phase 1 Build

**Phase 1 definition of done (from the execution order):** a stranger goes paste → translate → email captured with zero help; per-run cost is measured from real token logs; rate limits verified by attempting to break them.

Build happens in **six Claude Code sessions**, in order. Each session ends only when its acceptance checks pass. Do not pull work forward from later sessions.

---

## 1. Architecture

- **Frontend/host:** Next.js App Router on Vercel (free tier), TypeScript strict, Tailwind.
- **Data/auth:** Supabase (Postgres, magic-link auth, RLS on).
- **Model:** Anthropic API, official SDK, server-side only. Model id from env `ANTHROPIC_MODEL` (default `claude-sonnet-4-6`), `max_tokens: 2000`.
- **Payments:** Stripe Checkout + webhook → `entitlements`. Customer portal for self-serve cancel.
- **Analytics:** PostHog, events listed in §6.

### Environment variables
```
ANTHROPIC_API_KEY            ANTHROPIC_MODEL=claude-sonnet-4-6
NEXT_PUBLIC_SUPABASE_URL     NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY    IP_HASH_SALT
STRIPE_SECRET_KEY            STRIPE_WEBHOOK_SECRET
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
NEXT_PUBLIC_POSTHOG_KEY      ALERT_EMAIL
DAILY_TOKEN_ALERT_THRESHOLD  COST_PER_MTOK_INPUT / COST_PER_MTOK_OUTPUT
```
Token prices live in env, not code — set them from the current pricing page (platform.claude.com docs) and update when rates change.

---

## 2. Database schema (Supabase migration 0001)

```sql
create table leads (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  source text,
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  created_at timestamptz default now()
);

create table usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users,
  ip_hash text,
  kind text not null,                 -- 'translate'
  input_tokens int,
  output_tokens int,
  created_at timestamptz default now()
);
create index on usage_events (ip_hash, created_at);
create index on usage_events (user_id, created_at);

create table translations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users,
  input jsonb not null,
  output jsonb not null,
  created_at timestamptz default now()
);

create table entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  plan text not null,                 -- 'pass_12' | 'sub_29'
  status text not null,               -- 'active' | 'canceled' | 'expired'
  stripe_customer_id text,
  stripe_subscription_id text,
  runs_remaining int,                 -- pass_12 only
  expires_at timestamptz,
  created_at timestamptz default now()
);
```
RLS: users may `select` their own `profiles`, `translations`, `entitlements`. All writes go through API routes using the service role. `leads` and `usage_events`: service role only.

---

## 3. Core endpoint — `POST /api/translate`

**Request (zod-validated):**
```json
{
  "bullets": ["string", "..."],          // 1–8 items, each ≤ 350 chars
  "role": "string",                       // ≤ 80 chars, required
  "sector": "Commercial | Defense contractor | Federal civilian",
  "context": "string?",                   // ≤ 120 chars
  "jobDescription": "string?"             // ≤ 6000 chars (Session 5)
}
```

**Flow:** check limit (§5) → detect MOC codes & fetch crosswalk data (§7, Session 5) → build prompt → call model → parse JSON defensively (strip fences, slice first `{` to last `}`) → log tokens to `usage_events` → save to `translations` if authed → return.

**Response:** `{ summary, bullets: [{ original, civilian, jargon: [{term, plain}], keywords: [] }], tailored: boolean }` or `{ error, code }` with proper status (429 for limits).

### System prompt (verbatim — keep in `lib/anthropic.ts`)
```
You are Crosswalk, an expert military-to-civilian resume translator. You know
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
"jargon": [{"term": "...", "plain": "..."}], "keywords": ["..."]}]}
```

---

## 4. Pricing & entitlements (Session 4)

- **Free anonymous:** 3 runs/day per hashed IP.
- **Email lead:** +5 runs/day (email stored in `leads`).
- **Free account:** 10 runs/day.
- **$12 one-time "Full Resume Pass":** 20 runs within 14 days (`runs_remaining`, `expires_at`).
- **$29/mo unlimited:** fair-use soft cap 100 runs/day.

Stripe webhook handles `checkout.session.completed`, `customer.subscription.updated/deleted` → upsert `entitlements`. Idempotent. Signature-verified.

---

## 5. Limits, abuse, and cost controls

- `lib/limits.ts` resolves the caller's tier and counts today's `usage_events` server-side. Anonymous identity = `sha256(ip + IP_HASH_SALT)`.
- Reject inputs over the §3 size caps before any model call.
- **Daily cron** (Vercel cron → `/api/cron/spend`): sum yesterday's tokens × env prices; if over `DAILY_TOKEN_ALERT_THRESHOLD`, email `ALERT_EMAIL` and set a `paused` flag row that `/api/translate` checks (fail closed with a friendly 503 message).
- Basic bot friction on anonymous runs: honeypot field + minimum 2s dwell before submit. No CAPTCHA in Phase 1.

---

## 6. Analytics events (PostHog)

`demo_run_started`, `demo_run_completed` (props: sector, bullet_count, tailored), `email_wall_shown`, `email_captured`, `signup_completed`, `checkout_started` (props: plan), `purchase_completed` (props: plan), `jd_tailoring_used`, `copy_clicked`. Funnel to watch weekly: view → run → email → purchase.

---

## 7. O*NET crosswalk injection (Session 5)

- **Source:** O*NET Resource Center → Crosswalk Files → Military Occupational Classification (MOC) crosswalk, CSV (DMDC-based; CC BY 4.0 — attribution already required by CLAUDE.md). Download manually once; commit the raw CSV to `data-src/`.
- `scripts/build-crosswalk.ts`: parse CSV → `public-data/moc.json` keyed by normalized code (uppercase, strip spaces/dashes) → `{ title, branch, soc: [civilian occupation titles] }`. Re-run when the file updates (roughly annually).
- Runtime (`lib/crosswalk.ts`): normalize tokens from the `context` field and bullets; exact-match against `moc.json` keys; on hit, inject one line per code into the prompt: `Official occupation data: 68W = Combat Medic Specialist (Army); linked civilian occupations: EMT, Paramedic, ...`
- No live API dependency in Phase 1 (O*NET Web Services exists if live search is wanted later).

---

## 8. Build sessions

**Session 1 — Scaffold + core translator.** create-next-app, Tailwind, env wiring, Supabase project + migration 0001, `/api/translate` (no JD/crosswalk yet), port the artifact UI (tokens in CLAUDE.md) as the landing page, anonymous 3/day limit, PostHog `demo_run_*` events, deploy to Vercel.
*Accept:* live URL; translation works on both example sets; 4th anonymous run returns 429 with friendly copy; tokens appear in `usage_events`; lint/typecheck/build clean.

**Session 2 — Email wall.** After the 3rd run: modal (on-theme: "BLOCK 05 — WHERE DO WE SEND THE REST?"), insert to `leads`, grant +5/day, `email_wall_shown`/`email_captured` events.
*Accept:* limit math verified server-side (cookie deletion doesn't reset it); duplicate emails handled gracefully.

**Session 3 — Auth + history.** Supabase magic link, `profiles` row on first login, save runs to `translations`, `/history` page listing past runs with copy buttons, 10/day tier.
*Accept:* logged-out user can't read any history; RLS verified with a second test account.

**Session 4 — Payments.** Stripe products ($12 pass, $29 sub), Checkout from `/pricing`, webhook → `entitlements`, customer portal link, tier resolution in `lib/limits.ts`, purchase events.
*Accept:* test-mode purchase of each plan unlocks correct limits; canceled sub downgrades; webhook is idempotent on replay.

**Session 5 — Differentiators.** JD tailoring (optional textarea, 6k cap, "TAILORED TO POSTING" tag on results, `jd_tailoring_used` event) + O*NET injection per §7.
*Accept:* same bullets with vs. without a pasted JD produce visibly different keyword choices; entering "68W" with sparse bullets yields a correct translation citing medic duties.

**Session 6 — Launch polish.** SEO meta + OG image, `/legal/privacy` + `/legal/terms` + visible "independent product, not affiliated with the DoD or any military branch" disclaimer, error/empty states, mobile pass at 375px, footer attribution, smoke-test checklist run end-to-end.
*Accept:* Phase 1 definition of done (top of file) demonstrated with one non-technical tester.

### Kickoff prompt (paste into Claude Code, change the session number)
> Read CLAUDE.md and SPEC.md in full. Implement **Session 1 only**. First output a short plan: files you'll create/modify and the order. Then build, committing as you go. Finish by running lint, typecheck, and build, and walk me through the acceptance checks for this session. Do not implement anything from later sessions.

---

## 9. Out of scope for Phase 1 (do not build)
Federal resume mode, cover letters, LinkedIn summaries, org/B2B portal, admin dashboard, team seats, A/B tests, blog/SEO pages, multi-language, mobile app. These are Phase 4–5 features in the execution order and earn their way in through the gates.
