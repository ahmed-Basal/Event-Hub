<p align="center">
  <picture>
    <source srcset="docs/assets/devmeet-logo-static.png" media="(prefers-reduced-motion: reduce)" />
    <source srcset="docs/assets/devmeet-logo-animated.gif" type="image/gif" />
    <img
      src="docs/assets/devmeet-logo-static.png"
      alt="DevMeet Egypt logo"
      width="124"
      height="124"
    />
  </picture>
</p>

<h1 align="center">DevMeet Egypt (Event-Hub)</h1>

<p align="center">
  <strong>An enterprise-grade, self-hostable meetup, ticketing, and community operations platform built for Egypt's developer ecosystem.</strong>
</p>

<p align="center">
  <a href="https://dotnet.microsoft.com/"><img src="https://img.shields.io/badge/.NET-11.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt=".NET 11" /></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15.3-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 15" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19.1-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 17" /></a>
  <a href="https://redis.io/"><img src="https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis 7" /></a>
  <a href="https://www.keycloak.org/"><img src="https://img.shields.io/badge/Keycloak-26.1-4D4D4D?style=for-the-badge&logo=keycloak&logoColor=white" alt="Keycloak 26.1" /></a>
  <img src="https://img.shields.io/badge/Core_Tests-46_passing-2EAD33?style=for-the-badge&logo=xunit&logoColor=white" alt="46 Core Tests Passing" />
  <img src="https://img.shields.io/badge/Playwright_E2E-13_passing-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright E2E 13 passing" />
  <a href="https://github.com/ahmed-Basal/Event-Hub"><img src="https://img.shields.io/github/stars/ahmed-Basal/Event-Hub?style=for-the-badge" alt="GitHub stars" /></a>
  <a href="https://github.com/ahmed-Basal/Event-Hub/commits"><img src="https://img.shields.io/github/last-commit/ahmed-Basal/Event-Hub?style=for-the-badge" alt="Last commit" /></a>
</p>

<p align="center">
  <a href="#the-problem--why-devmeet-exists">Why DevMeet</a> •
  <a href="#who-its-for-non-technical-user-journeys">User Journeys</a> •
  <a href="#product-capabilities-at-a-glance">Capabilities</a> •
  <a href="#visual-tour">Visual Tour</a> •
  <a href="#enterprise-security--reliability">Security &amp; Reliability</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start">Quick Start</a>
</p>

<p align="center">
  <img src="docs/assets/screenshots/activities.png" alt="DevMeet Egypt events discovery feed with filters and meetup cards" width="900" />
</p>

---

## What is DevMeet Egypt?

**DevMeet Egypt** unifies **event discovery, paid ticketing, fair automated waitlists, real-time Q&A, developer networking, and administrative governance** into one cohesive, self-hostable platform.

Whether it is a 20-person backend workshop in Downtown Cairo, a React meetup in Alexandria, or a 300-seat paid cloud summit in Smart Village, DevMeet handles the entire lifecycle—from seat reservation and payment verification to venue QR check-in, post-event refunds, and executive analytics—without leaking sensitive tokens to the browser or overselling a single seat.

---

## The Problem & Why DevMeet Exists

Running local tech communities in Egypt (and across emerging ecosystems) usually means duct-taping five disconnected tools together:

| Real-World Community Pain Point | How DevMeet Solves It |
| :--- | :--- |
| **Fragmented discovery** — Events get buried across WhatsApp groups, LinkedIn posts, and Facebook pages with no city, track, or price filtering. | A single searchable feed with **Egyptian city & venue autocomplete** (Cairo, Alexandria, Giza, Smart Village, etc.), track filters, Free/Paid toggles, bookmarks, and an interactive **Leaflet map view**. |
| **Oversold rooms & unfair waitlists** — Multiple attendees grab the last seat at the same time, or organizers manually message people when someone cancels. | **Capacity limits + automatic FIFO waitlists**: when a confirmed attendee leaves or refunds, the next person in line is automatically promoted and notified by email and live alert. |
| **Messy paid ticket tracking** — Organizers manually verify bank transfers or screenshots in DMs with no check-in codes or clean refund process. | **End-to-end Stripe Checkout**: reserves seats during checkout, prevents double-charges, generates unique **`DEVMEET-*` Check-In Codes**, and supports one-click Admin refunds. |
| **No-shows & last-minute silence** — Attendees forget event times or miss room/schedule changes. | **Automated 24-hour reminders**, instant **SSE live notifications**, and **email alerts** whenever an event is updated, cancelled, or reactivated. |
| **Zero operational accountability** — No record of who changed a user's role, cancelled a meetup, or refunded an order. | Persistent **Audit Logs**, **Role-Based Access Control (RBAC)**, and built-in **Grafana/Seq/Jaeger** telemetry out of the box. |

