# Code0 Development Log — ExpiryWatch

This log records the specific development activities where **Code0** (`frigga.code0`) was used during the planning and construction of **ExpiryWatch**, including what was requested, what Code0 assisted with, what was independently verified, and the final outcome.

---

### Activity 1 — Project Scaffolding & Tooling Setup (Phase a)

- **What was asked:** Generate the monorepo workspace layout (`/server` Express 5 + `/client` Vite React), ESLint 9 flat config + Prettier rules, `.env.example`, and Node 22 Docker Compose setup.
- **How Code0 helped:** Drafted the initial workspace `package.json`, `eslint.config.js`, `prettier.config.js`, and `docker-compose.yml` structure so both workspaces share unified linting and formatting rules.
- **Independent verification:** Audited `package.json` dependency versions (`globals` range corrected from `^25.15.0` to `^15.15.0`), verified `.env.example` contains zero real secrets, ran `npm install`, `npm run lint`, `npm --workspace=client run build`, and verified `GET /health` returns `200 { status: "ok" }`.
- **Outcome:** Clean monorepo baseline with zero lint/format errors and verified Express 5 + Vite boot.

---

### Activity 2 — Mongoose Schemas, Auth, & Express 5 Error Handling (Phase b)

- **What was asked:** Implement `User`, `Item`, `ItemEvent`, and `JobRun` Mongoose schemas with indexes, JWT/bcrypt auth service, and a centralized error handler returning consistent JSON shapes (`{ error: { code, message, details? } }`).
- **How Code0 helped:** Generated schema boilerplate, auth middleware, and error mapper skeletons for Mongoose `CastError`, duplicate-key (`11000`), and Zod validation failures.
- **Independent verification:** Independently reviewed index justifications, confirmed `registerUser` always forces `role: 'member'` (preventing privilege escalation), fixed Express 5 read-only `req.query` handling in `validate.js` (`req.validatedQuery`), and wrote Supertest integration tests (`server/test/api/auth.test.js`) covering 401/409/400 paths against `mongodb-memory-server`.
- **Outcome:** 8/8 auth & error-handling tests pass; `passwordHash` is never serialized in responses.

---

### Activity 3 — Pure Status Engine, SSRF Protection, & TLS SSL Checker (Phase d)

- **What was asked:** Design and review the UTC start-of-day status threshold engine, DNS-first SSRF blocklist for TLS checks (`sslChecker.js`), and injectable `connectFn` testing pattern.
- **How Code0 helped:** Helped scaffold the CIDR/IPv6 matching structure and `tls.connect` callback skeleton with timeout cleanup and `ItemEvent` logging (`checked` / `check_failed`).
- **Independent verification:** Manually audited every IPv4 and IPv6 reserved/metadata range (`127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254.169.254`, `::1`, `fc00::/7`, `fe80::/10`, `::ffff:0:0/96`, `fd00:ec2::254`), verified DNS resolves _before_ connecting to the validated IP while preserving original `servername` (SNI), verified `rejectUnauthorized: false` still rejects untrusted/self-signed certs via `socket.authorized === false`, and wrote unit + integration tests (`statusEngine.test.js`, `ssrf.test.js`, `sslChecker.test.js`, `checkNow.test.js`).
- **Outcome:** 17/17 status/SSRF/SSL tests pass, including burst rate-limiting (`429`) and SSRF rejection (`400`) on `localhost`.

---

### Activity 4 — Daily Job Idempotency & Notification Providers (Phase f)

- **What was asked:** Implement the `JobRun` insert-as-lock daily job runner with stale lock takeover (`>10 min`), per-owner digest deduplication, Resend email provider, and redirect-safe Slack/Discord webhook provider.
- **How Code0 helped:** Generated the `emailProvider.js` HTML/text digest builder, `webhookProvider.js` Axios configuration (`maxRedirects: 0`), and `internal.js` route skeleton.
- **Independent verification:** Verified `crypto.timingSafeEqual` checks equal buffer lengths before comparison, confirmed separate cron (`X-JOB-SECRET`) and admin (`JWT + role`) routes both call `jobService.runDaily()`, and caught a real race bug during testing where `JobRun.create` ran before Mongoose's async `unique` index finished building — fixed by awaiting `JobRun.init()` inside `acquireJobRunLock`.
- **Outcome:** Daily job idempotency, stale takeover, per-item error isolation, Resend digest, and webhook no-redirect behavior all verified via automated tests.

---

### Activity 5 — React UI Components, Vitest Suite, & Documentation (Phases e, g, i)

- **What was asked:** Build React pages (`Login`, `Register`, `Dashboard`, `ItemList`, `ItemForm`, `ItemDetail`), Context API auth state, Vitest + React Testing Library tests, `seed.js`, and `README.md`.
- **How Code0 helped:** Scaffolded page layouts, `AuthContext.jsx` token persistence, and initial React Testing Library test specs.
- **Independent verification:** Fixed a Node 26 jsdom `localStorage` test environment issue in `client/test/setup.js`, verified server-side filter/pagination query params, confirmed `Dashboard.jsx` matches `/dashboard/stats` aggregation output without adding a charting library, and ran the full test + lint + Vite production build suite.
- **Outcome:** All 6 client test files (7 tests) and 10 server test files (42 tests) pass, ESLint passes with zero errors, and `vite build` succeeds cleanly.
