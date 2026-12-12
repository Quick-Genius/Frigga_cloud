# ExpiryWatch

**ExpiryWatch** is a full-stack MERN application for tracking SSL/TLS certificates, domains, API keys, SaaS subscriptions, and software licenses before they silently expire. Owners receive grouped daily digest notifications via Email (Resend) or Slack/Discord webhooks, and can inspect live TLS certificates on demand with built-in SSRF protection.

---

## Features & Functionality

- **JWT Authentication & Role Scoping:** Secure registration/login with `bcryptjs` password hashing and `jsonwebtoken` bearer tokens. `member` users manage their own items; `admin` users can view all items and trigger manual daily job runs.
- **Tracked Asset Management (CRUD):** Track `ssl`, `domain`, `api_key`, `subscription`, and `other` items with criticality levels (`low`, `medium`, `high`), renewal URLs, and notes. Server-side search, filtering (`status`, `type`, `criticality`), sorting by soonest expiry, and pagination.
- **Criticality-Aware Status Engine:** Computes `OK`, `Expiring soon`, `Critical`, `Expired`, and `Unknown` using UTC start-of-day truncation:
  - **Low / Medium criticality:** `Expiring soon` ≤ 30 days, `Critical` ≤ 7 days, `Expired` ≤ 0 days.
  - **High criticality:** `Expiring soon` ≤ 45 days, `Critical` ≤ 14 days, `Expired` ≤ 0 days.
- **On-Demand & Scheduled SSL Certificate Inspection:** Connects directly via Node's `tls` module to inspect `getPeerCertificate().valid_to` and updates `expiresAt` automatically. Protected against SSRF via DNS-first IP validation (IPv4 & IPv6 reserved/private/metadata blocklist), SNI preservation, allowed port enforcement (`443`, `8443`), 5s socket timeouts, and per-user rate limiting.
- **Idempotent Daily Job & Grouped Notifications:** Uses a `JobRun` unique `dateKey` (`YYYY-MM-DD`) insert as an idempotency lock with `>10 min` stale-run takeover, per-item failure isolation, and `perOwnerDigests` tracking to prevent duplicate alerts on retry. Dispatches one grouped digest per owner per day via **Resend** (primary) and/or **Slack/Discord webhooks** (secondary, HTTPS-only, `maxRedirects: 0`).
- **Audit Event History & Expiry Dashboard:** Records `ItemEvent` history (`created`, `updated`, `renewed`, `status_changed`, `checked`, `check_failed`) and serves MongoDB aggregation stats grouped by upcoming expiry windows (`overdue`, `thisWeek`, `next30Days`, `later`, `unknown`).

---

## Technologies Used

- **Frontend:** React 19, React Router 7, Context API + Hooks, Axios, `date-fns`, `lucide-react`, Vite 6
- **Backend:** Node.js 22+, Express 5 (native async error handling), Mongoose 8, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, Resend SDK
- **Database:** MongoDB (Mongoose models with compound indexes)
- **Testing & Quality:** Vitest, Supertest, `mongodb-memory-server`, `@testing-library/react`, `jsdom`, ESLint 9 (flat config), Prettier
- **DevOps / Tooling:** Docker & Docker Compose, GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA config (`client/vercel.json`)

---

## Application Architecture

```mermaid
flowchart LR
  User["Browser / React Client (Vite)"] -->|JWT Bearer API Calls| API["Express 5 API Server"]
  Cron["Scheduled Cron / Admin"] -->|X-JOB-SECRET or Admin JWT| API
  API --> AuthMW["Auth, Role, RateLimit & Zod Middleware"]
  AuthMW --> Controllers["Controllers & Services"]
  Controllers --> Mongo[("MongoDB: Users, Items, ItemEvents, JobRuns")]
  Controllers -->|DNS-first SSRF Check + TLS SNI| TargetTLS["External HTTPS / TLS Host"]
  Controllers -->|Email Digest| Resend["Resend API"]
  Controllers -->|Webhook Digest (No Redirects)| Webhook["Slack / Discord Webhook"]
```