---

## Who It's For (Non-Technical User Journeys)

### 1. Developers & Attendees
- **Discover what matters:** Filter upcoming meetups by track (`.NET`, `Frontend`, `AI`, `DevOps`, `Cybersecurity`, etc.), city, date, or Free vs. Paid—or switch to **Map View** to find sessions nearby.
- **Register with confidence:** Join free events in one click, or complete a protected Stripe Checkout for paid workshops and immediately receive a confirmation email with a unique Check-In Code.
- **Fair waitlist protection:** If a meetup is full, join the waitlist. The moment a seat opens, DevMeet promotes you automatically.
- **Connect & participate:** Ask speakers questions in the **live event chat**, receive real-time **notification bell alerts**, and follow fellow engineers across Egypt.

### 2. Community Organizers
- **Publish in minutes:** Create events with built-in Egyptian hub presets (The Greek Campus, Smart Village, Creativa, Bibliotheca Alexandrina), map coordinates, tags, pricing, and capacity caps.
- **Stay in control:** Update event details, cancel or reactivate an event (automatically notifying every attendee), and verify paid attendees at the door using their Check-In Code.
- **Safe guardrails:** DevMeet prevents shrinking capacity below current confirmed attendees or accidentally deleting an event that has active paid orders.

### 3. Platform Administrators
- **Unified Command Center (`/admin`):** Monitor total revenue, paid orders, active/cancelled events, total users, and track-by-track attendance & revenue analytics from one screen.
- **RBAC Governance:** Promote trusted community leads to `Organizer` or `Moderator`, with built-in safeguards preventing admins from locking themselves out.
- **Financial & Moderation Safety:** Issue verified Stripe refunds or moderate/delete events behind explicit confirmation dialogs—with every sensitive action recorded in an immutable **Audit Log**.

### 4. Operations & SRE Teams
- **One-command deployment:** Run the entire 10-service stack (`Next.js`, `.NET API`, `PostgreSQL`, `Redis`, `Keycloak`, `Seq`, `Jaeger`, `OTel Collector`, `Prometheus`, `Grafana`) with Docker Compose.
- **Production-ready isolation:** Production overrides unpublish all internal database/cache/telemetry ports (`ports: !reset []`), enforce Redis authentication, isolate EF Core migrations (`--migrate-only`), and expose live business & runtime metrics.

### Event & Ticket Lifecycle (At a Glance)

```mermaid
flowchart LR
    A[Organizer Publishes Event] --> B{Free or Paid?}
    B -->|Free| C[User RSVPs]
    C -->|Seats Available| D[Confirmed Attendee]
    C -->|At Capacity| E[FIFO Waitlist]
    E -->|Seat Opens| D
    B -->|Paid| F[Seat Held 30m + Stripe Checkout]
    F -->|Webhook Verified| G[Confirmed + CheckInCode + Email]
    F -->|Abandoned > 35m| H[Auto-Expired & Seat Released]
    G -->|Admin Refund| I[Refunded + Seat Released to Waitlist]
```

---

## Product Capabilities at a Glance

| Capability | What Users Experience | What Powers It Under the Hood |
| :--- | :--- | :--- |
| **Smart Discovery** | Instant search, city/track/price filters, bookmarks, card & map views | SSR `initialData`, OutputCache (allowlisted query keys), Leaflet, Zustand |
| **Fair Ticketing** | Zero double-charges, 30-min checkout window, instant `DEVMEET-*` codes | Stripe Checkout, `Idempotency-Key`, PostgreSQL `pg_advisory_xact_lock`, Webhook dedup |
| **Live Discussions** | Real-time per-event Q&A chat without page reloads | SignalR Hub (`/comments`) authenticated via 30s single-use opaque tickets |
| **Real-Time Alerts** | Instant notification bell updates & toast alerts | Server-Sent Events (SSE) backed by Redis Pub/Sub + 25s heartbeats |
| **Developer Profiles** | Custom bio, cropped avatar gallery, hosted/attending events, followers | Cloudinary uploads with magic-byte verification (JPG/PNG/WebP, max 5 MB) |
| **Admin & Governance** | KPIs, track analytics, RBAC role matrix, one-click refunds, audit trail | `Features/Admin` slice, `AuditLogs` staged atomically inside DB transactions |

