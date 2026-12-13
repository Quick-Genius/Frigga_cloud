# ExpiryWatch — MERN-stack assessment project plan (REVISED v2)

**Project:** ExpiryWatch — expiry tracker for SSL certificates, domains, API keys, subscriptions, licenses  
**Assessment context:** Software Developer Intern take-home, 72 hours calendar time (~40 focused working hours)  
**Repository:** quick-genius/frigga_cloud (monorepo layout with /client and /server)  
**Plan submitted:** plan-only — no application code will be written yet  
**Work item:** 6b1ce685a25f3964b649b314  
**Plan file:** `/Users/sky_walker/.code0/plans/plan.md`

## Decisions (answered on work item 6b1ce685a25f3964b649b314)

| Decision               | Chosen                                      | Reason                                                          |
| ---------------------- | ------------------------------------------- | --------------------------------------------------------------- |
| Language               | **JavaScript**                              | Faster setup, no compilation step, simpler for a take-home      |
| Email provider         | **Resend**                                  | Simple API, good free tier                                      |
| Notification priority  | **Email primary**                           | Reliable, personal record; Slack/Discord webhook secondary only |
| React state management | **Context API + hooks**                     | Built-in, no extra dependencies, sufficient for this scope      |
| Node version           | **22**                                      | LTS (Node 20 is EOL), pinned in CI + Dockerfile                 |
| Linting                | **ESLint recommended + Prettier**           | Drop airbnb (conflicts with flat config format)                 |
| Async error handling   | **Express 5**                               | Native async error handling, no express-async-handler needed    |
| Client testing         | **Vitest + @testing-library/react + jsdom** | Native ESM, fast, React Testing Library patterns                |

## Context

Plan-only submission for a Software Developer Intern take-home (72 hours calendar time): build ExpiryWatch, a MERN app tracking SSL certificates, domains, API keys, subscriptions and licenses that silently expire, and warning owners before expiry. Goal is a lean, fully tested core the candidate can explain end-to-end in an interview. Out of scope (future improvements only): RDAP/WHOIS lookups, multi-tenant teams, Kubernetes, SSO, mobile app, payments.

## Time budget (~40 focused working hours including buffer)

All estimates are focused working hours. Calendar time (72h) covers evenings/weekends plus the same working hours.

| Phase                                                           | Estimate | Cumulative |
| --------------------------------------------------------------- | -------- | ---------- |
| (a) Project setup & tooling                                     | 3h       | 3h         |
| (b) Data models & auth (+ CI workflow)                          | 5h       | 8h         |
| (c) Items CRUD & validation (+ Supertest)                       | 5h       | 13h        |
| (d) Status engine + SSL checker + SSRF (+ tests)                | 6h       | 19h        |
| (e) Frontend slice 1 (auth + list + form) (+ tests)             | 4h       | 23h        |
| (f) Daily job + notifications (+ tests + admin trigger)         | 6h       | 29h        |
| (g) Frontend slice 2 (detail + Check now + dashboard) (+ tests) | 4h       | 33h        |
| (h) Bug-fixing & coverage gaps                                  | 2h       | 35h        |
| (i) Seed script + README + CODE0_LOG                            | 2h       | 37h        |
| **Buffer**                                                      | **3h**   | **40h**    |

Total ~40 focused working hours. Cuts from v1: deployment skeleton merged into (b) so CI runs early; test phases absorbed into feature phases (no separate large testing phase); scope cuts kept (week/month list, minimal roles, one channel per type); buffer explicit at 3h.

## Approach — phases in order (DC5D6C5328 rev3)

**(a) Project setup & tooling** — root workspaces, .env.example (no secrets), .gitignore, ESLint recommended + Prettier, nodemon/concurrently as devDependencies, server entry + health endpoint, client Vite skeleton, Node 22 pinned in engines + Dockerfile + CI. (3h)

**(b) Data models & auth + CI workflow** — complete Mongoose models (User, Item, ItemEvent, JobRun) with indexes and justification; bcrypt hashing; JWT sign/verify; auth routes (register/login/me); role middleware (admin/member); centralized error handler with consistent JSON shapes `{error: {code, message, details?}}` and correct HTTP codes; async errors reach handler (Express 5 native). GitHub Actions CI workflow created here (lint + tests on push/PR). (5h)

**(c) Items CRUD & validation (+ Supertest)** — zod schemas; item service create/list/get/update/delete with owner scoping (admins see all); pagination/filter/search/sort by soonest expiry; ItemEvent logging; renewal handling resets status + logs renewed; status recomputed on create/update. Supertest API tests: auth failures, validation errors, user B cannot access user A's item → 404. (5h)

**(d) Status engine + SSL checker + SSRF (+ tests)** — pure status engine; TLS `getPeerCertificate` checker with DNS-first validation, IP validation (loopback/private/link-local/unique-local/fe80::/10/IPv4-mapped/0.0.0.0/metadata), validated IP connect + original hostname as SNI, `rejectUnauthorized:false` only for inspection, allowed port set {443, 8443}, `lastCheckError` on failure; injectable connect function for testability; "Check now" endpoint rate-limited per user. Tests written alongside. (6h) — RISKIEST

