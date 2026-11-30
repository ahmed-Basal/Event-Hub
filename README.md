<p align="center">
  <picture>
    <source srcset="docs/assets/devmeet-logo-static.png" media="(prefers-reduced-motion: reduce)" />
    <source srcset="docs/assets/devmeet-logo-animated.gif" type="image/gif" />
    <img
      src="docs/assets/devmeet-logo-static.png"
      alt="DevMeet Egypt logo"
      width="120"
      height="120"
    />
  </picture>
</p>

<h1 align="center">DevMeet Egypt</h1>

<p align="center">
  <strong>Open-source meetup and ticketing platform for Egypt's developer community.</strong>
</p>

<p align="center">
  <a href="https://dotnet.microsoft.com/"><img src="https://img.shields.io/badge/.NET-11.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt=".NET 11" /></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15.3-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 15" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19.1-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 17" /></a>
  <a href="https://www.keycloak.org/"><img src="https://img.shields.io/badge/Keycloak-26.1-4D4D4D?style=for-the-badge&logo=keycloak&logoColor=white" alt="Keycloak 26" /></a>
  <img src="https://img.shields.io/badge/Playwright_E2E-13_passing-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright E2E 13 passing" />
  <a href="https://github.com/ahmed-Basal/Event-Hub"><img src="https://img.shields.io/github/stars/ahmed-Basal/Event-Hub?style=for-the-badge" alt="GitHub stars" /></a>
  <a href="https://github.com/ahmed-Basal/Event-Hub/commits"><img src="https://img.shields.io/github/last-commit/ahmed-Basal/Event-Hub?style=for-the-badge" alt="Last commit" /></a>
</p>

<p align="center">
  <img src="docs/assets/screenshots/activities.png" alt="DevMeet Egypt events discovery feed with filters and meetup cards" width="900" />
</p>

## What is DevMeet?

**DevMeet Egypt** brings meetup discovery, Stripe ticket sales, live SignalR discussions, and real-time SSE notifications into one self-hostable platform built for Egyptian tech communities. Organizers create and manage events with Egyptian city/venue autocomplete and automated waitlists, while admins moderate events, manage RBAC roles, issue refunds, and inspect audit logs from a unified dashboard.

Powered by a single-project **.NET 11 Vertical Slice** API (`FastEndpoints`, `EF Core`, `Hangfire`, `SignalR`), a **Next.js 15 App Router** BFF frontend (`React 19`, `MUI v7`, `TanStack Query`), **Keycloak 26.1** OIDC, and a full **Seq + Jaeger + Prometheus + Grafana** observability stack.

If this project helps your community or architecture reference, a star helps others discover it.

---

## Quick Start

> **Prerequisite:** Docker Desktop running locally.

```bash
git clone https://github.com/ahmed-Basal/Event-Hub.git
cd Event-Hub
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
docker compose up --build
# -> Open http://localhost:3000  (admin@test.com / Pa$$w0rd)
```

For production-mode containers with one-shot EF Core migrations (`--migrate-only`) and seeding disabled:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

---

## Screenshots (Product, Roles &amp; Observability)

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/home.png" alt="DevMeet Egypt guest landing page" width="430" />
      <br /><sub><b>Guest View — Landing Page</b> — Featured Egyptian tech meetups &amp; tracks</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/activity-details.png" alt="User view of event details with live SignalR chat" width="430" />
      <br /><sub><b>User View — Event Details</b> — RSVP, location map &amp; live SignalR chat</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/create-activity.png" alt="Organizer Create Activity form with Egyptian city autocomplete" width="430" />
      <br /><sub><b>Organizer Role — Create Event</b> — Egyptian city &amp; venue autocomplete with coordinates</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/admin.png" alt="Admin Control Center with Users and Roles RBAC matrix" width="430" />
      <br /><sub><b>Admin &amp; RBAC Roles View</b> — Assign/revoke roles, Stripe refunds, moderation &amp; audit logs</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/profile.png" alt="Developer profile page with bio, photos, and events" width="430" />
      <br /><sub><b>Developer Profile</b> — Bio, photos, hosted events &amp; follower network</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/hangfire.png" alt="Hangfire recurring background jobs dashboard" width="430" />
      <br /><sub><b>Hangfire Dashboard</b> — Recurring reminders, order expiration &amp; idempotency cleanup</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/seq.png" alt="Seq structured logging and OpenTelemetry correlated spans" width="430" />
      <br /><sub><b>Seq (Logs &amp; Traces)</b> — Structured Serilog events &amp; OpenTelemetry spans</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/jaeger.png" alt="Jaeger distributed tracing UI" width="430" />
      <br /><sub><b>Jaeger (Distributed Tracing)</b> — End-to-end request traces across API, Postgres &amp; Redis</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/screenshots/mobile.png" alt="DevMeet Egypt responsive mobile view" width="280" />
  <br /><sub><b>Mobile Layout (390×844)</b> — Zero horizontal overflow &amp; drawer navigation</sub>
