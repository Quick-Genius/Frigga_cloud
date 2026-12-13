# ExpiryWatch

**ExpiryWatch** is a full-stack MERN application for tracking SSL/TLS certificates, domains, API keys, SaaS subscriptions, and software licenses before they silently expire. Owners receive grouped daily, weekly, or monthly digest notifications via Email (Gmail SMTP) and can inspect live TLS certificates on demand with built-in SSRF protection.

---

## Features & Functionality

- **Landing Page & Integrations Hub:** Hero page at `/` ("Never miss a renewal again.") and `/integrations` hub featuring active Push via API key management alongside upcoming cloud connectors.
- **Clerk + JWT Authentication & Role Scoping:** Supports Clerk Core 3 (`@clerk/react` + `@clerk/express`, including Google OAuth) exchanged via `POST /auth/clerk`, plus local `bcryptjs` + `jsonwebtoken` fallback. `member` users manage their own items and API keys; `admin` users can view all items and trigger manual daily job runs.
- **Tracked Asset Management (CRUD):** Track `ssl`, `domain`, `api_key`, `subscription`, and `other` items with criticality levels (`low`, `medium`, `high`), renewal URLs, and notes. Server-side search, filtering (`status`, `type`, `criticality`), sorting by soonest expiry, and pagination.
- **Push API for CI/CD Automation:** Create scoped `ew_live_` API keys (SHA-256 hashed at rest, max 5 active per user) and push single or batch items (up to 50) to `POST /v1/ingest/items` with idempotent `(owner, externalId)` upserts, partial success reporting, and per-key rate limiting (`60 req/min`).
- **Criticality-Aware Status Engine:** Computes `OK`, `Expiring soon`, `Critical`, `Expired`, and `Unknown` using UTC start-of-day truncation:
  - **Low / Medium criticality:** `Expiring soon` ≤ 30 days, `Critical` ≤ 7 days, `Expired` ≤ 0 days.
  - **High criticality:** `Expiring soon` ≤ 45 days, `Critical` ≤ 14 days, `Expired` ≤ 0 days.
- **On-Demand & Scheduled SSL Certificate Inspection:** Connects directly via Node's `tls` module to inspect `getPeerCertificate().valid_to` and updates `expiresAt` automatically. Protected against SSRF via DNS-first IP validation (IPv4 & IPv6 reserved/private/metadata blocklist), SNI preservation, allowed port enforcement (`443`, `8443`), 5s socket timeouts, and per-user rate limiting.
- **Idempotent Daily Job & Grouped Notifications:** Uses a `JobRun` unique `dateKey` (`YYYY-MM-DD`) insert as an idempotency lock with `>10 min` stale-run takeover, per-item failure isolation, and `perOwnerDigests` tracking to prevent duplicate alerts on retry. Dispatches one grouped digest per owner according to configured cooldown frequency (`daily`, `weekly`, `monthly`) via **Gmail SMTP (`nodemailer`)** (supporting a custom delivery email override and on-demand test emails).
- **Audit Event History & Expiry Dashboard:** Records `ItemEvent` history (`created`, `updated`, `renewed`, `status_changed`, `checked`, `check_failed`) and serves MongoDB aggregation stats grouped by upcoming expiry windows (`overdue`, `thisWeek`, `next30Days`, `later`, `unknown`).

---

## Technologies Used

- **Frontend:** React 19, React Router 7, Context API + Hooks, Axios, `date-fns`, `lucide-react`, Vite 6
- **Backend:** Node.js 22+, Express 5 (native async error handling), Mongoose 8, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `nodemailer` (Gmail SMTP)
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
  Controllers -->|Email Digest| GmailSMTP["Gmail SMTP (Nodemailer)"]
  Controllers -->|Webhook Digest (No Redirects)| Webhook["Slack / Discord Webhook"]