### Project Layout

```text
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Navbar, ProtectedRoute, StatusBadge
│   │   ├── context/         # AuthContext (JWT + user session)
│   │   ├── pages/           # Dashboard, ItemList, ItemForm, ItemDetail, Login, Register
│   │   └── services/        # Axios API wrapper + error extractor
│   └── test/                # Vitest + React Testing Library tests
├── server/                  # Node + Express 5 backend
│   ├── src/
│   │   ├── config/          # env validation & MongoDB connection
│   │   ├── controllers/     # auth, item, dashboard, job controllers
│   │   ├── middleware/      # auth, role, validate, rateLimit, error handler
│   │   ├── models/          # User, Item, ItemEvent, JobRun
│   │   ├── routes/          # auth, items, dashboard, internal
│   │   ├── services/        # auth, item, dashboard, statusEngine, sslChecker, job, notifier
│   │   ├── utils/           # AppError, webhook/URL validation
│   │   └── validations/     # Zod request schemas
│   └── test/                # Unit tests + Supertest/mongodb-memory-server API tests
├── seed.js                  # Demo data seeder (all 5 statuses + public SSL host)
├── docker-compose.yml       # Node 22 server + Mongo 7 containers
├── CODE0_LOG.md             # Documented Code0 AI development activities
└── .github/workflows/ci.yml # Lint, server tests, client tests, and build CI
```

---

## API Endpoint Table

| Method   | Endpoint                         | Auth             | Description                                                               |
| -------- | -------------------------------- | ---------------- | ------------------------------------------------------------------------- |
| `GET`    | `/health`                        | Public           | Health check (`200 { status: "ok" }`)                                     |
| `POST`   | `/auth/register`                 | Public           | Register a new member account, returns JWT + user                         |
| `POST`   | `/auth/login`                    | Public           | Authenticate user, returns JWT + user                                     |
| `GET`    | `/auth/me`                       | JWT              | Get authenticated user profile                                            |
| `PATCH`  | `/auth/me`                       | JWT              | Update `webhookUrl` (Slack/Discord HTTPS) and notification prefs          |
| `GET`    | `/dashboard/stats`               | JWT              | Aggregated status counts, `needsAttention`, and timeframe buckets         |
| `GET`    | `/items`                         | JWT              | Paginated, filtered, searched, sorted list (owner-scoped; admin sees all) |
| `POST`   | `/items`                         | JWT              | Create item (`ssl` requires `hostname`; non-SSL requires `expiresAt`)     |
| `GET`    | `/items/:id`                     | JWT              | Get item details + latest 50 `ItemEvent` history rows (404 if not owner)  |
| `PUT`    | `/items/:id`                     | JWT              | Update item; forward `expiresAt` logs `renewed` and resets milestones     |
| `DELETE` | `/items/:id`                     | JWT              | Delete item and cascade-delete its `ItemEvent` history                    |
| `POST`   | `/items/:id/check-now`           | JWT + Rate Limit | Run SSRF-guarded live TLS certificate check for an SSL item               |
| `POST`   | `/internal/jobs/daily-run`       | `X-JOB-SECRET`   | Cron endpoint guarded by `crypto.timingSafeEqual`                         |
| `POST`   | `/internal/jobs/daily-run/admin` | JWT + `admin`    | Manual admin trigger calling the same idempotent `runDaily()` service     |

---

## Setup & Installation

### Prerequisites

- **Node.js 22+** (LTS) and **npm**
- **MongoDB** (local instance, Docker, or MongoDB Atlas URI)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your local values:

```bash
cp .env.example .env
```

Key variables in `.env`:

- `PORT=5000`
- `MONGO_URI=mongodb://localhost:27017/expirywatch`
- `JWT_SECRET=<your-long-random-secret>`
- `JOB_SECRET=<your-internal-job-secret>`
- `CLIENT_URL=http://localhost:5173`
- `RESEND_API_KEY=<optional-resend-key>`

---

## Running the Application

### Development Mode (Server + Client)