</p>

---

## Key Features

- **Find relevant meetups fast** — Search by title, city, venue, or tag, filter by Free/Paid tickets, bookmark favorites, and switch between card and Leaflet map views.
- **Sell tickets without double-charges** — Stripe Checkout integration with `Idempotency-Key` enforcement, verified webhook processing (`checkout.session.completed`, `charge.refunded`), QR `CheckInCode`, and one-click admin refunds.
- **Engage attendees in real time** — Per-event **SignalR** chat rooms (`/comments`) and single-use-ticket **SSE** notifications (`/api/notifications/stream`) with 25 s heartbeats.
- **Keep tokens out of browser storage** — **Keycloak 26.1** OIDC runs behind a Next.js BFF that stores AES-256-GCM encrypted `HttpOnly` session cookies (`devmeet_session`) with automatic token refresh.
- **Manage events effortlessly as an Organizer** — Create, edit, cancel, or re-activate events using Egyptian city/venue autocomplete, capacity limits, and automatic FIFO waitlist promotion.
- **Govern every action as an Admin** — Assign/revoke `Admin`, `Organizer`, `Moderator`, and `User` roles, moderate events, issue refunds, and inspect persistent `AuditLogs`.
- **Monitor background jobs &amp; telemetry** — Hangfire PostgreSQL jobs (24 h reminders, stale pending order expiry, idempotency/webhook retention cleanup), Serilog + Seq, OpenTelemetry + Jaeger, Prometheus, and Grafana.

---

## Role-Based Access Control (RBAC)

Roles are managed in **Keycloak 26.1**, synced into `ClaimTypes.Role` on the `.NET 11` API, and enforced across both Next.js BFF routes and backend endpoints:

| Role | Capabilities | Restricted From |
| :--- | :--- | :--- |
| **Guest** | Browse landing page, events feed, public profiles, and event details | Creating events, buying tickets, SignalR chat, `/admin` |
| **User** | RSVP free events, Stripe ticket checkout, SignalR chat, SSE notifications, profile edit, follow/unfollow | Creating/managing events (`/createActivity`), `/admin` |
| **Organizer** | All `User` permissions + create, edit, cancel, re-activate, and delete **owned** events | Managing other organizers' events, `/admin` |
| **Moderator** | All `User` permissions + moderation privileges assigned from Admin Center | Full Admin role assignment &amp; Stripe refunds |
| **Admin** | Full access: RBAC role assignment, Stripe refunds, event moderation, `AuditLogs`, and Hangfire Dashboard | — |

---

## Background Jobs (Hangfire)

Hangfire runs inside `DevMeet.API` backed by **PostgreSQL** storage (`hangfire` schema) with 3 queues (`critical`, `default`, `maintenance`) and automatic retries. Recurring jobs are registered at startup in `RecurringJobSetup.RegisterAll`:

| Job ID | Schedule (Cron) | Queue | Purpose |
| :--- | :--- | :--- | :--- |
| `activities-upcoming-reminders` | `0 * * * *` (hourly) | `default` | Sends idempotent 24-hour reminder notifications (`ReminderSentAtUtc == null`) to confirmed attendees |
| `payments-expire-stale-orders` | `*/15 * * * *` (every 15 min) | `default` | Marks abandoned `Pending` ticket orders older than 30 minutes as `Failed` |
| `payments-cleanup-records` | `0 */6 * * *` (every 6 hours) | `maintenance` | Purges expired `IdempotencyRecords` (`ExpiresAtUtc < now`) and `ProcessedWebhookEvents` older than 90 days |
| `notifications-cleanup-old-read` | `0 4 * * *` (04:00 UTC daily) | `maintenance` | Deletes read `Notifications` older than 60 days |

