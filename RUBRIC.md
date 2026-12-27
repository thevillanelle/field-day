# Field Day — Launch Rubric

Success bar: **public launch** (not private beta, not demo). Three verticals, all live: **Friends, Biz and Dating**. One app, three separate fields, each with its own intent and matching rules. No hard deadline — build to this bar, not a date.

Ticked items pass against the local test database (`npm test`, plus a two-player browser walk of each vertical). Unticked items need the live site.

---

## 1. Core User Journey (Friends, Biz and Dating, must work end-to-end, no dead ends)

- [ ] Sign up via Google OAuth → session persists → logout works
- [x] Onboarding: profile → vertical selection → vibe quiz, all data actually lands in Supabase (not just UI state)
- [x] User can enroll in Friends, Biz and Dating independently, with separate intent per vertical (plus orientation for Dating, headline and industry for Biz)
- [x] Discover/matching produces a real pair via `runMatching`, not placeholder data
- [x] Match → suggested game → play session (async and live) → result records to `game_sessions`
- [x] We suggest a game; either player can put forward another, and the other accepts, counters, or falls back on the suggested one
- [x] A match lasts 72 hours, or ends sooner if a player it is waiting on has been away for 36
- [x] Leaving a match makes it disappear for both, with an option to never be matched again
- [x] Field notes thread works both directions; "play again" mutual-signal → creates a `connections` row
- [x] Every screen has a next action — no page a user can land on and get stuck

## 2. Matching Engine Quality

- [x] Verified against real seeded data (10–50 users), not just unit logic
- [x] Edge cases don't crash: empty pool, odd-numbered pool, all-same-vibe pool, user with no `vibe_type`
- [x] Dating-specific: orientation/gender compatibility respected as a **hard filter**, not just a scoring weight
- [x] Biz-specific: complementary reasons pair up (mentor/mentee, hiring/job-hunting) and coworkers are avoided
- [x] Blocked pairs are never matched
- [x] Optional quiz answers raise or lower the score in step with how many both people gave
- [x] Nearby matching needs both people opted in and the same city; no address or device location is collected
- [x] Event rooms joined by code only match people inside the room
- [x] Re-matching doesn't repeatedly pair the same two people without a cooldown/exclusion

## 3. Trust & Safety (non-negotiable at public-launch bar)

- [x] Report user / report match flow exists and reaches a human-reviewable place (even if that's just a Supabase table + manual review at first)
- [x] Block user — blocked pairs excluded from future matching
- [x] Blocks are silent: being blocked looks the same as a match being left or running out
- [x] One block flags an account, two or more put it up for admin review, and an admin can pause it
- [x] Someone can still be reported after a match is gone
- [x] Players pick the name others see; the Google account name is never shown to them
- [x] Players choose what shows right away, after the game, or never
- [ ] Verification levels (social account, liveness, background check), with matches able to ask for a higher one. Needs outside providers
- [x] Field notes/messaging can't be used to harvest external contact info undetected (flag, don't necessarily block, in v1)
- [x] Age gate enforced (18+ everywhere, in the form, the server and the database)
- [x] Minimal but real Terms of Service + Privacy Policy, linked from signup, before any public account creation

## 4. Security & Privacy

- [x] `002_rls.sql` written and applied — every table has explicit policies (not just RLS-enabled-with-nothing)
- [x] Policies tested from the anon/authenticated role, not just service role — a user can only read/write their own rows, and only public-profile fields of others
- [x] `SUPABASE_SERVICE_ROLE_KEY` never referenced in any client component or `NEXT_PUBLIC_*` var
- [x] Admin routes (`src/app/admin`) gated on `ADMIN_EMAILS`, server-side, before any data fetch
- [ ] `NEXT_PUBLIC_DEV_BYPASS` and `src/app/api/dev-preview/` cannot be reachable in a production build — verify the Vercel env var directly, don't assume
- [x] No PII in source — real emails/names only via env vars or seeded-at-runtime data

## 5. Technical Quality

- [x] `npm run build` clean, no type errors, no `any` creeping into `types.ts`-adjacent code
- [x] Follows current Next 16 conventions — per `AGENTS.md`, checked against `node_modules/next/dist/docs/` before writing anything that touches routing/data-fetching
- [x] No console errors/warnings on core journey pages
- [ ] Auth failure, network failure, and empty-state UI handled (not blank screens)

## 6. Design / Brand

- [ ] Field Day has its own voice — playful, low-stakes, game-first — distinct from Elle's personal brand
- [x] Responsive on mobile (most traffic will be mobile)
- [ ] Onboarding quiz and matching feel like play, not a form

## 7. Ops

- [ ] Deploys clean on Vercel with the owner's git identity
- [ ] All secrets in Vercel env vars, `.env.example` stays placeholder-only
- [ ] Every merged change came in via PR with what/how/test checklist, no direct-to-main

---

## Explicit Non-Goals (parameters to stay within — don't build these yet)

- A School vertical — the enum value and `school_profiles` table stay in the schema, unused and hidden
- Company-run team matching — Biz is for individuals; event rooms are for in-person events, not companies
- No push notifications
- No payments/monetization plumbing
- No native app — web only
- No real-time chat beyond structured field notes (no open-ended DM)
- No automated moderation/ML abuse detection — manual review is fine for v1
- Don't over-build the admin panel beyond what's needed to review reports and manage events