```bash
npm run dev
```

- Frontend runs on `http://localhost:5173` (proxying `/api/*` to `http://localhost:5000`)
- Backend API runs on `http://localhost:5000`

### Seed Demo Data

Populate demo accounts and sample items covering every status (`OK`, `Expiring soon`, `Critical`, `Expired`, `Unknown`) plus a live SSL host (`example.com:443`):

```bash
npm run seed
```

Demo credentials printed by `seed.js`:

- **Member:** `demo@expirywatch.dev` / `DemoPass123!`
- **Admin:** `admin@expirywatch.dev` / `AdminPass123!`

### Docker Compose (API + MongoDB)

```bash
docker-compose up --build
```

### Running Tests, Linting & Build

```bash
# Run all server and client tests
npm test

# Server coverage report
npm --workspace=server run test:coverage

# Lint and production client build
npm run lint
npm run build
```

---

## Screenshots / Demonstration

> Add screenshots after running locally with `npm run seed && npm run dev`:
>
> - **Dashboard View:** Status count cards (`Total`, `Expired`, `Critical`, `Expiring soon`, `OK`, `Unknown`), Needs Attention table, and Timeframe Buckets.
> - **Items List:** Server-side filtering by status/type/criticality, search, and pagination.
> - **Item Detail & SSL Check:** Live TLS check button (`Check now`) updating `expiresAt` and recording `ItemEvent` history.

---

## Known Limitations

- **Resend Unverified Domain Restriction:** Without a verified sender domain in Resend, outbound emails can only be delivered to the Resend account owner's email address; when `RESEND_API_KEY` is unset or a placeholder locally, email sending is safely skipped.
- **Denormalised Status Freshness:** `Item.status` is persisted on create, update, `check-now`, and daily job runs. Between daily runs, a status can lag by up to 24 hours relative to wall-clock midnight.
- **SSRF Blocklist Model:** Host/IP validation uses a comprehensive IPv4/IPv6 blocklist (loopback, RFC 1918, link-local, unique-local, IPv4-mapped, cloud metadata) rather than a public-domain allowlist, and restricts TLS ports to `{443, 8443}`.
- **Scope Boundaries:** Single channel per notification type (Email + Slack/Discord webhook), minimal `member`/`admin` roles without an admin management UI, and no WHOIS/RDAP domain registrar scraping.

---

## AI Development Experience (Code0)

During development, the **Code0 VS Code Extension (`frigga.code0`)** was used as an engineering assistant across scaffolding, backend service design, security review, testing, and frontend implementation. All AI-assisted output was independently reviewed, corrected where needed, and verified with automated tests.

Summary of **5 documented Code0 activities** (full details in [CODE0_LOG.md](./CODE0_LOG.md)):

1. **Monorepo Scaffolding & Tooling Setup:** Generated root workspaces, ESLint 9 flat config, Prettier config, and Docker Compose skeleton; verified with `npm install`, `npm run lint`, and `/health` smoke test.
2. **Mongoose Schemas, Auth & Error Handler:** Drafted `User`, `Item`, `ItemEvent`, and `JobRun` models and centralized error shapes; independently fixed Express 5 read-only `req.query` handling in `validate.js` and verified with Supertest (`auth.test.js`).
3. **SSRF Protection & TLS SSL Checker:** Assisted with IPv4/IPv6 CIDR blocklists and `tls.connect` inspection wrapper; manually audited SNI/IP separation, `socket.authorized` rejection handling, and verified with `ssrf.test.js`, `sslChecker.test.js`, and `checkNow.test.js`.
4. **Daily Job Idempotency & Notifier Abstraction:** Helped structure Resend digest formatting, redirect-disabled webhook client (`maxRedirects: 0`), and `JobRun` lock logic; uncovered and fixed a `JobRun.init()` async unique-index race condition during test execution.
5. **React UI Pages, Vitest Suite & Documentation:** Assisted with Context API auth flow, Dashboard/Detail/List/Form pages, and RTL tests; fixed a Node 26 `localStorage` jsdom test setup quirk and verified all 49 tests pass across server and client.

