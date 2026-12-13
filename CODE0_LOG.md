# AI Development & Verification Log — ExpiryWatch

This log accurately documents how **Code0 (`frigga.code0`)** and **Gemini / Antigravity** were used to build, verify, and QA **ExpiryWatch**, with honest attribution for each phase and task.

- **Core MERN Application (Phases a–i, Auth, Visual Redesign):** Built primarily with **Gemini / Antigravity**, including the Express 5 API, Mongoose models, SSRF-hardened TLS checker, daily job idempotency, Clerk Core 3 + Google OAuth integration, Apple/Airbnb-inspired React UI, Satoshi typography, and core automated tests.
- **Code0 (`frigga.code0`) Contributions:** Used for the initial assessment planning, an audit prompt, and scaffolding/building the **API Keys + Push Ingest** feature (before hitting Code0's OpenRouter daily request quota of `87/50`).
- **Finish + Hostile QA Pass:** Completed by **Gemini / Antigravity** to wire remaining frontend navigation/routing, resolve bugs exposed during hostile testing, expand automated test coverage, and update project documentation.

---

## Code0 (`frigga.code0`) Tasks

### 1. Assessment Planning & Technical Architecture (`plan.md`, `.code0/tasks/6b1ce685a25f3964b649b314.md`)

- **How Code0 helped:** Generated the multi-phase execution plan (Phases `a`–`i`), time-budget breakdown, Mongoose schema/index justifications (`User`, `Item`, `ItemEvent`, `JobRun`), UTC start-of-day criticality threshold spec, SSRF defense design, and lean scope decisions.
- **Independent verification:** Reviewed each proposed schema and endpoint against Express 5 behavior and security edge cases before implementation. Added `req.validatedQuery` handling because Express 5 makes `req.query` read-only, expanded IPv6 SSRF ranges (`::ffff:0:0/96`, `fc00::/7`, `fe80::/10`, `fd00:ec2::254`), and documented rejected/refined decisions directly in `plan.md`.
- **Outcome:** Produced a structured roadmap that guided the end-to-end build without scope creep.

---

### 2. Codebase Audit & Security Review Prompting

- **How Code0 helped:** Used Code0 to structure a systematic audit checklist covering Express error shapes, owner scoping (`404` instead of `403` leakage on foreign IDs), JWT `sub` validation, rate limiting, and `JobRun` retry deduplication.
- **Independent verification:** Manually tested every edge case via Supertest against `mongodb-memory-server` (`server/test/api/securityAndEdgeCases.test.js`), verifying invalid ObjectId `sub` claims return `401` rather than `400 CastError` and `JobRun` retry preserves prior `notificationsSent` and `perOwnerDigests`.
- **Outcome:** Tightened auth/job edge cases across commit `0649dad` and verified all core security suites passed.

---

### 3. Push API & Scoped API Keys Backend + Integration Tests (Stopped at OpenRouter `87/50` Quota)

- **Files created/modified by Code0:**
  - `server/src/models/ApiKey.js` (SHA-256 `keyHash`, `keyPrefix`, `revokedAt`, `lastUsedAt`)
  - `server/src/middleware/apiKeyAuth.js` (`X-API-Key` / `Bearer` lookup, `timingSafeEqual`, `lastUsedAt` throttling)
  - `server/src/routes/api-keys.js` (`POST /`, `GET /`, `DELETE /:id` with max 5 active keys per user)
  - `server/src/routes/ingest.js` & `server/src/services/ingestService.js` (batch up to 50, idempotent `(owner, externalId)` upsert, partial success, SSRF reuse)
  - Edits to `server/src/models/Item.js` (`source: 'api'`, `externalId` partial unique index), `server/src/models/User.js`, `server/src/app.js`, and `server/src/middleware/rateLimit.js` (`ingestRateLimiter`)
  - `server/test/api/apiKeysIngest.test.js` (7 Supertest integration specs)
- **Independent verification (Finish + QA Pass):** Because Code0 hit its OpenRouter daily limit before running lint/tests cleanly, we audited every file line by line and uncovered and fixed multiple defects:
  1. `server/src/routes/ingest.js` mounted `router.post('/')` under `/v1/ingest` instead of `router.post('/items')`, causing all `POST /v1/ingest/items` requests to return `404`.
  2. `server/src/models/ApiKey.js` defined duplicate indexes on `keyHash` (emitting Mongoose warnings on every boot/test) and did not strip `keyHash` in `toJSON`.
  3. `server/test/api/apiKeysIngest.test.js` referenced `app` outside `describe`, failing `eslint .` (`no-undef`) and crashing all 7 tests with `ReferenceError: app is not defined`.
  4. `server/src/services/ingestService.js` lacked `renewalUrl` (`http:`/`https:`) validation, `criticality`/`notes` length & enum checks, SSL `expiresAt` string validation, and whitespace trimming on `externalId` before lookup.
  5. `server/src/middleware/apiKeyAuth.js` used an un-awaited unconditional `updateOne` for `lastUsedAt` throttling instead of an atomic conditional write.
  6. `server/src/services/jobService.js` skipped `source: 'api'` SSL items without `expiresAt` during `runDaily()`.
- **Outcome:** All backend issues were fixed and verified; `server/test/api/apiKeysIngest.test.js` now runs `9/9` passing integration tests.

---

### 4. Integrations Hub & API Keys Frontend Pages (Drafted Before Quota Exhaustion)

- **Files created by Code0:** `client/src/pages/Integrations.jsx` and `client/src/pages/SettingsApiKeys.jsx`.
- **Independent verification (Finish + QA Pass):** Found that routing (`App.jsx`) and navigation links (`Navbar.jsx`, `Settings.jsx`) had not yet been wired, native `window.confirm` was used for key revocation, and the one-time key banner lacked a proper modal and dark-mode polish. Completed full routing/nav wiring, added accessible one-time key and revoke confirmation modals, aligned styling with CSS variables for light/dark themes, and added Vitest + React Testing Library specs (`Integrations.test.jsx`, `SettingsApiKeys.test.jsx`).
- **Outcome:** Both pages render cleanly in light/dark themes with `4` new passing UI tests covering loading, empty, error, one-time modal + clipboard copy, revoke confirmation, and navigation links.

---

## Finish + Hostile QA Pass (Gemini / Antigravity)

Beyond fixing the Code0 bugs listed above, the final Gemini / Antigravity QA pass also:

- Updated `server/src/config/env.js` so `server/.env` takes precedence over root `.env` defaults without bypassing shell environment variables.
- Verified zero new `rejectUnauthorized: false` usages (`sslChecker.js` only) and verified `npm run lint` (`0` errors), server tests (`13` files, `60` tests), client tests (`12` files, `21` tests), and Vite production build all pass cleanly.
- Updated `README.md` with Push API documentation, endpoint tables, cURL/GitHub Actions examples, metadata-only warning, Product Vision cloud roadmap, and verified test counts.