```

### Project Layout

```text
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Navbar, ProtectedRoute, StatusBadge, AuthShell, GoogleAuthButton
│   │   ├── context/         # AuthContext (JWT + Clerk session sync), ClerkBridgeContext
│   │   ├── pages/           # Landing, Dashboard, Integrations, ItemList, ItemForm, ItemDetail, Settings, SettingsApiKeys, auth pages
│   │   └── services/        # Axios API wrapper + error extractor
│   └── test/                # Vitest + React Testing Library tests (12 files, 21 tests)
├── server/                  # Node + Express 5 backend
│   ├── src/
│   │   ├── config/          # env validation & MongoDB connection
│   │   ├── controllers/     # auth, item, dashboard, job controllers
│   │   ├── middleware/      # auth, apiKeyAuth, role, validate, rateLimit, error handler
│   │   ├── models/          # User, ApiKey, Item, ItemEvent, JobRun
│   │   ├── routes/          # auth, items, dashboard, internal, api-keys, ingest
│   │   ├── services/        # auth, item, ingest, dashboard, statusEngine, sslChecker, job, notifier
│   │   ├── utils/           # AppError, webhook/URL validation
│   │   └── validations/     # Zod request schemas
│   └── test/                # Unit + Supertest/mongodb-memory-server API tests (13 files, 60 tests)
├── seed.js                  # Demo data seeder (all 5 statuses + public SSL host)
├── docker-compose.yml       # Node 22 server + Mongo 7 containers
├── CODE0_LOG.md             # Honest AI usage log (Code0 + Gemini/Antigravity QA)
└── .github/workflows/ci.yml # Lint, server tests, client tests, and build CI
```

---

## API Endpoint Table

> Direct backend URLs are mounted at root (e.g. `http://localhost:5001/v1/...`). In Vite local dev (`http://localhost:5173`), `/api/*` proxies to the backend with `/api` stripped.

| Method   | Endpoint                         | Auth               | Description                                                               |
| -------- | -------------------------------- | ------------------ | ------------------------------------------------------------------------- |
| `GET`    | `/health`                        | Public             | Health check (`200 { status: "ok" }`)                                     |
| `POST`   | `/auth/register`                 | Public             | Register a new member account, returns JWT + user                         |
| `POST`   | `/auth/login`                    | Public             | Authenticate user, returns JWT + user                                     |
| `POST`   | `/auth/clerk`                    | Clerk Bearer       | Exchange Clerk session token for app JWT + provisioned user               |
| `GET`    | `/auth/me`                       | JWT / Clerk        | Get authenticated user profile                                            |
| `PATCH`  | `/auth/me`                       | JWT / Clerk        | Update `webhookUrl` (Slack/Discord HTTPS) and notification prefs          |
| `GET`    | `/dashboard/stats`               | JWT / Clerk        | Aggregated status counts, `needsAttention`, and timeframe buckets         |
| `GET`    | `/items`                         | JWT / Clerk        | Paginated, filtered, searched, sorted list (owner-scoped; admin sees all) |
| `POST`   | `/items`                         | JWT / Clerk        | Create item (`ssl` requires `hostname`; non-SSL requires `expiresAt`)     |
| `GET`    | `/items/:id`                     | JWT / Clerk        | Get item details + latest 50 `ItemEvent` history rows (404 if not owner)  |
| `PUT`    | `/items/:id`                     | JWT / Clerk        | Update item; forward `expiresAt` logs `renewed` and resets milestones     |
| `DELETE` | `/items/:id`                     | JWT / Clerk        | Delete item and cascade-delete its `ItemEvent` history                    |
| `POST`   | `/items/:id/check-now`           | JWT + Rate Limit   | Run SSRF-guarded live TLS certificate check for an SSL item               |
| `POST`   | `/v1/api-keys`                   | JWT / Clerk        | Create a scoped `ew_live_` API key (max 5 active; full key returned once) |
| `GET`    | `/v1/api-keys`                   | JWT / Clerk        | List active API keys (`keyPrefix`, timestamps; never raw key or hash)     |
| `DELETE` | `/v1/api-keys/:id`               | JWT / Clerk        | Owner-scoped soft-delete revocation (`revokedAt` timestamp)               |
| `POST`   | `/v1/ingest/items`               | `ew_live_` API Key | Idempotent single/batch (max 50) push ingest scoped to key owner          |
| `POST`   | `/internal/jobs/daily-run`       | `X-JOB-SECRET`     | Cron endpoint guarded by `crypto.timingSafeEqual`                         |
| `POST`   | `/internal/jobs/daily-run/admin` | JWT + `admin`      | Manual admin trigger calling the same idempotent `runDaily()` service     |