**ExpiryWatch** is a full-stack MERN application for tracking SSL/TLS certificates, domains, API keys, SaaS subscriptions, and software licenses before they silently expire. Owners receive grouped daily digest notifications via Email (Resend) or Slack/Discord webhooks, and can inspect live TLS certificates on demand with built-in SSRF protection.

---

## Features & Functionality

- **JWT Authentication & Role Scoping:** Secure registration/login with `bcryptjs` password hashing and `jsonwebtoken` bearer tokens. `member` users manage their own items; `admin` users can view all items and trigger manual daily job runs.
- **Tracked Asset Management (CRUD):** Track `ssl`, `domain`, `api_key`, `subscription`, and `other` items with criticality levels (`low`, `medium`, `high`), renewal URLs, and notes. Server-side search, filtering (`status`, `type`, `criticality`), sorting by soonest expiry, and pagination.
- **Criticality-Aware Status Engine:** Computes `OK`, `Expiring soon`, `Critical`, `Expired`, and `Unknown` using UTC start-of-day truncation:
  - **Low / Medium criticality:** `Expiring soon` ≤ 30 days, `Critical` ≤ 7 days, `Expired` ≤ 0 days.
  - **High criticality:** `Expiring soon` ≤ 45 days, `Critical` ≤ 14 days, `Expired` ≤ 0 days.
- **On-Demand & Scheduled SSL Certificate Inspection:** Connects directly via Node's `tls` module to inspect `getPeerCertificate().valid_to` and updates `expiresAt` automatically. Protected against SSRF via DNS-first IP validation (IPv4 & IPv6 reserved/private/metadata blocklist), SNI preservation, allowed port enforcement (`443`, `8443`), 5s socket timeouts, and per-user rate limiting.
- **Idempotent Daily Job & Grouped Notifications:** Uses a `JobRun` unique `dateKey` (`YYYY-MM-DD`) insert as an idempotency lock with `>10 min` stale-run takeover, per-item failure isolation, and `perOwnerDigests` tracking to prevent duplicate alerts on retry. Dispatches one grouped digest per owner per day via **Resend** (primary) and/or **Slack/Discord webhooks** (secondary, HTTPS-only, `maxRedirects: 0`).
- **Audit Event History & Expiry Dashboard:** Records `ItemEvent` history (`created`, `updated`, `renewed`, `status_changed`, `checked`, `check_failed`) and serves MongoDB aggregation stats grouped by upcoming expiry windows (`overdue`, `thisWeek`, `next30Days`, `later`, `unknown`).

---

## Technologies Used

- **Frontend:** React 19, React Router 7, Context API + Hooks, Axios, `date-fns`, `lucide-react`, Vite 6
- **Backend:** Node.js 22+, Express 5 (native async error handling), Mongoose 8, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, Resend SDK
- **Database:** MongoDB (Mongoose models with compound indexes)
- **Testing & Quality:** Vitest, Supertest, `mongodb-memory-server`, `@testing-library/react`, `jsdom`, ESLint 9 (flat config), Prettier
- **DevOps / Tooling:** Docker & Docker Compose, GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA config (`client/vercel.json`)

---

## Application Architecture

```mermaid
flowchart LR
  User["Browser / React Client (Vite)"] -->|JWT Bearer API Calls| API["Express 5 API Server"]
  Cron["Scheduled Cron / Admin"] -->|X-JOB-SECRET or Admin JWT| API
  API --> AuthMW["Auth, Role, RateLimit & Zod Middleware"]
  AuthMW --> Controllers["Controllers & Services"]
  Controllers --> Mongo[("MongoDB: Users, Items, ItemEvents, JobRuns")]
  Controllers -->|DNS-first SSRF Check + TLS SNI| TargetTLS["External HTTPS / TLS Host"]
  Controllers -->|Email Digest| Resend["Resend API"]
  Controllers -->|Webhook Digest (No Redirects)| Webhook["Slack / Discord Webhook"]
```

### Project Layout