**(e) Frontend slice 1** — Context API auth, ProtectedRoute, Navbar, Login/Register pages, ItemList (filter/search/sort/pagination), ItemForm (create/edit). Vitest + React Testing Library tests written alongside. (4h)

**(f) Daily job + notifications (+ tests + admin trigger)** — cron route `POST /internal/jobs/daily-run` guarded with `crypto.timingSafeEqual` (secret header only, no admin check); separate admin-only route `POST /internal/jobs/daily-run/admin` (JWT + role) calls same jobService; JobRun insert-as-lock + status running|completed|failed + retries (stale running >10 min takeover); per-owner digest tracking per day; email via Resend + webhook via notifier abstraction (provider.send, swappable); one failing item never aborts; tests written alongside. (6h) — RISKY

**(g) Frontend slice 2** — ItemDetail (event history + Check now), dashboard (counts + grouped-by-week/month list, no charting lib). /dashboard/stats in its own route file. Tests written alongside. (4h)

**(h) Bug-fixing & coverage gaps** — fix findings from per-phase tests; ensure webhook path equally tested; coverage gaps closed. (2h)

**(i) Seed script + README + CODE0_LOG** — seed script with demo data covering every status, one real public SSL host, demo user login; API endpoint table; CODE0_LOG.md maintenance task. (2h)

Rationale: models/auth first for context; CI early so every push is validated; CRUD before SSL checker; status engine + SSL together; tests per phase; frontend slice 1 right after CRUD; daily job before frontend slice 2 (detail needs Check now); seed/README last.

## Files likely created or changed

Root: `package.json` (workspaces), `eslint.config.js`, `prettier.config.js`, `.env.example`, `.gitignore`, `docker-compose.yml`, `CODE0_LOG.md`, `seed.js`.
Server (`/server`): `package.json`, `server.js`, `src/config/env.js`, `src/config/db.js`, `src/models/User.js`, `src/models/Item.js`, `src/models/ItemEvent.js`, `src/models/JobRun.js`, `src/middleware/auth.js`, `src/middleware/role.js`, `src/middleware/error.js`, `src/middleware/validate.js`, `src/middleware/rateLimit.js`, `src/routes/auth.js`, `src/routes/items.js`, `src/routes/internal.js`, `src/routes/dashboard.js`, `src/controllers/authController.js`, `src/controllers/itemController.js`, `src/controllers/jobController.js`, `src/services/authService.js`, `src/services/itemService.js`, `src/services/sslChecker.js`, `src/services/statusEngine.js`, `src/services/notifier.js`, `src/services/emailProvider.js`, `src/services/webhookProvider.js`, `src/services/jobService.js`, `src/validations/auth.schema.js`, `src/validations/item.schema.js`, `test/` (per-feature test files).
Client (`/client`): `package.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx`, `src/index.css`, `src/context/AuthContext.jsx`, `src/services/api.js`, `src/pages/Login.jsx`, `src/pages/Register.jsx`, `src/pages/ItemList.jsx`, `src/pages/ItemForm.jsx`, `src/pages/ItemDetail.jsx`, `src/pages/Dashboard.jsx`, `src/components/{Navbar,ProtectedRoute,StatusBadge}.jsx`, `test/` (per-feature).

## Data models (complete)

### User

Fields: `email` (String, unique index), `passwordHash` (String), `role` (admin|member, default member), `webhookUrl` (String, optional, validated as Slack/Discord webhook hostname over HTTPS), `notifications.email` (Boolean, default true), `notifications.webhook` (Boolean, default false), `createdAt`, `updatedAt`.
Indexes: `email` unique. Justification: email is the login key; role drives scoping.

### Item

Fields: `name`, `type` (ssl|domain|api_key|subscription|other), `expiresAt` (Date, **nullable** — SSL items start null until first successful check), `source` (manual|auto), `criticality` (low|medium|high), `owner` (ObjectId ref User), `notes`, `renewalUrl`, `hostname` (String, required for ssl), `port` (Number, default 443), `status` (OK|Expiring soon|Critical|Expired|Unknown — recomputed denormalised), `lastCheckError` (String, optional), `lastCheckedAt` (Date, optional), `lastNotifiedMilestone` (Number, days remaining at last notification), timestamps.
Indexes: `owner+expiresAt` (list by owner sorted by soonest), `owner+status` (dashboard counts), `expiresAt` (daily job scans expiring items), `source` (daily job scans auto/ssl items). Justification: items are queried by owner, filtered by status/type/criticality, sorted by expiry — compound indexes serve those queries directly. Referenced (not embedded) because items have their own lifecycle and history (ItemEvent).

### ItemEvent

Fields: `item` (ObjectId ref Item), `user` (ObjectId ref User), `eventType` (created|updated|renewed|status_changed|checked|check_failed), `previousStatus`, `newStatus`, `metadata` (Mixed), `createdAt`.
Indexes: `item+createdAt` (detail page history ordered). Justification: history grows unbounded; separate collection keeps Item small and queries fast.