---

## Visual Tour

### Product & Role Experiences

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/home.png" alt="DevMeet Egypt guest landing page" width="430" />
      <br /><sub><b>Guest View — Landing Page</b> — Featured Egyptian tech meetups &amp; community tracks</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/activity-details.png" alt="User view of event details with live SignalR chat" width="430" />
      <br /><sub><b>User View — Event Details</b> — RSVP/Ticketing, location map &amp; live SignalR chat</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/create-activity.png" alt="Organizer Create Activity form with Egyptian city autocomplete" width="430" />
      <br /><sub><b>Organizer Role — Create Event</b> — Egyptian city &amp; venue autocomplete with coordinates</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/admin.png" alt="Admin Control Center with Users and Roles RBAC matrix" width="430" />
      <br /><sub><b>Admin Control Center</b> — KPIs, track analytics, RBAC roles, refunds &amp; audit logs</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/profile.png" alt="Developer profile page with bio, photos, and events" width="430" />
      <br /><sub><b>Developer Profile</b> — Bio, cropped photo gallery, hosted events &amp; follower network</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/mobile.png" alt="DevMeet Egypt responsive mobile view" width="240" />
      <br /><sub><b>Mobile Layout (390×844)</b> — Responsive drawer navigation &amp; zero horizontal overflow</sub>
    </td>
  </tr>
</table>

### Operations & Observability

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/hangfire.png" alt="Hangfire recurring background jobs dashboard" width="280" />
      <br /><sub><b>Hangfire Dashboard</b> — Recurring reminders, order expiry &amp; cleanup</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/seq.png" alt="Seq structured logging and OpenTelemetry correlated spans" width="280" />
      <br /><sub><b>Seq (Logs &amp; Traces)</b> — Structured Serilog logs + OTel spans</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/jaeger.png" alt="Jaeger distributed tracing UI" width="280" />
      <br /><sub><b>Jaeger (Tracing)</b> — Request waterfalls across API, Postgres &amp; Redis</sub>
    </td>
  </tr>
</table>

---

## Role-Based Access Control (RBAC)

Roles are managed in **Keycloak 26.1**, synchronized into `ClaimTypes.Role` on the `.NET 11` API (backed by `IUserRoleCache`), and enforced at **three layers**: Next.js Server Component guards, BFF proxy, and backend FastEndpoints policies.

| Role | Capabilities | Restricted From |
| :--- | :--- | :--- |
| **Guest** | Browse landing page, events feed, public profiles, and event details | Creating events, buying tickets, SignalR chat, `/admin` |
| **User** | RSVP free events, Stripe ticket checkout, SignalR chat, SSE notifications, profile edit, follow/unfollow | Creating/managing events (`/createActivity`, `/manage/[id]`), `/admin` |
| **Organizer** | All `User` permissions + create, edit, cancel, re-activate, and delete **owned** events + venue ticket check-in | Managing other organizers' events, `/admin` |
| **Moderator** | All `User` permissions + moderation privileges assigned from Admin Center | Full Admin role assignment &amp; Stripe refunds |
| **Admin** | Full platform access: RBAC role matrix, Stripe refunds, event moderation, `AuditLogs`, and Hangfire Dashboard | Self-removal of own `Admin` role |

---

## Enterprise Security & Reliability

DevMeet is engineered with defense-in-depth across the browser, BFF, API, and container boundaries:

- **Zero-JWT Browser Posture:** OAuth2 access & refresh tokens from Keycloak stay inside an **AES-256-GCM encrypted `HttpOnly` cookie** (`devmeet_session`) managed by the Next.js BFF—never exposed to `localStorage` or client JavaScript.
- **Single-Use Opaque Tickets for Real-Time:** Both **SSE** (`/api/notifications/stream`) and **SignalR** (`/comments`) authenticate with 30-second, single-use opaque tickets redeemed server-side—eliminating raw JWTs from URL query strings and browser memory.
- **Hardened BFF Proxy & Auth Routes:** Strict route allowlisting, path-traversal blocking, 10 MB payload caps, `Origin`/`Sec-Fetch-Site` CSRF checks, `sanitizeReturnTo` open-redirect protection, and uniform anti-enumeration responses on password resets.
- **Concurrency & Payment Integrity:** PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) protect both **Checkout** and **RSVP/Waitlist** against overbooking and double-charges. Stripe sessions expire at 30 minutes, requests include deterministic Stripe `IdempotencyKey`s, and webhooks handle async payments, partial refunds, and deduplication atomically.
- **Production Infrastructure Hardening:** `docker-compose.prod.yml` uses `ports: !reset []` so PostgreSQL, password-protected Redis, Seq, Jaeger, Prometheus, Grafana, and Keycloak are never exposed publicly, while `keycloak/realm-export.prod.json` ships with zero default dev users and strict TLS/password policies.
- **Architecture Fitness Tests:** Automated xUnit reflection tests (`ArchitectureFitnessTests`) verify slice namespaces, forbid returning EF entities or untyped `object` DTOs, and block `Shared` from depending on `Features`.

---

## Architecture

> For the complete directory tree, domain invariants, and contract generation workflow, see [ARCHITECTURE.md](ARCHITECTURE.md).

```mermaid
flowchart LR
    B[Browser / React 19] -->|HttpOnly Encrypted Cookie| BFF[Next.js 15 App Router + BFF]
    BFF -->|OIDC PKCE| KC[Keycloak 26.1]
    BFF -->|Bearer JWT / Opaque Ticket| API[.NET 11 Vertical Slice API]
    API --> PG[(PostgreSQL 17)]
    API --> RD[(Redis 7)]
    API --> EXT[Stripe / Resend / Cloudinary]
    API --> OTL[OTel Collector → Seq / Jaeger / Prometheus / Grafana]
```

**Backend (`backend/src/DevMeet.API`)** uses **Vertical Slice Architecture** across 9 self-contained feature folders (`Activities`, `Admin`, `Audit`, `Comments`, `Diagnostics` [dev-only], `Identity`, `Notifications`, `Payments`, `Profiles`), each registering its own services and recurring jobs via `IFeatureInstaller` and `IRecurringJobRegistrar`.

**Frontend (`frontend/src`)** uses a strict one-way modular layout (`app/ → modules/ → core/ & ui/`) with `error.tsx`/`global-error.tsx` boundaries and OpenAPI-synced types.

---

## Background Jobs & Observability

### Background Jobs (Hangfire + PostgreSQL)

Hangfire persists jobs in PostgreSQL (`hangfire` schema) across 3 priority queues (`critical`, `default`, `maintenance`). Each feature registers its own recurring jobs via `IRecurringJobRegistrar`:

| Job ID | Schedule (Cron) | Queue | Purpose |
| :--- | :--- | :--- | :--- |
| `activities-upcoming-reminders` | `0 * * * *` (hourly) | `default` | Atomically claims upcoming events (`ReminderSentAtUtc == null`) in batches and sends 24h reminders |
| `payments-expire-stale-orders` | `*/15 * * * *` (every 15m) | `default` | Uses set-based `ExecuteUpdateAsync` to expire `Pending` orders older than 35 minutes |
| `payments-cleanup-records` | `0 */6 * * *` (every 6h) | `maintenance` | Purges expired `IdempotencyRecords` and `ProcessedWebhookEvents` older than 90 days |
| `notifications-cleanup-old-read` | `0 4 * * *` (04:00 UTC) | `maintenance` | Deletes read `Notifications` older than 60 days |

### Telemetry & Custom Business Metrics

Every request, SQL query, Redis call, and Hangfire job is traced and metered:

- **Seq (`:5341`)** — Structured Serilog JSON logs correlated with OpenTelemetry `TraceId`s
- **Jaeger (`:16686`)** — Distributed trace waterfalls across `.NET 11`, `PostgreSQL`, `Redis`, and `Stripe`
- **Prometheus (`:19090`) & Grafana (`:3001`)** — Scrapes `/metrics` (API + Keycloak) with pre-provisioned dashboards (`api-overview`, `business-operations`, `dependencies-background`, `dotnet-runtime`) and `DevMeetMetrics` counters (`devmeet.ticket_orders.created`, `devmeet.activities.created`, `devmeet.activities.cancelled`, `devmeet.payments`, `devmeet.notifications.delivered`, `devmeet.dependency.calls`).

---

## Quick Start

> **Prerequisite:** Docker Desktop running locally.

### 1. Local Development (Full Stack + Seeded Demo Data)

```bash
git clone https://github.com/ahmed-Basal/Event-Hub.git
cd Event-Hub
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
docker compose up --build
# -> Open http://localhost:3000  (admin@test.com / Pa$$w0rd)
```

### 2. Production Mode (Isolated Internal Network + One-Shot Migrations)

```bash
# Configure production secrets in .env (POSTGRES_PASSWORD, REDIS_PASSWORD, SESSION_SECRET,
# APP_PUBLIC_URL, KEYCLOAK_PUBLIC_HOST, SEQ_FIRSTRUN_ADMINPASSWORDHASH, HANGFIRE_DASHBOARD_*)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

---

## Local Services & Demo Accounts

> Default local development values from `.env.example` / `docker-compose.yml` — production enforces explicit credentials via `.env`.

| Service | Local URL | Notes |
| :--- | :--- | :--- |
| **Web App (Next.js 15)** | `http://localhost:3000` | BFF + SSR UI |
| **API & Scalar Docs** | `http://localhost:8085/scalar/v1` | Health: `/health/live`, `/health/ready` |
| **Hangfire Dashboard** | `http://localhost:8085/hangfire` | `admin` / `admin` (dev) |
| **Keycloak Admin** | `http://localhost:8082` | `admin` / `admin` (dev) |
| **Grafana** | `http://localhost:3001` | `admin` / `.env` password |
| **Seq (Logs)** | `http://localhost:5341` | Open locally |
| **Jaeger (Traces)** | `http://localhost:16686` | Open locally |
| **Prometheus (Metrics)** | `http://localhost:19090` | Open locally |

### Seeded Demo Accounts (Development Only)

All seeded dev accounts use password: **`Pa$$w0rd`**

| Role | Email | Username | Access |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@test.com` | `admin` | Full Admin Center, RBAC, refunds, moderation, Hangfire |
| **Organizer** | `sara@test.com` | `sara` | Create/edit/cancel owned events (`act-dotnet-cairo`, etc.) |
| **Organizer** | `omar@test.com` | `omar` | Create/edit/cancel owned events (`act-react-alex`, etc.) |
| **User** | `bob@test.com` | `bob` | Browse, RSVP free events, Stripe Checkout, live chat, profile |

---

## Testing & Verification

```bash
# Backend unit, security, reliability & architecture fitness tests (46 tests)
dotnet test backend/tests/Core.Tests/Core.Tests.csproj --configuration Release

# Frontend TypeScript check, ESLint & production build
cd frontend && npx tsc --noEmit && npm run lint && npm run build

# Full-stack Playwright E2E suite against running app (13 tests)
cd frontend && npx playwright test --reporter=list
```

> **Note:** `backend/tests/Integration.Tests/Integration.Tests.csproj` uses Testcontainers (`PostgreSQL 17`) and requires an active Docker daemon.

---

## AI Agent Integration & Contributing

This repository includes a project-local Playwright CLI skill at [.agents/skills/playwright-cli/SKILL.md](.agents/skills/playwright-cli/SKILL.md) so coding agents can run and extend the RBAC and mutation E2E test suites directly.

To regenerate README screenshots from a live local instance:

```bash
cd frontend && npm run screenshots
```

Issues and pull requests are welcome. Please keep backend changes inside their vertical feature slice (`backend/src/DevMeet.API/Features/<Area>/`) and run `Core.Tests`, `npm run lint`, and `npx tsc --noEmit` before submitting.

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ahmed-Basal/Event-Hub&type=Date)](https://star-history.com/#ahmed-Basal/Event-Hub&Date)