---

## Push API

Automate expiry tracking from CI/CD pipelines, cron scripts, or internal inventory collectors using scoped **Push API keys**.

> **Metadata-only security notice:** Send **expiry metadata only** (`name`, `externalId`, `type`, `hostname`, `expiresAt`, `criticality`). Never send private keys, API secret values, tokens, or credentials to ExpiryWatch.

### Authentication & Limits

- **Key format:** `ew_live_` + 32 random bytes encoded as base64url (stored exclusively as a SHA-256 hash; the raw key is displayed once upon creation).
- **Headers:** `Authorization: Bearer ew_live_...` or `X-API-Key: ew_live_...`. User JWTs are rejected on `/v1/ingest/items`.
- **Quotas & rate limits:** Maximum **5 active keys** per account; ingest is rate-limited to **60 requests/minute per API key** (`10/min` in `test`).
- **Idempotency & SSL rules:** Items upsert atomically by `(owner, externalId)`. Advancing `expiresAt` logs a `renewed` `ItemEvent` and resets alert milestones. `ssl` items reuse SSRF hostname/port (`443`, `8443`) validation without running TLS handshakes inside the ingest request (`expiresAt` may be omitted to create `Unknown` items for the daily job to populate).

### Push API Endpoints

| Method   | Direct Server Path | Vite Proxy Path        | Auth           | Purpose                                                |
| -------- | ------------------ | ---------------------- | -------------- | ------------------------------------------------------ |
| `POST`   | `/v1/api-keys`     | `/api/v1/api-keys`     | JWT / Clerk    | Create key (`{ name }`) -> returns `key` once          |
| `GET`    | `/v1/api-keys`     | `/api/v1/api-keys`     | JWT / Clerk    | List active keys (`keyPrefix`, `lastUsedAt`, etc.)     |
| `DELETE` | `/v1/api-keys/:id` | `/api/v1/api-keys/:id` | JWT / Clerk    | Owner-scoped revoke (`200 { revoked: true, id }`)      |
| `POST`   | `/v1/ingest/items` | `/api/v1/ingest/items` | `ew_live_` Key | Upsert 1 object or array (1–50 items), partial results |

### Request & Response Example

**Request (`POST /v1/ingest/items`):**

```json
[
  {
    "externalId": "prod-stripe-key",
    "name": "Stripe Production Key",
    "type": "api_key",
    "expiresAt": "2027-09-01T00:00:00.000Z",
    "criticality": "high",
    "renewalUrl": "https://dashboard.stripe.com/apikeys"
  },
  {
    "externalId": "prod-edge-tls",
    "name": "api.example.com TLS",
    "type": "ssl",
    "hostname": "api.example.com",
    "port": 443
  }
]
```

**Response (`200 OK` — per-item partial success):**

```json
{
  "results": [
    { "externalId": "prod-stripe-key", "result": "created", "id": "67c0..." },
    { "externalId": "prod-edge-tls", "result": "created", "id": "67c1..." }
  ]
}
```

### cURL Snippet

```bash
curl -X POST "http://localhost:5001/v1/ingest/items" \
  -H "Authorization: Bearer ew_live_..." \
  -H "Content-Type: application/json" \
  -d '[{"externalId":"prod-api-key-1","name":"Payments API key","type":"api_key","expiresAt":"2027-09-01","criticality":"high"}]'
```

### GitHub Actions Snippet

```yaml
- name: Push expiries to ExpiryWatch
  env:
    EXPIRYWATCH_API_KEY: ${{ secrets.EXPIRYWATCH_API_KEY }}
    EXPIRYWATCH_URL: ${{ vars.EXPIRYWATCH_URL }}
  run: |
    curl -fsS -X POST "$EXPIRYWATCH_URL/v1/ingest/items" \
      -H "Authorization: Bearer $EXPIRYWATCH_API_KEY" \
      -H "Content-Type: application/json" \
      -d '[{"externalId":"cert-prod-edge","name":"Prod SSL","type":"ssl","hostname":"example.com"}]'
```