### JobRun

Fields: `dateKey` (YYYY-MM-DD String, **unique index**), `status` (running|completed|failed), `startedAt`, `finishedAt`, `stats` (itemsChecked, statusChanges, notificationsSent, failures), `perOwnerDigests` (Map ownerId → notified, for anti-double-send), `error` (String, optional), timestamps.
Indexes: `dateKey` unique (idempotency key + retry lock). Justification: the unique insert is the lock; status lets retries continue where a crashed run left off; per-owner digest tracking prevents double-send on retry. **Stale running**: a run with `status: running` older than 10 minutes can be taken over by a new call (the new call updates the existing document to reset `startedAt` and continues).

### Embedding vs referencing justification

- Item → owner: **reference** (User is shared; items are independently queried/paginated).
- Item → ItemEvent: **reference** separate collection (history unbounded, queried per item).
- Item → status: **denormalised stored field** (dashboard/list need fast filtering without recomputing every read), refreshed by create/update/daily job.
- ItemEvent metadata: **embedded Mixed** (small, per-event context only).

### SSL first-check failure rule (v1) and subsequent failure rule (v2)

- **First check fails** (timeout/DNS/self-signed/expired cert rejected): `expiresAt` stays `null`, `status` = `Unknown`, `lastCheckError` = human-readable error, `lastCheckedAt` = now, no notification sent, item remains in list with an "Unknown / check failed" badge. ItemEvent `check_failed` logged.
- **Subsequent checks fail**: keep the **last known `expiresAt`**, update `lastCheckError`, `lastCheckedAt`, `status` recomputed from that `expiresAt` (so it may become Expired/Expiring/Critical/OK), ItemEvent `check_failed` logged. Only the very first failed check leaves `expiresAt` null.

## Scope cuts (keep lean)

- **Timeline chart replaced** by a simple list grouped by week/month (no charting library).
- **Roles minimal**: admin sees all items, member sees own; **no admin UI** beyond that.
- **One notification channel per type**: email + one webhook type (Slack or Discord), nothing more.
- **Full deployment polish is a stretch goal**; MongoDB Atlas + Render health endpoint + Vercel skeleton are must-haves; Docker Compose + CI are must-haves.

## Notifier abstraction

`src/services/notifier.js` exports `send({ owner, items, milestones, dateKey })` that delegates to:

- `src/services/emailProvider.js` — Resend client (primary channel).
- `src/services/webhookProvider.js` — POST to user's `webhookUrl` restricted to Slack/Discord webhook hostnames over HTTPS; **redirects disabled**; timeout 5s.
  Channels are swappable behind `notifier.send`. Resend limitation documented under known limitations: no verified domain means emails only reach the account owner's address until domain verified.

## SSRF protection (strengthened)

- Blocklist, not allowlist — described accurately as such.
- Resolve DNS **first**, validate resolved IP address(es), then connect to the validated IP while keeping the original hostname as TLS servername (SNI).
- IPv4 + IPv6 coverage: loopback (127.0.0.0/8, ::1), private ranges (10/8, 172.16/12, 192.168/16, fc00::/7 unique-local, fe80::/10 link-local), IPv4-mapped IPv6, 0.0.0.0, cloud metadata (169.254.169.254, fd00:ec2::254).
- Allowed ports: default 443; proposed small allowed set {443, 8443}; user-supplied port validated against it.
- `webhookUrl` restricted to Slack/Discord webhook hostnames over HTTPS — second SSRF vector covered.
- Tests added for each case (loopback IP, private IP, link-local, unique-local, IPv4-mapped, 0.0.0.0, metadata, invalid port, webhookUrl non-Slack/Discord, webhookUrl non-HTTPS).

## Daily job idempotency & security

- **Two routes**:
  - `POST /internal/jobs/daily-run` — cron entry point, **secret header only** (compared with `crypto.timingSafeEqual`), no admin check.
  - `POST /internal/jobs/daily-run/admin` — admin manual trigger, **JWT + role admin**.
    Both call the same `jobService.runDaily()`.
