# ExpiryWatch

**ExpiryWatch** is a full-stack MERN application built to track SSL/TLS certificates, domains, API keys, SaaS subscriptions, and software licenses before they silently expire. It pairs a criticality-aware expiration engine and SSRF-hardened TLS certificate inspector with grouped email digests over Gmail SMTP, scoped CI/CD Push & Read APIs, and Clerk-backed authentication.

- **Live Web App (Vercel):** https://frigga-cloud-6yf9.vercel.app
- **API Backend (Render):** https://frigga-cloud.onrender.com (`GET /health`)

---

## Table of Contents

1. [Screenshots & Demonstration](#screenshots--demonstration)
2. [Features & Functionality](#features--functionality)
3. [Technologies Used](#technologies-used)
4. [Application Architecture](#application-architecture)
5. [Setup & Installation](#setup--installation)
6. [Running the Application](#running-the-application)
7. [API Reference & Push API](#api-reference--push-api)
8. [AI Development Experience (Code0)](#ai-development-experience-code0)
9. [Known Limitations](#known-limitations)

---

## Screenshots & Demonstration

### Expiry Dashboard (`/dashboard`)

Portfolio health score ring, status summary cards (`Total`, `OK`, `Expiring soon`, `Critical`, `Expired`, `Unknown`), **Needs Attention** priority feed, and upcoming renewal timeframe buckets.

![Expiry Dashboard](./docs/screenshots/dashboard.jpg)

### Tracked Items Inventory (`/items`)

Searchable, filterable, and sortable asset table across SSL certificates, domains, API keys, subscriptions, and software licenses (including API-managed item badges).

![Tracked Items Inventory](./docs/screenshots/items.jpg)

### Notification Settings (`/settings`)

Configurable Gmail SMTP digest toggle, `Daily` / `Weekly` / `Monthly` cadence selector, custom notification delivery email override, and **Send test email** verification.

![Notification Settings](./docs/screenshots/settings.png)

### Integrations Hub (`/integrations`) & Push API Keys (`/settings/api-keys`)

Cloud discovery roadmap alongside active scoped `ew_live_` API key management (`Push items` / `Read items` permissions, 14-day usage analytics, and ready-to-copy cURL / GitHub Actions snippets).

|                     Integrations Hub                     |                   Scoped API Keys                   |
| :------------------------------------------------------: | :-------------------------------------------------: |
| ![Integrations Hub](./docs/screenshots/integrations.png) | ![Scoped API Keys](./docs/screenshots/api-keys.png) |

### Quick End-to-End Walkthrough

You can verify every workflow live at **https://frigga-cloud-6yf9.vercel.app** or locally after running `npm run seed && npm run dev`:

1. **Authenticate (`/login` / `/register`):** Sign in with Google OAuth or email/password via Clerk and exchange the session cleanly via `POST /auth/clerk`.
2. **Fleet Overview (`/dashboard`):** Inspect portfolio health, **Needs Attention** items, and upcoming timeframe buckets.
3. **Filter & Inspect (`/items` → `/items/:id`):** Filter by `SSL`, `API Key`, `Domain`, or `Subscription`, open an SSL asset (`example.com:443`), and click **Check now** to fetch live TLS certificate expiration and log an **Event History** entry.
4. **Notification Settings & Live Email Test (`/settings`):** Choose `Daily` / `Weekly` / `Monthly`, set a custom delivery email via **Change email**, and click **Send test email** via Gmail SMTP.
5. **CI/CD Push & Read API (`/integrations` → `/settings/api-keys`):** Create a scoped `ew_live_` key, test it via **Test this key** (`GET /v1/verify`), push an item with `curl`, and monitor usage in the UI.

---

## Screenshots & Demonstration

### Expiry Dashboard (`/dashboard`)

Portfolio health score ring, status summary cards (`Total`, `OK`, `Expiring soon`, `Critical`, `Expired`, `Unknown`), **Needs Attention** priority feed, and upcoming renewal timeframe buckets.

![Expiry Dashboard](./docs/screenshots/dashboard.jpg)

### Tracked Items Inventory (`/items`)

Searchable, filterable, and sortable asset table across SSL certificates, domains, API keys, subscriptions, and software licenses (including API-managed item badges).

![Tracked Items Inventory](./docs/screenshots/items.jpg)

### Notification Settings (`/settings`)

Configurable Gmail SMTP digest toggle, `Daily` / `Weekly` / `Monthly` cadence selector, custom notification delivery email override, and **Send test email** verification.

![Notification Settings](./docs/screenshots/settings.png)

### Integrations Hub (`/integrations`) & Push API Keys (`/settings/api-keys`)

Cloud discovery roadmap alongside active scoped `ew_live_` API key management (`Push items` / `Read items` permissions, 14-day usage analytics, and ready-to-copy cURL / GitHub Actions snippets).

|                     Integrations Hub                     |                   Scoped API Keys                   |
| :------------------------------------------------------: | :-------------------------------------------------: |
| ![Integrations Hub](./docs/screenshots/integrations.png) | ![Scoped API Keys](./docs/screenshots/api-keys.png) |

### Quick End-to-End Walkthrough

You can verify every workflow live at **https://frigga-cloud-6yf9.vercel.app** or locally after running `npm run seed && npm run dev`:

1. **Authenticate (`/login` / `/register`):** Sign in with Google OAuth or email/password via Clerk and exchange the session cleanly via `POST /auth/clerk`.
2. **Fleet Overview (`/dashboard`):** Inspect portfolio health, **Needs Attention** items, and upcoming timeframe buckets.
3. **Filter & Inspect (`/items` → `/items/:id`):** Filter by `SSL`, `API Key`, `Domain`, or `Subscription`, open an SSL asset (`example.com:443`), and click **Check now** to fetch live TLS certificate expiration and log an **Event History** entry.
4. **Notification Settings & Live Email Test (`/settings`):** Choose `Daily` / `Weekly` / `Monthly`, set a custom delivery email via **Change email**, and click **Send test email** via Gmail SMTP.
5. **CI/CD Push & Read API (`/integrations` → `/settings/api-keys`):** Create a scoped `ew_live_` key, test it via **Test this key** (`GET /v1/verify`), push an item with `curl`, and monitor usage in the UI.

---

## Features & Functionality

- **Landing Experience & Integrations Hub:** Clean onboarding landing page at `/` and an `/integrations` hub featuring active CI/CD Push & Read API integration alongside upcoming cloud connector previews.
- **Clerk Core 3 + Google OAuth & JWT Session Exchange:** Uses Clerk (`@clerk/react` + `@clerk/express`) for email/password, MFA/reset flows, and Google OAuth, exchanging verified Clerk session tokens at `POST /auth/clerk` for ExpiryWatch JWTs (with `bcryptjs` + `jsonwebtoken` fallback). Supports `member` (owner-scoped) and `admin` roles.
- **Fleet Health Dashboard (`/dashboard`):** MongoDB aggregation summaries across `Total`, `OK`, `Expiring soon`, `Critical`, `Expired`, and `Unknown` statuses, a health ring visualization, a **Needs Attention** priority list, and upcoming renewal timeframe buckets (`Overdue`, `Due within 7 days`, `Due 8-30 days`, `Due 30+ days`, `Pending SSL check`).
- **Tracked Asset Management (`/items`, `/items/:id`):** Full CRUD for `ssl`, `domain`, `api_key`, `subscription`, and `other` assets with `low` / `medium` / `high` criticality, renewal URLs, notes, server-side search, multi-filter toolbar (`status`, `type`, `criticality`), soonest-expiry sorting, and pagination.
- **Criticality-Aware Status Engine:** Deterministic UTC start-of-day calculation across all creation, update, TLS inspection, ingest, and background job paths:
  - **Low / Medium criticality:** `Expiring soon` ≤ 30 days, `Critical` ≤ 7 days, `Expired` ≤ 0 days.
  - **High criticality:** `Expiring soon` ≤ 45 days, `Critical` ≤ 14 days, `Expired` ≤ 0 days.
- **Live & Scheduled SSL/TLS Inspection:** Connects via Node's native `tls` module to extract `getPeerCertificate().valid_to` and update `expiresAt`. Protected against SSRF via DNS-first hostname resolution, IPv4 & IPv6 private/loopback/link-local/metadata blocklists, strict allowed ports (`443`, `8443`), SNI preservation, `5s` socket timeouts, and per-user rate limiting.
- **Gmail SMTP Digests, Custom Delivery Email & Cadence Controls (`/settings`):**
  - Idempotent daily job (`JobRun` unique `dateKey` lock with `>10 min` stale takeover) groups due items into one calm summary per owner.
  - Supports **Digest Frequency** cooldown (`daily`, `weekly`, `monthly`), an optional two-step custom notification email (`notifications.emailAddress`) independent of login email, and a **Send test email** verification button powered by Gmail SMTP (`nodemailer`).
- **Scoped Push & Read API (`/settings/api-keys`):** Mint up to 5 active `ew_live_` keys (SHA-256 hashed at rest, full token shown once) with granular `ingest` and/or `read` scopes, 14-day per-key usage telemetry charts (`ApiKeyUsage`), idempotent `(owner, externalId)` batch upserts (max 50 items), and strict ISO-8601 validation.
- **Audit Event History:** Records `ItemEvent` entries (`created`, `updated`, `renewed`, `status_changed`, `checked`, `check_failed`) rendered as a timeline on every item's detail view.

---

## Technologies Used

| Layer                   | Stack & Libraries                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**            | React 19, React Router 7, Context API + Hooks, `@clerk/react`, Axios, `date-fns`, `lucide-react`, Vite 6, Satoshi CSS design system (Light & Dark modes) |
| **Backend**             | Node.js 22+, Express 5, Mongoose 8, Zod, `@clerk/express`, `bcryptjs`, `jsonwebtoken`, `nodemailer` (Gmail SMTP), `helmet`, `cors`, `express-rate-limit` |
| **Database**            | MongoDB (Mongoose schemas with compound and partial unique indexes: `User`, `Item`, `ItemEvent`, `JobRun`, `ApiKey`, `ApiKeyUsage`)                      |
| **Testing & Quality**   | Vitest 3, Supertest 7, `mongodb-memory-server`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, ESLint 9, Prettier                     |
| **DevOps & Deployment** | Docker & Docker Compose, GitHub Actions CI (`.github/workflows/ci.yml`), Vercel (SPA), Render (Node API)                                                 |

---

## Application Architecture

```mermaid
flowchart LR
  User["React 19 Client - Vite and Vercel"] -->|OAuth and Email Auth| Clerk["Clerk Identity"]
  User -->|Bearer JWT API Calls| API["Express 5 API Server"]
  CI["CI Pipelines and Scripts"] -->|API Key Bearer or X-API-Key| API
  Cron["Scheduled Cron or Admin"] -->|Job Secret or Admin JWT| API

  API --> MW["CORS, Helmet, RateLimit, Auth and Zod"]
  MW --> Services["Item, Ingest, PublicAPI, Dashboard and Job Services"]
  Services --> Mongo[(MongoDB Database)]
  Services -->|DNS SSRF Guard and TLS SNI| TargetTLS["External TLS Host - Ports 443 or 8443"]
  Services -->|HTML Digest and Test Emails| GmailSMTP["Gmail SMTP via Nodemailer"]
```

### Authentication & Verification Flow

```mermaid
sequenceDiagram
  participant Browser as React Client
  participant Clerk as Clerk Identity
  participant API as Express API
  participant DB as MongoDB

  Browser->>Clerk: Sign in with Email or Google OAuth
  Clerk-->>Browser: Clerk Session JWT
  Browser->>API: POST /auth/clerk with Clerk token
  API->>Clerk: Verify token and fetch primary email
  API->>DB: Find or provision User by clerkId or email
  API-->>Browser: ExpiryWatch App JWT and User profile
```

### Project Layout

```text
├── client/                       # React 19 + Vite 6 frontend workspace
│   ├── src/
│   │   ├── components/           # Navbar, Modal, ProtectedRoute, StatusBadge, ThemeToggle, GoogleAuthButton, auth/*
│   │   ├── context/              # AuthContext (JWT + Clerk exchange), ClerkBridgeContext
│   │   ├── hooks/                # useFinishSignIn, useResumeClerkSession
│   │   ├── pages/                # Landing, Dashboard, ItemList, ItemForm, ItemDetail, Integrations, Settings, SettingsApiKeys, auth pages
│   │   ├── services/             # Axios instance with VITE_BACKEND_URL / dev proxy resolution
│   │   └── utils/                # assetTypes, clerkErrors, dateFormat, theme
│   └── test/                     # Vitest + React Testing Library specs (14 files, 49 tests)
├── server/                       # Node.js 22 + Express 5 backend workspace
│   ├── scripts/                  # dedupe-external-ids.js migration utility
│   └── src/
│       ├── config/               # env.js validation + MongoDB connection
│       ├── controllers/          # auth, item, dashboard, job controllers
│       ├── middleware/           # auth, apiKeyAuth, role, validate, rateLimit, error handler
│       ├── models/               # User, Item, ItemEvent, JobRun, ApiKey, ApiKeyUsage
│       ├── routes/               # auth, items, dashboard, internal, api-keys, ingest, public (/v1)
│       ├── services/             # auth, item, ingest, publicApi, apiKeyUsage, dashboard, statusEngine, sslChecker, job, notifier, emailProvider, webhookProvider
│       ├── utils/                # AppError, isoDate, urlValidation
│       └── validations/          # Zod schemas for auth, items, queries
│   └── test/                     # Unit + Supertest/mongodb-memory-server API suites (14 files, 100 tests)
├── seed.js                       # Seeds demo member/admin accounts and sample assets across all 5 statuses
├── docker-compose.yml            # Express API + MongoDB 7 compose setup
├── CODE0_LOG.md                  # Honest activity log for Code0 + QA contributions
└── .github/workflows/ci.yml      # Automated lint, server tests, client tests, and client build
```

---

## Setup & Installation

### Prerequisites

- **Node.js 22+** (LTS) and **npm**
- **MongoDB** (local MongoDB server, Docker container via `docker-compose`, or MongoDB Atlas connection URI)
- **Gmail App Password** _(optional locally; required to send live emails)_ — enable 2-Step Verification on your Gmail account and create a 16-letter App Password under Google Account Security.
- **Clerk Keys** _(required for Google OAuth and Clerk-managed sign-in/sign-up; local JWT registration/login works in headless backend tests without Clerk)._

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Quick-Genius/Frigga_cloud.git
cd Frigga_cloud
npm install
```

### 2. Configure Environment Variables

Copy the example template and create `.env` (or separate `server/.env` and `client/.env` files):

```bash
cp .env.example .env
```

Key environment variables:

| Variable                                     | Workspace | Description                                                                                |
| -------------------------------------------- | --------- | ------------------------------------------------------------------------------------------ |
| `PORT`                                       | Server    | Backend HTTP port (`5001` recommended on macOS to avoid AirPlay on `5000`)                 |
| `MONGO_URI`                                  | Server    | MongoDB connection string                                                                  |
| `JWT_SECRET`                                 | Server    | Secret for signing ExpiryWatch session JWTs                                                |
| `JOB_SECRET`                                 | Server    | Secret expected in `X-JOB-SECRET` header for cron trigger                                  |
| `CLIENT_URL`                                 | Server    | Allowed CORS origins (comma-separated, e.g. `http://localhost:5173`)                       |
| `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Server    | Clerk keys used to verify Clerk tokens and provision accounts                              |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE`    | Server    | Gmail SMTP settings (`smtp.gmail.com`, `465`, `true`)                                      |
| `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM`      | Server    | Gmail address, 16-letter Google App Password, and display `From` header                    |
| `TRUST_PROXY`                                | Server    | Reverse-proxy hop count (`1` on Render/Railway/Heroku; leave empty locally)                |
| `PUBLIC_API_IP_LIMIT_PER_MIN`                | Server    | Per-IP rate limit on `/v1/*` (default `300`)                                               |
| `MAX_ITEMS_PER_ACCOUNT`                      | Server    | Hard item cap per user account (default `5000`)                                            |
| `VITE_BACKEND_URL`                           | Client    | Backend origin used by Vite dev proxy and production builds (e.g. `http://localhost:5001`) |
| `VITE_API_URL`                               | Client    | API base override (`/api` in dev uses Vite proxy; direct backend URL in prod if set)       |
| `VITE_CLERK_PUBLISHABLE_KEY`                 | Client    | Clerk publishable key for the React frontend                                               |

> Keep `.env`, `server/.env`, and `client/.env` out of git (all are ignored by `.gitignore`).

---

## Running the Application

### 1. Development Mode (Backend + Frontend)

```bash
npm run dev
```

- **Frontend:** `http://localhost:5173` (proxies `/api/*` to `VITE_BACKEND_URL`)
- **Backend API:** `http://localhost:5001` (`GET http://localhost:5001/health` returns `200 OK`)

### 2. Seed Demo Data

Populate sample member and admin accounts plus assets covering every status (`Expired`, `Critical`, `Expiring soon`, `OK`, `Unknown`) and a live TLS target (`example.com:443`):

```bash
npm run seed
```

Seeded accounts:

- **Member:** `demo@expirywatch.dev` / `DemoPass123!`
- **Admin:** `admin@expirywatch.dev` / `AdminPass123!`

### 3. Docker Compose (API + MongoDB)

```bash
docker-compose up --build
```

### 4. Tests, Linting, Formatting & Build

```bash
# Run all server (14 files, 100 tests) and client (14 files, 49 tests) suites -> 28 files, 149 tests
npm test

# Server coverage report
npm --workspace=server run test:coverage

# ESLint + Prettier check + Vite production bundle
npm run lint
npm run format:check
npm run build
```

---

## API Reference & Push API

> Backend endpoints are mounted at root (`/v1/...`, `/items`, `/auth`, etc.). In Vite dev (`http://localhost:5173`), `/api/*` proxies to the backend with `/api` stripped.

### Core Application Endpoints

| Method   | Endpoint                         | Auth             | Description                                                                                       |
| -------- | -------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| `GET`    | `/health`                        | Public           | Health check (`200 { status: "ok" }`)                                                             |
| `POST`   | `/auth/register`                 | Public           | Register a member account, returns JWT + user                                                     |
| `POST`   | `/auth/login`                    | Public           | Authenticate with email/password, returns JWT + user                                              |
| `POST`   | `/auth/clerk`                    | Clerk Token      | Exchange Clerk session token for ExpiryWatch JWT                                                  |
| `GET`    | `/auth/me`                       | JWT / Clerk      | Fetch current user profile                                                                        |
| `PATCH`  | `/auth/me`                       | JWT / Clerk      | Update notification toggle, `emailAddress` override, and `frequency` (`daily`/`weekly`/`monthly`) |
| `POST`   | `/auth/me/test-email`            | JWT / Clerk      | Send a Gmail SMTP test email to the configured notification inbox                                 |
| `GET`    | `/dashboard/stats`               | JWT / Clerk      | Status counts, `needsAttention`, and upcoming renewal buckets                                     |
| `GET`    | `/items`                         | JWT / Clerk      | Search, filter, sort, and paginate tracked items                                                  |
| `POST`   | `/items`                         | JWT / Clerk      | Create tracked item (`ssl` requires `hostname`; non-SSL requires `expiresAt`)                     |
| `GET`    | `/items/:id`                     | JWT / Clerk      | Item details + latest 50 `ItemEvent` records (owner-scoped `404`)                                 |
| `PUT`    | `/items/:id`                     | JWT / Clerk      | Update item (`expiresAt` moving forward records `renewed` and resets milestones)                  |
| `DELETE` | `/items/:id`                     | JWT / Clerk      | Delete item and cascade-delete its `ItemEvent` history                                            |
| `POST`   | `/items/:id/check-now`           | JWT + Rate Limit | Run SSRF-guarded live TLS certificate check for an SSL item                                       |
| `POST`   | `/internal/jobs/daily-run`       | `X-JOB-SECRET`   | Cron endpoint guarded by `crypto.timingSafeEqual`                                                 |
| `POST`   | `/internal/jobs/daily-run/admin` | JWT + `admin`    | Manual admin trigger for `runDaily()`                                                             |

### Push & Read API (`/v1/*`)

> **Metadata-only security notice:** Send **expiry metadata only** (`name`, `externalId`, `type`, `hostname`, `expiresAt`, `criticality`). Never send secret values, private keys, or API tokens to ExpiryWatch.

- **Key format & storage:** `ew_live_` + 32 random bytes (`base64url`). Stored only as a SHA-256 hash; full token is revealed once at creation, with the 12-character `keyPrefix` kept for display.
- **Scopes & Auth headers:** Pass `Authorization: Bearer ew_live_...` or `X-API-Key: ew_live_...`. `ingest` permits `POST /v1/ingest/items`; `read` permits `GET /v1/items` and `GET /v1/summary`. User JWTs are rejected on `/v1/ingest/*` and `/v1/summary`.
- **Rate limits & caps:** Max **5 active keys** per user; **60 req/min per key** for ingest; **120 req/min per key** for reads (`429` + `Retry-After`); **300 req/min per IP** (`PUBLIC_API_IP_LIMIT_PER_MIN`); max **50 items** per batch; strict ISO-8601 date validation (`YYYY-MM-DD` or timezone-aware ISO timestamps); idempotent upsert by `(owner, externalId)`.

| Method   | Endpoint                 | Auth          | Purpose                                                                                                                  |
| -------- | ------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `POST`   | `/v1/api-keys`           | JWT / Clerk   | Create scoped `ew_live_` key (`{ name, scopes }`)                                                                        |
| `GET`    | `/v1/api-keys`           | JWT / Clerk   | List active keys with scopes and usage totals                                                                            |
| `GET`    | `/v1/api-keys/:id/usage` | JWT / Clerk   | Daily request/item/failure counts (`?days=14`, max `90`)                                                                 |
| `DELETE` | `/v1/api-keys/:id`       | JWT / Clerk   | Owner-scoped revocation (`revokedAt`)                                                                                    |
| `POST`   | `/v1/ingest/items`       | key: `ingest` | Upsert 1 object or array of 1–50 items (`200`, `207` partial, `422` all failed)                                          |
| `GET`    | `/v1/items`              | key: `read`   | Filterable list (`status`, `type`, `criticality`, `externalId`, `search`, `expiringWithinDays`, `page`, `limit`, `sort`) |
| `GET`    | `/v1/summary`            | key: `read`   | Status counts, `ok` health flag, and next expiry                                                                         |
| `GET`    | `/v1/verify`             | any valid key | Verify that an `ew_live_` key is active, check granted scopes, and count items in scope                                  |

#### cURL Example

```bash
# Push or update items (idempotent by externalId)
curl --fail-with-body -sS -X POST "http://localhost:5001/v1/ingest/items" \
  -H "Authorization: Bearer ew_live_..." \
  -H "Content-Type: application/json" \
  -d '[{"externalId":"prod-api-key-1","name":"Payments API key","type":"api_key","expiresAt":"2027-09-01","criticality":"high"}]'

# Read summary / expiring items (requires "read" scope)
curl -sS "http://localhost:5001/v1/summary" -H "X-API-Key: ew_live_..."
curl -sS "http://localhost:5001/v1/items?expiringWithinDays=30&status=Critical" -H "X-API-Key: ew_live_..."
```

#### GitHub Actions Snippet

```yaml
- name: Push expiries to ExpiryWatch
  env:
    EXPIRYWATCH_API_KEY: ${{ secrets.EXPIRYWATCH_API_KEY }}
    EXPIRYWATCH_URL: ${{ vars.EXPIRYWATCH_URL }}
  run: |
    curl --fail-with-body -sS -X POST "$EXPIRYWATCH_URL/v1/ingest/items" \
      -H "Authorization: Bearer $EXPIRYWATCH_API_KEY" \
      -H "Content-Type: application/json" \
      -d @expiries.json | tee result.json
    jq -e '.summary.failed == 0' result.json
```

### Product Vision (Cloud Discovery Roadmap)

The `/integrations` hub previews zero-maintenance read-only cloud connectors planned alongside the Push API:

- **AWS:** Cross-account IAM `AssumeRole` + `ExternalId` for ACM certificates and Route 53 domains.
- **GCP:** Scoped read-only Service Account for Cloud Domains and Certificate Manager.
- **Azure:** Multi-tenant read-only Enterprise App registration for Key Vault and App Service certificates.

---

## AI Development Experience (Code0)

I used the **Code0 VS Code Extension (`frigga.code0`)** during development to plan the architecture, structure security audits, and scaffold/build the Push API and Integrations workflows. Rather than accepting generated code blindly, every Code0 output was reviewed line by line, hardened against edge cases (Express 5 read-only `req.query`, SSRF IPv6 ranges, atomic DB writes, dark-mode accessibility), and validated with automated Vitest + Supertest suites.

When Code0 hit its OpenRouter daily request quota (`87/50`) partway through building the Push API feature, I completed the remaining frontend wiring, bug fixes, full QA hardening, Gmail SMTP migration, and test expansion with **Gemini / Antigravity**.

### Specific Code0 Development Tasks (4 Documented Activities)

1. **Multi-Phase Architecture & Schema Planning (`plan.md`, `.code0/tasks/...`)**
   - **How Code0 helped:** Generated the phased build plan (`a`–`i`), Mongoose model schemas and compound index design (`User`, `Item`, `ItemEvent`, `JobRun`), UTC start-of-day criticality threshold spec, and SSRF defense checklist.
   - **Independent verification:** Audited Express 5 request handling and SSRF rules manually; discovered `req.query` is read-only in Express 5 (requiring `req.validatedQuery`) and expanded IPv6 SSRF checks (`::ffff:0:0/96`, `fc00::/7`, `fe80::/10`, `fd00:ec2::254`) before coding.
   - **Outcome:** Established a clear, maintainable blueprint with zero scope creep.

2. **Codebase Security Audit & Edge-Case Checklist**
   - **How Code0 helped:** Structured a security audit checklist covering consistent error envelopes, owner-scoped authorization (`404` vs `403` ID-enumeration leakage), JWT `sub` validation, webhook redirect safety, and `JobRun` retry deduplication.
   - **Independent verification:** Wrote and ran Supertest integration cases in `server/test/api/securityAndEdgeCases.test.js` verifying malformed ObjectId `sub` claims return `401` (not `400 CastError`), webhook clients enforce `maxRedirects: 0`, and daily job retries preserve `perOwnerDigests`.
   - **Outcome:** Closed auth, redirect, and idempotency edge cases cleanly under automated test coverage.

3. **Push API & Scoped API Keys Backend Scaffolding (`ApiKey`, `apiKeyAuth`, `ingestService`)**
   - **How Code0 helped:** Drafted the SHA-256 `ApiKey` model, timing-safe auth middleware, `/v1/api-keys` CRUD router, `/v1/ingest` batch upsert service, and initial Supertest specs before hitting the OpenRouter quota limit.
   - **Independent verification:** Ran ESLint + Supertest and inspected every line, catching and fixing 6 real bugs: `/v1/ingest` mounted `/` instead of `/items` (`404`), duplicate `keyHash` indexes + exposed `keyHash` in `toJSON`, an out-of-scope `app` `ReferenceError` in the test file, missing `renewalUrl`/field length validations, non-atomic `lastUsedAt` throttling, and daily job skipping `source: 'api'` SSL items.
   - **Outcome:** Turned the draft into a production-hardened Push/Read API backed by passing Supertest suites (`apiKeysIngest.test.js`, `apiHardening.test.js`).

4. **Integrations Hub & API Keys UI Pages (`Integrations.jsx`, `SettingsApiKeys.jsx`)**
   - **How Code0 helped:** Generated initial React layouts for `/integrations` (active Push API card + upcoming cloud connectors) and `/settings/api-keys` (key creation, active list, cURL & GitHub Actions snippets).
   - **Independent verification:** Audited routing, UX, and styling; wired missing routes in `App.jsx` and navigation links in `Navbar.jsx` / `Settings.jsx`, replaced `window.confirm` with accessible `Modal` dialogs for one-time key display and revocation, added dark-mode CSS parity, and wrote React Testing Library specs (`Integrations.test.jsx`, `SettingsApiKeys.test.jsx`).
   - **Outcome:** Both pages render cleanly across light and dark themes with automated UI test coverage.

For the full file-by-file breakdown of Code0 outputs and QA fixes, see [CODE0_LOG.md](./CODE0_LOG.md).

---

## Known Limitations

- **Limited Production System Integrations:** Production integrations are currently limited to the scoped Push/Read REST API (`ew_live_` keys via cURL or GitHub Actions), direct TLS hostname checks, and Gmail SMTP email alerts. Native one-click connectors for cloud providers (AWS, GCP, Azure shown as _Coming soon_ in `/integrations`), secret managers, Kubernetes/Terraform state sync, and Slack/Discord/PagerDuty webhooks are not yet active for production environments.
- **Gmail SMTP App Password Requirement:** Standard Gmail passwords fail SMTP authentication when 2-Step Verification is enabled; `SMTP_PASS` must be a 16-letter Google App Password. If `SMTP_USER` or `SMTP_PASS` is unset or a placeholder locally, email sending is safely skipped without error.
- **Denormalised Status Freshness:** `Item.status` is recomputed on create, update, ingest, `check-now`, and daily job runs. Between scheduled runs, status labels can lag by up to 24 hours relative to UTC midnight.
- **SSRF Blocklist Model:** Host/IP validation blocks private, loopback, link-local, unique-local, IPv4-mapped, and cloud metadata ranges rather than maintaining a domain allowlist, and restricts TLS checks to ports `{443, 8443}`.
- **Role & Discovery Scope:** Roles are scoped to `member` and `admin` without an admin user-management UI, and automated WHOIS/RDAP domain registrar scraping is out of scope.