```text
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Navbar, ProtectedRoute, StatusBadge
│   │   ├── context/         # AuthContext (JWT + user session)
│   │   ├── pages/           # Dashboard, ItemList, ItemForm, ItemDetail, Login, Register
│   │   └── services/        # Axios API wrapper + error extractor
│   └── test/                # Vitest + React Testing Library tests
├── server/                  # Node + Express 5 backend
│   ├── src/
│   │   ├── config/          # env validation & MongoDB connection
│   │   ├── controllers/     # auth, item, dashboard, job controllers
│   │   ├── middleware/      # auth, role, validate, rateLimit, error handler
│   │   ├── models/          # User, Item, ItemEvent, JobRun
│   │   ├── routes/          # auth, items, dashboard, internal
│   │   ├── services/        # auth, item, dashboard, statusEngine, sslChecker, job, notifier
│   │   ├── utils/           # AppError, webhook/URL validation
│   │   └── validations/     # Zod request schemas
│   └── test/                # Unit tests + Supertest/mongodb-memory-server API tests
├── seed.js                  # Demo data seeder (all 5 statuses + public SSL host)
├── docker-compose.yml       # Node 22 server + Mongo 7 containers
├── CODE0_LOG.md             # Documented Code0 AI development activities
└── .github/workflows/ci.yml # Lint, server tests, client tests, and build CI
```

---

## API Endpoint Table

| Method   | Endpoint                         | Auth             | Description                                                               |
| -------- | -------------------------------- | ---------------- | ------------------------------------------------------------------------- |
| `GET`    | `/health`                        | Public           | Health check (`200 { status: "ok" }`)                                     |
| `POST`   | `/auth/register`                 | Public           | Register a new member account, returns JWT + user                         |
| `POST`   | `/auth/login`                    | Public           | Authenticate user, returns JWT + user                                     |
| `GET`    | `/auth/me`                       | JWT              | Get authenticated user profile                                            |
| `PATCH`  | `/auth/me`                       | JWT              | Update `webhookUrl` (Slack/Discord HTTPS) and notification prefs          |
| `GET`    | `/dashboard/stats`               | JWT              | Aggregated status counts, `needsAttention`, and timeframe buckets         |
| `GET`    | `/items`                         | JWT              | Paginated, filtered, searched, sorted list (owner-scoped; admin sees all) |
| `POST`   | `/items`                         | JWT              | Create item (`ssl` requires `hostname`; non-SSL requires `expiresAt`)     |
| `GET`    | `/items/:id`                     | JWT              | Get item details + latest 50 `ItemEvent` history rows (404 if not owner)  |
| `PUT`    | `/items/:id`                     | JWT              | Update item; forward `expiresAt` logs `renewed` and resets milestones     |
| `DELETE` | `/items/:id`                     | JWT              | Delete item and cascade-delete its `ItemEvent` history                    |
| `POST`   | `/items/:id/check-now`           | JWT + Rate Limit | Run SSRF-guarded live TLS certificate check for an SSL item               |
| `POST`   | `/internal/jobs/daily-run`       | `X-JOB-SECRET`   | Cron endpoint guarded by `crypto.timingSafeEqual`                         |
| `POST`   | `/internal/jobs/daily-run/admin` | JWT + `admin`    | Manual admin trigger calling the same idempotent `runDaily()` service     |

---

## Setup & Installation

### Prerequisites

- **Node.js 22+** (LTS) and **npm**
- **MongoDB** (local instance, Docker, or MongoDB Atlas URI)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your local values:

```bash
cp .env.example .env
```

Key variables in `.env`:

- `PORT=5000`
- `MONGO_URI=mongodb://localhost:27017/expirywatch`
- `JWT_SECRET=<your-long-random-secret>`
- `JOB_SECRET=<your-internal-job-secret>`
- `CLIENT_URL=http://localhost:5173`
- `RESEND_API_KEY=<optional-resend-key>`

---

## Running the Application

### Development Mode (Server + Client)

```bash
npm run dev
```

