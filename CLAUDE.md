# CLAUDE.md — Crosswalk

## What this is
Crosswalk translates military resume bullets (any branch, any MOS/AFSC/rating) into civilian, ATS-ready language, tailored to a target role and sector. Solo-founder micro-SaaS. The founder is active-duty Air Force; this is a personal off-duty project with **no DoD/USAF affiliation — never imply one anywhere in copy, metadata, or marketing pages.**

`SPEC.md` is the source of truth for scope. Work **only** on the session named in the kickoff prompt. If something seems missing, ask — do not invent features.

## Stack
- Next.js (App Router) + TypeScript (strict) + Tailwind, deployed on Vercel
- Supabase: Postgres + Auth (magic link). RLS enabled on all tables.
- Anthropic API via the official `@anthropic-ai/sdk`, **server-side route handlers only**
- Stripe (Checkout + customer portal), PostHog (analytics)

## Non-negotiable rules
1. `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` never reach the client. All model calls go through `lib/anthropic.ts` → `/api/translate`.
2. Every API route validates input with zod. Reject oversized payloads (limits in SPEC.md).
3. Usage limits are **server-enforced** (DB counts), never trusted from cookies or client state.
4. No `localStorage` for entitlements or run counts — display state only.
5. Log `input_tokens` / `output_tokens` from every API response into `usage_events`. Cost visibility is a feature.
6. Preserve the user's numbers verbatim in translations — the system prompt forbids invented metrics; never "fix" that.
7. Small, conventional commits per task. Run `npm run lint && npm run typecheck && npm run build` before declaring a session done.
8. No new dependencies without a one-line justification in the PR/commit message.

## Design tokens (port faithfully — government-form vernacular, modernized)
- ink `#16242F` · inkSoft `#46555F` · paper `#F0F2EF` · panel `#FBFCFA` · line `#C8D1CA`
- stamp red `#A8352A` (primary action only) · OD green `#46603C` (success/CIV) · highlighter `rgba(231,210,84,0.5)`
- Mono (`ui-monospace` stack) for labels/eyebrows in letter-spaced caps; system sans for body
- Signature elements: top banner `UNCLASS // REL TO: CIVILIAN HIRING MANAGERS`, numbered form "BLOCK 01/02/03" labels, MIL/CIV stamp tags, BLUF summary box. 2px border radius. Restraint everywhere else.

## Commands
- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck`
- DB migrations live in `supabase/migrations/` (SQL files, numbered)

## File map (target)
```
app/                  # routes: / (landing+tool), /history, /pricing, /legal/*
app/api/translate/    # core model call
app/api/stripe/       # checkout + webhook
lib/anthropic.ts      # single Anthropic client + prompt builder
lib/limits.ts         # server-side usage gating
lib/crosswalk.ts      # MOC code detection + O*NET data injection
public-data/moc.json  # built artifact — never hand-edit
scripts/build-crosswalk.ts
supabase/migrations/
```

## Attribution
Site footer must credit: Military Crosswalk data from O*NET/U.S. Department of Labor (CC BY 4.0) and the Defense Manpower Data Center.