---

## Observability Stack

Every API request, background job, SQL query, and Redis command is instrumented end-to-end:

| Component | Port | What It Captures |
| :--- | :--- | :--- |
| **Seq** | `:5341` | Structured Serilog JSON logs + OpenTelemetry spans with `TraceId` correlation |
| **Jaeger** | `:16686` | Distributed trace waterfall across `.NET 11`, `PostgreSQL`, `Redis`, and `Stripe` |
| **Prometheus** | `:19090` | Scrapes `/metrics` and evaluates `observability/alert-rules.yml` |
| **Grafana** | `:3001` | Pre-provisioned `business-operations` and `dependencies-background` dashboards |
| **OTel Collector** | `4317-4318` (internal) | Batches OTLP telemetry and fans out traces to both Jaeger and Seq |

---

## Architecture

> For the full directory map, database schema lifecycle, and background job topology, see [ARCHITECTURE.md](ARCHITECTURE.md).

```mermaid
flowchart LR
    B[Browser / React 19] -->|HttpOnly Cookie| BFF[Next.js 15 BFF]
    BFF -->|OIDC| KC[Keycloak 26.1]
    BFF -->|Bearer JWT| API[.NET 11 Vertical Slice API]
    API --> PG[(PostgreSQL 17)]
    API --> RD[(Redis 7)]
    API --> ST[Stripe API]
    API --> OBS[Seq / Jaeger / Prometheus]
```

---

## Local Services &amp; Dev Credentials

> Default local development values from `.env.example` / `docker-compose.yml` — change all credentials before deploying to production.

| Service | URL | Dev Credentials |
| :--- | :--- | :--- |
| **Web App (Next.js 15)** | `http://localhost:3000` | Demo accounts below |
| **API &amp; Scalar Docs** | `http://localhost:8085/scalar/v1` | Health: `/health/live`, `/health/ready` |
| **Hangfire Dashboard** | `http://localhost:8085/hangfire` | `admin` / `admin` |
| **Keycloak Admin** | `http://localhost:8082` | `admin` / `admin` |
| **Grafana** | `http://localhost:3001` | `admin` / `admin` |
| **Seq (Logs)** | `http://localhost:5341` | Open locally |
| **Jaeger (Traces)** | `http://localhost:16686` | Open locally |
| **Prometheus (Metrics)** | `http://localhost:19090` | Open locally |

### Demo Accounts (Development Only)

All seeded accounts use password: **`Pa$$w0rd`**

| Role | Email | Username | Access |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@test.com` | `admin` | Full Admin Center, RBAC, refunds, moderation, Hangfire |
| **Organizer** | `sara@test.com` | `sara` | Create/edit/cancel owned events (`act-dotnet-cairo`, etc.) |
| **Organizer** | `omar@test.com` | `omar` | Create/edit/cancel owned events (`act-react-alex`, etc.) |
| **User** | `bob@test.com` | `bob` | Browse, RSVP free events, Stripe Checkout, live chat, profile |

---

## Testing

```bash
# Backend unit & architecture fitness tests (41 tests)
dotnet test backend/tests/Core.Tests/Core.Tests.csproj --configuration Release

# Frontend type-check and lint
cd frontend && npx tsc --noEmit && npm run lint

# Full-stack Playwright E2E suite against running app (13 tests: roles-and-flows, full-mutations, complete-coverage)
cd frontend && npx playwright test --reporter=list
```

> **Note:** `backend/tests/Integration.Tests/Integration.Tests.csproj` uses Testcontainers and requires an active Docker daemon compatible with `Docker.DotNet`.

---

## AI Agent Integration

This repository includes a project-local Playwright CLI skill at [.agents/skills/playwright-cli/SKILL.md](.agents/skills/playwright-cli/SKILL.md) so coding agents can run and extend the RBAC and mutation E2E test suites directly.

To regenerate all README screenshots from a live local instance:

```bash
cd frontend && npm run screenshots
```

---

## Contributing

Issues and pull requests are welcome. Please keep backend changes inside their vertical feature slice (`backend/src/DevMeet.API/Features/<Area>/`) and run `Core.Tests`, `npm run lint`, and the Playwright E2E suite before submitting.

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ahmed-Basal/Event-Hub&type=Date)](https://star-history.com/#ahmed-Basal/Event-Hub&Date)