- Frontend runs on `http://localhost:5173` (proxying `/api/*` to `http://localhost:5000`)
- Backend API runs on `http://localhost:5000`

### Seed Demo Data

Populate demo accounts and sample items covering every status (`OK`, `Expiring soon`, `Critical`, `Expired`, `Unknown`) plus a live SSL host (`example.com:443`):

```bash
npm run seed
```

Demo credentials printed by `seed.js`:

- **Member:** `demo@expirywatch.dev` / `DemoPass123!`
- **Admin:** `admin@expirywatch.dev` / `AdminPass123!`

### Docker Compose (API + MongoDB)

```bash
docker-compose up --build
```

### Running Tests, Linting & Build

```bash
# Run all server and client tests
npm test

# Server coverage report
npm --workspace=server run test:coverage

# Lint and production client build
npm run lint
npm run build
```

---

## Screenshots / Demonstration

> Add screenshots after running locally with `npm run seed && npm run dev`:
>
> - **Dashboard View:** Status count cards (`Total`, `Expired`, `Critical`, `Expiring soon`, `OK`, `Unknown`), Needs Attention table, and Timeframe Buckets.
> - **Items List:** Server-side filtering by status/type/criticality, search, and pagination.
> - **Item Detail & SSL Check:** Live TLS check button (`Check now`) updating `expiresAt` and recording `ItemEvent` history.

---

## Known Limitations

- **Resend Unverified Domain Restriction:** Without a verified sender domain in Resend, outbound emails can only be delivered to the Resend account owner's email address; when `RESEND_API_KEY` is unset or a placeholder locally, email sending is safely skipped.
- **Denormalised Status Freshness:** `Item.status` is persisted on create, update, `check-now`, and daily job runs. Between daily runs, a status can lag by up to 24 hours relative to wall-clock midnight.
- **SSRF Blocklist Model:** Host/IP validation uses a comprehensive IPv4/IPv6 blocklist (loopback, RFC 1918, link-local, unique-local, IPv4-mapped, cloud metadata) rather than a public-domain allowlist, and restricts TLS ports to `{443, 8443}`.
- **Scope Boundaries:** Single channel per notification type (Email + Slack/Discord webhook), minimal `member`/`admin` roles without an admin management UI, and no WHOIS/RDAP domain registrar scraping.

---

## AI Development Experience (Code0)

During development, the **Code0 VS Code Extension (`frigga.code0`)** was used as an engineering assistant across scaffolding, backend service design, security review, testing, and frontend implementation. All AI-assisted output was independently reviewed, corrected where needed, and verified with automated tests.

Summary of **5 documented Code0 activities** (full details in [CODE0_LOG.md](./CODE0_LOG.md)):

1. **Monorepo Scaffolding & Tooling Setup:** Generated root workspaces, ESLint 9 flat config, Prettier config, and Docker Compose skeleton; verified with `npm install`, `npm run lint`, and `/health` smoke test.
2. **Mongoose Schemas, Auth & Error Handler:** Drafted `User`, `Item`, `ItemEvent`, and `JobRun` models and centralized error shapes; independently fixed Express 5 read-only `req.query` handling in `validate.js` and verified with Supertest (`auth.test.js`).
3. **SSRF Protection & TLS SSL Checker:** Assisted with IPv4/IPv6 CIDR blocklists and `tls.connect` inspection wrapper; manually audited SNI/IP separation, `socket.authorized` rejection handling, and verified with `ssrf.test.js`, `sslChecker.test.js`, and `checkNow.test.js`.
4. **Daily Job Idempotency & Notifier Abstraction:** Helped structure Resend digest formatting, redirect-disabled webhook client (`maxRedirects: 0`), and `JobRun` lock logic; uncovered and fixed a `JobRun.init()` async unique-index race condition during test execution.
5. **React UI Pages, Vitest Suite & Documentation:** Assisted with Context API auth flow, Dashboard/Detail/List/Form pages, and RTL tests; fixed a Node 26 `localStorage` jsdom test setup quirk and verified all 49 tests pass across server and client.