---

## Product Vision (Cloud Discovery Roadmap)

The `/integrations` hub previews native zero-maintenance cloud connectors planned beyond the Push API, designed strictly around **read-only access** and **metadata-only storage** (never private keys or secret material):

- **Amazon Web Services (AWS):** Cross-account IAM `AssumeRole` + `ExternalId` to auto-discover ACM certificates and Route 53 domain expirations.
- **Google Cloud (GCP):** Scoped read-only Service Account integration to poll Cloud Domains and Certificate Manager resources.
- **Microsoft Azure:** Multi-tenant read-only Enterprise App registration to sync Key Vault and App Service certificate metadata.

---

## Setup & Installation

### Prerequisites

- **Node.js 22+** (LTS) and **npm**
- **MongoDB** (local instance, Docker, or MongoDB Atlas URI — if using Atlas, whitelist your IP in Atlas Network Access)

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

- `PORT=5001` (avoids macOS Control Center / AirPlay on `5000`)
- `MONGO_URI=mongodb://localhost:27017/expirywatch`
- `JWT_SECRET=<your-long-random-secret>`
- `JOB_SECRET=<your-internal-job-secret>`
- `CLIENT_URL=http://localhost:5173`
- `SMTP_HOST=smtp.gmail.com`
- `SMTP_PORT=465`
- `SMTP_SECURE=true`
- `SMTP_USER=<gmail-address>`
- `SMTP_PASS=<16-char-gmail-app-password>`
- `SMTP_FROM=ExpiryWatch <your-email@gmail.com>`

Never commit your real `.env` file; it is covered by `.gitignore`.

---

## Running the Application

### Development Mode (Server + Client)

```bash
npm run dev
```

- Frontend runs on `http://localhost:5173` (proxying `/api/*` to `http://localhost:5001`)
- Backend API runs on `http://localhost:5001`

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
# Run all server (13 files, 60 tests) and client (12 files, 21 tests) suites -> 25 files, 81 tests
npm test

# Server coverage report
npm --workspace=server run test:coverage

# Lint and production client build
npm run lint
npm run build
```

---

## Screenshots / Demonstration

> Screenshots to be added from a seeded local run (`npm run seed && npm run dev`):
>
> - **Landing Page:** Hero, dashboard preview, and feature cards at `/`.
> - **Dashboard View:** Status count cards (`Total`, `Expired`, `Critical`, `Expiring soon`, `OK`, `Unknown`), Needs Attention table, and Timeframe Buckets.
> - **Items List:** Server-side filtering by status/type/criticality, search, and pagination.
> - **Item Detail & SSL Check:** Live TLS check button (`Check now`) updating `expiresAt` and recording `ItemEvent` history.

---

## Known Limitations

- **Gmail SMTP App Password Requirement:** Standard Gmail passwords do not work over SMTP when 2-Step Verification is enabled; `SMTP_PASS` must be a Google App Password. When `SMTP_USER` or `SMTP_PASS` is unset or a placeholder locally, email sending is safely skipped.
- **Denormalised Status Freshness:** `Item.status` is persisted on create, update, `check-now`, and daily job runs. Between daily runs, a status can lag by up to 24 hours relative to wall-clock midnight.
- **SSRF Blocklist Model:** Host/IP validation uses a comprehensive IPv4/IPv6 blocklist (loopback, RFC 1918, link-local, unique-local, IPv4-mapped, cloud metadata) rather than a public-domain allowlist, and restricts TLS ports to `{443, 8443}`.
- **Scope Boundaries:** Single channel per notification type (Email + Slack/Discord webhook), minimal `member`/`admin` roles without an admin management UI, and no WHOIS/RDAP domain registrar scraping.

---

## AI Development Experience (Code0)

The **Code0 VS Code Extension (`frigga.code0`)** was used during this assessment, and every AI-assisted output was independently reviewed and verified with automated tests and manual checks before being accepted. The full, activity-by-activity log — what was asked, how Code0 helped, what was independently verified, and the final outcome — is in [CODE0_LOG.md](./CODE0_LOG.md).