- Unique `JobRun.dateKey` insert used **as a lock**; run marked `running` on insert, `completed`/`failed` on finish.
- A failed or **stale `running` (>10 min)** run can be retried safely (lock doesn't permanently block).
- Digests tracked per owner per day (`perOwnerDigests`) so a retry can never double-send.
- Internal job secret compared with `crypto.timingSafeEqual`.
- Per-item try/catch — one failing item never aborts the whole run.

## Status freshness

Stored status is denormalised and refreshed by the daily job (can be stale up to a day). Status is **recomputed on item create and update** as well. The daily job is the periodic refresher. Noted for README.

## Deployment & rollout strategy

- Must-haves: Docker Compose (API + Mongo), GitHub Actions CI (lint + tests on push/PR).
- Minimal skeleton deployed early (phase b): MongoDB Atlas free tier, Render health endpoint (`GET /health`), Vercel client skeleton.
- Full deployment polish = stretch goal.
- **Branch per phase, commit per task**; rollback = revert phase branch rather than `git reset --hard`.
- Scheduled workflow calls daily-run endpoint with cron (secret header).

## Commands needing permission to run (none before approval)

- `npm init -y` (root, /server, /client)
- `npm install`: express@5, mongoose, bcryptjs, jsonwebtoken, zod, dotenv, cors, helmet, express-rate-limit, resend, axios, react-router-dom, lucide-react, date-fns
- `npm install --save-dev`: eslint, prettier, eslint-plugin-prettier, nodemon, concurrently, vitest, @testing-library/react, @testing-library/jest-dom, jsdom, supertest, mongodb-memory-server
- `npm test` / `cd server && npm test` / `cd client && npm test`
- `docker-compose up --build`
- `git checkout -b` per phase, `git add`, `git commit`, `git push`
- `node seed.js`
- `curl` for manual endpoint verification
- `npx eslint .` / `npx prettier --check`

Verification commands after approval (relative paths):

- `cd server && npm test`
- `cd client && npm run lint && npm run build && npm test`
- `docker-compose up --build`
- `npx eslint .`

## Tasks per phase (title, subtasks, files, acceptance criteria, verification)

### Phase (a) Project setup & tooling (3h)

Tasks:

1. **Scaffold root workspace config** — root `package.json` (workspaces: `./server`, `./client`), `.gitignore`, `.env.example` (placeholder keys, no real secrets), `eslint.config.js` (ESLint recommended + Prettier), `prettier.config.js`, pin Node 22 in `engines`.
   - Files: `package.json`, `.gitignore`, `.env.example`, `eslint.config.js`, `prettier.config.js`
   - Acceptance: `npm install` at root installs both workspaces; `.env.example` committed without secrets; lint config valid.
   - Verify: `npm install` exits 0; `cat .env.example` shows no real API keys.
2. **Scaffold /server Express 5 entry** — `server/package.json`, `server.js` with Express 5 + JSON parsing + health endpoint `GET /health`, `src/config/env.js` (dotenv, validate required env), `src/config/db.js` (mongoose connection helper).
   - Files: `server/package.json`, `server.js`, `src/config/env.js`, `src/config/db.js`
   - Acceptance: `GET /health` returns 200; env validation fails loudly on missing required vars.
   - Verify: `node server.js` then curl `localhost:PORT/health` → 200 `{status: "ok"}`.
3. **Scaffold /client Vite React skeleton** — `client/package.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx` with placeholder.
   - Files: `client/package.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx`
   - Acceptance: `npm run dev` starts Vite dev server.
   - Verify: `cd client && npm run dev` then visit localhost:5173.
4. **Docker Compose + Node 22 pin** — `docker-compose.yml` (server service Node 22 + mongo service), nodemon and concurrently as devDependencies in server/package.json.
   - Files: `docker-compose.yml`, `server/package.json` (devDeps)
   - Acceptance: `docker-compose up --build` starts both containers and they can reach each other.
   - Verify: `docker-compose up --build` exits cleanly after containers healthy.

### Phase (b) Data models & auth + CI workflow (5h)

Tasks:

1. **Mongoose models** — `src/models/User.js` (email unique, passwordHash, role, webhookUrl, notifications prefs), `src/models/Item.js` (nullable expiresAt, hostname, port default 443, lastCheckedAt, lastNotifiedMilestone, status), `src/models/ItemEvent.js` (item/user/eventType/prevStatus/newStatus/metadata), `src/models/JobRun.js` (dateKey unique, status running|completed|failed, startedAt/finishedAt, stats, perOwnerDigests, error). Indexes as defined above with comments justifying each.
   - Files: `src/models/User.js`, `src/models/Item.js`, `src/models/ItemEvent.js`, `src/models/JobRun.js`
   - Acceptance: each model compiles, indexes created, field constraints match spec (expiresAt nullable).
   - Verify: `node -e` require each model; inspect mongoose schema paths.
2. **Auth service** — bcrypt hash/compare, JWT sign/verify with expiry, `hashPassword`/`comparePassword`/`signToken`/`verifyToken`.
   - Files: `src/services/authService.js`
   - Acceptance: password never stored plaintext; verifyToken rejects expired/tampered tokens.
   - Verify: unit call comparePassword on known hash → true; wrong password → false.
3. **Auth middleware + role middleware** — JWT guard (`middleware/auth.js`), admin/member check (`middleware/role.js`), async errors passed to `next()` so they reach centralized handler (Express 5 native).
   - Files: `src/middleware/auth.js`, `src/middleware/role.js`
   - Acceptance: missing/invalid token → 401; member on admin route → 403.
   - Verify: curl protected route without token → 401; with member token on admin route → 403.
4. **Centralized error handler** — `middleware/error.js` with consistent JSON shapes `{error: {code, message, details?}}`, correct codes (invalid ObjectId → 400/404, duplicate key → 409, not found → 404, 401/403), Express 5 native async error handling.
   - Files: `src/middleware/error.js`
   - Acceptance: every error path returns consistent JSON with status code; no raw stack leaks to client.
   - Verify: trigger each error class via curl and inspect body/status.
5. **Auth routes + controllers** — `POST /auth/register`, `POST /auth/login`, `GET /auth/me`; rate limiting on auth routes; helmet; CORS via env.
   - Files: `src/routes/auth.js`, `src/controllers/authController.js`
   - Acceptance: register returns JWT + user (no passwordHash); login validates credentials; me returns current user; duplicate email → 409.
   - Verify: curl register → 201 with token; curl login with wrong password → 401; curl me with token → 200 user.
6. **GitHub Actions CI workflow** — `.github/workflows/ci.yml`: install, lint, test on push/PR; Node 22 pinned; mongodb-memory-server service.
   - Files: `.github/workflows/ci.yml`
   - Acceptance: workflow valid YAML, runs on push/PR, tests use in-memory Mongo.
   - Verify: push triggers workflow (or `act` if available).

### Phase (c) Items CRUD & validation (+ Supertest) (5h)

Tasks:

1. **Zod validation schemas** — `src/validations/item.schema.js` (create: name, type, expiresAt nullable for ssl, source, criticality, owner optional set by auth, notes, renewalUrl, hostname required for ssl, port default 443; update: subset); `src/middleware/validate.js`.
   - Files: `src/validations/item.schema.js`, `src/middleware/validate.js`
   - Acceptance: invalid body → 400 with zod field details; missing hostname for ssl create → 400.
   - Verify: curl POST /items with invalid body → 400 JSON details.
2. **Item service** — `src/services/itemService.js`: create/list/get/update/delete scoped to owner (non-admins own items, admins see all), pagination (page/limit), filter (status/type/criticality), search (name), sort by soonest expiry; ItemEvent logging on create/update/delete/status change; renewal: expiresAt forward resets status + logs "renewed"; status recomputed on create and update.
   - Files: `src/services/itemService.js`
   - Acceptance: user B cannot read user A's item; admin sees all; expired→renewed status resets; pagination returns total + items.
   - Verify: create item as user A, GET it as user B → 404; GET as admin → 200.
3. **Item routes + controllers** — `GET /items`, `POST /items`, `GET /items/:id`, `PUT /items/:id`, `DELETE /items/:id`.
   - Files: `src/routes/items.js`, `src/controllers/itemController.js`
   - Acceptance: 200/201/400/404/403 correct; owner scoping enforced.
   - Verify: full CRUD lifecycle via curl; inspect `itemevents` collection for create/update rows.
4. **Supertest API tests** — `test/api/items.test.js`: auth failures (missing/invalid token → 401), validation errors (400 zod), user B cannot access user A's item → 404, admin sees all, pagination/filter/search/sort, renewal resets status.
   - Files: `test/api/items.test.js`
   - Acceptance: all test cases pass; coverage on error paths.
   - Verify: `npm test test/api/items.test.js` passes.

### Phase (d) Status engine + SSL checker + SSRF (+ tests) (6h) — RISKIEST

Tasks:

1. **Pure status engine** — `src/services/statusEngine.js`: `getStatus(expiresAt, criticality, now)` → OK/Expiring soon/Critical/Expired/Unknown; thresholds defaults 30/7/0 days; high criticality warns earlier (e.g. 45/14/0); UTC start-of-day truncation; `shouldNotify(item, milestone)` milestone helper (30/14/7/3/1/0).
   - Files: `src/services/statusEngine.js`, `test/unit/statusEngine.test.js`
   - Acceptance: boundary dates (exactly 30/7/0 days) map correctly per criticality; null expiresAt → Unknown; shouldNotify returns boolean correctly.
   - Verify: `npm test test/unit/statusEngine.test.js` passes all boundary cases.
2. **SSRF hostname validation** — validate hostname first, resolve DNS, validate resolved IP(s): loopback (127/8, ::1), private (10/8, 172.16/12, 192.168/16, fc00::/7, fe80::/10), IPv4-mapped IPv6, 0.0.0.0, cloud metadata (169.254.169.254, fd00:ec2::254). Blocklist, not allowlist. Allowed ports {443, 8443}; user port validated. `webhookUrl` restricted to Slack/Discord hostnames over HTTPS.
   - Files: `src/services/sslChecker.js` (ssrf validation fn), `test/unit/ssrf.test.js`
   - Acceptance: localhost/private/link-local/unique-local/fe80/IPv4-mapped/0.0.0.0/metadata all rejected; valid public hostname allowed; non-443 port rejected unless 8443; webhookUrl non-Slack/Discord or non-HTTPS rejected.
   - Verify: unit tests pass for each case; integration check-now with `localhost` → 400.
3. **TLS SSL checker with injectable connect** — Node built-in `tls`, `servername` for SNI, `getPeerCertificate().valid_to` → `expiresAt` source "auto"; `rejectUnauthorized:false` ONLY to inspect cert; 5s socket timeout; DNS failure, self-signed, already-expired certs → store `lastCheckError`, status recomputed from last known `expiresAt` (or Unknown if first check); **injectable `connectFn` parameter** (default `tls.connect`) so tests can fake sockets without network.
   - Files: `src/services/sslChecker.js`, `test/unit/sslChecker.test.js`
   - Acceptance: valid public host returns cert valid_to; unreachable host → lastCheckError set; `rejectUnauthorized:false` not used for actual connection security bypass beyond inspection; injectable connect used in tests.
   - Verify: check-now on `example.com` → expiresAt populated; check-now on unreachable host → lastCheckError in DB, status from last expiresAt or Unknown.
4. **"Check now" endpoint** — `POST /items/:id/check-now` rate-limited **per user**; triggers SSL re-check for ssl items; updates expiresAt/lastCheckedAt/lastCheckError/status; logs ItemEvent checked/check_failed.
   - Files: `src/routes/items.js` (add route), `src/controllers/itemController.js`
   - Acceptance: rate limit triggers 429 on burst per user; SSL item updated; non-ssl item → 400.
   - Verify: curl check-now on ssl item twice rapidly → second 429; check-now on domain item → 400.

### Phase (e) Frontend slice 1 (auth + list + form) (+ tests) (4h)

Tasks:

1. **App shell** — `src/context/AuthContext.jsx` (Context API + hooks: login/logout/register/me, JWT storage), `src/components/ProtectedRoute.jsx`, `src/components/Navbar.jsx`, `src/services/api.js` (axios/fetch wrapper with auth header).
   - Files: `src/context/AuthContext.jsx`, `src/components/ProtectedRoute.jsx`, `src/components/Navbar.jsx`, `src/services/api.js`
   - Acceptance: login stores token; protected routes redirect unauthenticated; API calls include bearer token.
   - Verify: register/login flow end-to-end in browser; refresh keeps auth.
2. **Auth pages** — `src/pages/Login.jsx`, `src/pages/Register.jsx` with form validation, error display.
   - Files: `src/pages/Login.jsx`, `src/pages/Register.jsx`
   - Acceptance: invalid credentials → inline error; success → redirect to item list.
   - Verify: submit wrong password → error message; submit valid → redirected.
3. **Item list page** — `src/pages/ItemList.jsx`: filter (status/type/criticality), search name, sort by soonest expiry, pagination, add-item button.
   - Files: `src/pages/ItemList.jsx`
   - Acceptance: filters applied server-side; pagination controls work; search narrows results.
   - Verify: set status filter → list updates; page 2 shows next page.
4. **Item form page** — `src/pages/ItemForm.jsx`: create/edit with ssl/manual toggle, hostname required for ssl, port default 443, criticality select, renewal URL.
   - Files: `src/pages/ItemForm.jsx`
   - Acceptance: create redirects to detail/list with new item; validation errors inline.
   - Verify: create ssl item without hostname → inline error; with hostname → created.
5. **Vitest + React Testing Library tests** — `test/pages/Login.test.jsx`, `test/pages/ItemList.test.jsx`, `test/pages/ItemForm.test.jsx`: auth flow, list rendering, form validation.
   - Files: `test/` (client)
   - Acceptance: tests pass, meaningful assertions.
   - Verify: `cd client && npm test` passes.

### Phase (f) Daily job + notifications (+ tests + admin trigger) (6h) — RISKY

Tasks:

1. **JobRun insert-as-lock + retry + stale takeover** — `src/services/jobService.js`: unique `dateKey` insert as lock, status running→completed|failed, per-owner digest tracking (`perOwnerDigests`), failed/stale running run (>10 min) retryable, one failing item never aborts (per-item try/catch).
   - Files: `src/services/jobService.js`, `test/api/dailyJob.test.js`
   - Acceptance: second same-day call before completion uses existing run; crashed run (running, old) can be retried; stale running (>10 min) can be taken over; per-owner digest sent once per day even on retry; single item failure doesn't abort run.
   - Verify: POST daily-run twice → second returns existing run status; simulate crash by killing process mid-run → restart picks up; set startedAt 15 min ago → new call takes over.
2. **Daily-run routes + controller** — `src/routes/internal.js`:
   - `POST /internal/jobs/daily-run` — `X-JOB-SECRET` compared with `crypto.timingSafeEqual`, no admin check.
   - `POST /internal/jobs/daily-run/admin` — JWT + role admin.
     Both call `jobService.runDaily()`.
   - Files: `src/routes/internal.js`, `src/controllers/jobController.js`
   - Acceptance: cron route without secret → 401; wrong secret → 401; admin route non-admin → 403; valid → 200 with run summary.
   - Verify: curl cron without secret → 401; with wrong secret → 401; with correct → 200; curl admin route as member → 403; as admin → 200.
3. **Notifier abstraction + email provider (Resend)** — `src/services/notifier.js` `send()` delegating to emailProvider (Resend) and webhookProvider; one grouped digest per owner per day; milestones 30/14/7/3/1/0 tracked via `lastNotifiedMilestone`; notify only on transition or milestone.
   - Files: `src/services/notifier.js`, `src/services/emailProvider.js`
   - Acceptance: digest grouped per owner (one email, not one per item); no duplicate send on retry for same owner/date.
   - Verify: mock Resend, assert `emails.send` called once per owner per date.
4. **Webhook provider** — `src/services/webhookProvider.js`: POST to user `webhookUrl` (Slack/Discord hostnames only, HTTPS); **redirects disabled**; timeout 5s; payload includes item status changes.
   - Files: `src/services/webhookProvider.js`
   - Acceptance: webhookUrl restricted to Slack/Discord hostnames over HTTPS; non-matching → rejected at validation; redirects not followed.
   - Verify: webhookUrl `https://hooks.slack.com/...` accepted; `https://evil.com` rejected; `http://hooks.slack.com` rejected; redirect response not followed.
5. **ItemEvent on status transitions** — job service logs `status_changed` events with previous/new status.
   - Files: `src/services/jobService.js` (call into itemService)
   - Acceptance: every status change in daily job creates ItemEvent.
   - Verify: inspect `itemevents` collection after daily run for status_changed rows.

### Phase (g) Frontend slice 2 (detail + Check now + dashboard) (+ tests) (4h)

Tasks:

1. **Item detail page** — `src/pages/ItemDetail.jsx`: item fields, event history table, "Check now" button for ssl items (calls check-now endpoint, refreshes item).
   - Files: `src/pages/ItemDetail.jsx`
   - Acceptance: history shows create/update/check events; Check now updates expiresAt/status; error shown if check fails.
   - Verify: open detail of ssl item, click Check now, watch expiresAt update.
2. **Dashboard page** — `src/pages/Dashboard.jsx`: counts by status, needs-attention list, expiry items grouped by week/month (no charting lib), data from `GET /dashboard/stats` aggregation endpoint.
   - Files: `src/pages/Dashboard.jsx`
   - Acceptance: status counts match DB; grouped list shows upcoming expiries.
   - Verify: refresh dashboard; counts match `GET /dashboard/stats`.
3. **Stats aggregation endpoint** — `GET /dashboard/stats` in its own route file `src/routes/dashboard.js`, aggregation pipeline for status counts + upcoming expiries; owner-scoped (admins all).
   - Files: `src/routes/dashboard.js`, `src/controllers/itemController.js` (or new dashboardController)
   - Acceptance: returns counts by status; expiry groups; respects owner scoping.
   - Verify: curl as user → only own items counted; as admin → all.
4. **Vitest + React Testing Library tests** — `test/pages/ItemDetail.test.jsx`, `test/pages/Dashboard.test.jsx`.
   - Files: `test/` (client)
   - Acceptance: tests pass, meaningful assertions.
   - Verify: `cd client && npm test` passes.

### Phase (h) Bug-fixing & coverage gaps (2h)

Tasks:

1. **Fix per-phase test findings** — resolve defects from phases (b)-(g).
   - Acceptance: full suite green.
   - Verify: `cd server && npm test` && `cd client && npm test` all pass.
2. **Close coverage gaps** — ensure webhook path equally tested as email; SSRF cases all covered; async error paths reach handler; injectable connect tested.
   - Acceptance: no untested critical path.
   - Verify: run coverage report, inspect uncovered lines.

### Phase (i) Seed script + README + CODE0_LOG (2h)

Tasks:

1. **Seed script** — `seed.js`: demo user login, items covering every status (OK/Expiring soon/Critical/Expired/Unknown), one real public SSL host, demo credentials printed.
   - Files: `seed.js`
   - Acceptance: `node seed.js` populates DB; reviewer can log in with demo creds.
   - Verify: run seed, then query counts by status.
2. **README** — description, features, tech stack, Mermaid architecture diagram, **API endpoint table**, setup/run instructions, screenshots placeholder, known limitations (incl. Resend unverified-domain limit), AI-development section.
   - Files: `README.md`
   - Acceptance: all required sections present; endpoint table accurate.
   - Verify: read README against code endpoints.
3. **CODE0_LOG.md** — maintenance task: log what was asked, what was produced, what was verified, outcome, updated per phase.
   - Files: `CODE0_LOG.md`
   - Acceptance: log exists and is current at end of each phase.
   - Verify: `cat CODE0_LOG.md` shows entries.

## Riskiest tasks (flagged)

1. **SSL checker (d)** — TLS timeouts/DNS/self-signed/expired certs. Mitigation: 5s socket timeout, per-item try/catch, `lastCheckError` storage, injectable connect for unit tests with fake sockets.
2. **SSRF protection (d)** — blocklist must cover IPv4/IPv6 reserved ranges and metadata; DNS-first + IP validation + SNI separation is subtle. Mitigation: exhaustive unit tests for each reserved range.
3. **Daily job idempotency (f)** — duplicate digests on retry; unique insert as lock with stale takeover. Mitigation: per-owner digest tracking, `crypto.timingSafeEqual`, tested by double-call same day, stale run simulation.
4. **Status thresholds (d)** — criticality-based early warnings must match spec. Mitigation: pure function + exhaustive boundary unit tests.

## Code generation split (interview readiness)

**Good candidates for Code-Zero to generate:** scaffolding/package.json/lint/Docker/compose/Actions, Mongoose model definitions, route/controller boilerplate, standard middleware (auth, role, error, validate, rateLimit), zod schemas, API service layer, README structure + Mermaid diagram, seed script skeleton.

**Write or review carefully yourself (for interview explainability):** SSL checker logic (TLS `getPeerCertificate`, timeout handling, `rejectUnauthorized:false` usage, DNS-first IP validation, SNI, injectable connect), SSRF hostname/IP validation (blocklist ranges, port allowlist, webhookUrl restriction), status engine thresholds, daily-job service (idempotency lock, stale takeover, per-owner digest tracking, per-item error isolation), auth service (bcrypt + JWT flow, token storage, role checks), notifier abstraction + Resend/webhook providers, frontend Context API + page logic, error handler contract.

## Verification (relative paths, how you verify each task yourself)

- (a) `npm install` at root installs both workspaces; `docker-compose up --build` starts API+Mongo (inspect with `docker ps`); `curl localhost:PORT/health` → 200.
- (b) curl POST /auth/register, /auth/login → JWT; DB shows bcrypt hash not plaintext; member on admin route → 403; missing token → 401.
- (c) CRUD via curl → 200/201/400/404/403; invalid body → 400 zod details; user B reading user A's item → 404; inspect `itemevents` collection.
- (d) `npm test` unit tests for status engine boundaries + SSRF cases + SSL checker; check-now on `example.com` → `expiresAt` = cert valid_to source "auto"; check-now on `localhost`/`169.254.169.254` → rejected (SSRF); unreachable host → `lastCheckError` set, status from last expiresAt or Unknown.
- (e) `cd client && npm test` auth + list + form flows; JWT stored; protected route redirects unauthenticated.
- (f) `POST /internal/jobs/daily-run` twice same day → second is idempotent (no duplicate digest per owner); inspect `jobruns` for status completed/failed and `perOwnerDigests`; one bad item doesn't abort (stats failures > 0, status completed); missing/wrong `X-JOB-SECRET` → 401; non-admin on admin route → 403; webhookUrl non-Slack/Discord → rejected; redirects disabled.
- (g) Dashboard shows status counts; item list filters/searches/sorts/paginates; detail page shows event history; "Check now" triggers SSL re-check; stats aggregation respects owner scoping.
- (h) `cd server && npm test` && `cd client && npm test` full suite green; coverage gaps closed; webhook path tested as thoroughly as email.
- (i) `node seed.js` populates demo data; reviewer logs in with demo creds; README complete; `CODE0_LOG.md` current.

Declared verification commands (the only commands runnable after approval):

- `cd server && npm test`
- `cd client && npm run lint && npm run build && npm test`
- `docker-compose up --build`
- `npx eslint .`

## Rollback / undo

Plan-only now: nothing to undo. Once building, rollback = revert the phase branch (branch per phase, commit per task). No `git reset --hard` needed.

## Done when

All phases (a)-(i) complete, full Jest + Supertest (server) and Vitest (client) suites pass, `docker-compose up --build` works, GitHub Actions lint+tests pass on push/PR, client build succeeds, README complete with API endpoint table, CODE0_LOG.md current, and you can explain every part of the implementation in an interview.

## Changes from previous version (v1 → v2)

1. **Node version**: changed to **Node 22** (Node 20 is EOL) in Dockerfile, CI, engines.
2. **Daily job auth conflict fixed**: two routes — cron route `POST /internal/jobs/daily-run` (secret header only, `timingSafeEqual`), admin route `POST /internal/jobs/daily-run/admin` (JWT + role). Both call same `jobService.runDaily()`. Tests updated.
3. **Time budget**: made consistent at ~40 focused hours including 3h buffer. Specific cuts: absorbed separate testing phase into feature phases; merged deployment skeleton into auth phase (b); dropped stretch polish from count.
4. **Deployment skeleton moved to phase (b)** right after auth, so CI runs early (GitHub Actions workflow created in (b)). MongoDB Atlas + Render health + Vercel skeleton set up early.
5. **Supertest tests added to auth and items CRUD phases**: auth failures (401/409), validation errors (400), user B cannot access user A's item → **404** (not 403).
6. **Dependencies**: added `vitest`, `@testing-library/react`, `jsdom` for client; chose **Express 5** for native async error handling (no `express-async-handler`).
7. **Command permissions expanded**: approved list now includes `npm install`, `git checkout -b` / `git add` / `git commit` / `git push`, `node seed.js`, `curl`, plus the four test/lint/build commands.
8. **Stale running JobRun defined**: `status: running` older than **10 minutes** can be taken over by a new call (updates existing document, resets `startedAt`, continues).
9. **SSL subsequent check failures**: keep last known `expiresAt`, update `lastCheckError`, `lastCheckedAt`, recompute status; only first failed check leaves `expiresAt` null.
10. **sslChecker injectable connect**: accepts optional `connectFn` parameter (default `tls.connect`) so tests can fake sockets without network.
11. **Admin manual job trigger moved into daily-job phase (f)** as the separate admin route.
12. **Outgoing webhook requests disable redirects**; rate-limit "Check now" **per user**; `/dashboard/stats` in its own route file `src/routes/dashboard.js`.
