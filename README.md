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
  <strong>An enterprise-grade, self-hostable meetup, ticketing, and community operations platform built for Egypt's developer ecosystem — live on Azure at $0/month.</strong>
</p>

<p align="center">
  <a href="https://devmeet-egypt-web.azurewebsites.net"><img src="docs/assets/badges/live-web.svg" alt="Live Web App on Azure" /></a>
  <a href="https://devmeet-egypt-mobile.azurewebsites.net"><img src="docs/assets/badges/live-mobile.svg" alt="Live Mobile Preview" /></a>
  <a href="https://github.com/ahmed-Basal/Event-Hub/releases/download/v1.0.0/devmeet-egypt-android.apk"><img src="docs/assets/badges/download-apk.svg" alt="Download Android APK v1.0.0" /></a>
  <a href="https://github.com/ahmed-Basal/Event-Hub/actions/workflows/ci.yml"><img src="https://github.com/ahmed-Basal/Event-Hub/actions/workflows/ci.yml/badge.svg" alt="CI Pipeline" /></a>
</p>

<p align="center">
  <a href="https://dotnet.microsoft.com/"><img src="docs/assets/badges/dotnet.svg" alt=".NET 11" /></a>
  <a href="https://nextjs.org/"><img src="docs/assets/badges/nextjs.svg" alt="Next.js 15" /></a>
  <a href="https://react.dev/"><img src="docs/assets/badges/react.svg" alt="React 19" /></a>
  <a href="https://expo.dev/"><img src="docs/assets/badges/expo.svg" alt="Expo React Native" /></a>
  <a href="https://www.postgresql.org/"><img src="docs/assets/badges/database.svg" alt="PostgreSQL and Azure SQL" /></a>
  <a href="https://redis.io/"><img src="docs/assets/badges/redis.svg" alt="Redis 7" /></a>
  <img src="docs/assets/badges/tests.svg" alt="179 Automated Tests Passing" />
</p>

<p align="center">
  <a href="#live-demo-azure-free-tier">Live Demo</a> •
  <a href="#engineering-challenges--how-they-were-solved">Engineering Challenges</a> •
  <a href="#azure-cloud-deployment-0mo-free-architecture">Azure Deploy ($0/mo)</a> •
  <a href="#product-capabilities-at-a-glance">Capabilities</a> •
  <a href="#visual-tour">Visual Tour</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start-local-docker--self-hosted">Local Quick Start</a>
</p>

---

## Live Demo (Azure Free Tier)

DevMeet Egypt is deployed live on **Microsoft Azure** using a **$0/month** cost-capped free-tier topology (`F1 Free` Linux App Services + `Azure SQL Serverless Free Offer` + Clerk Auth):

| Service | Live URL | Runtime & Tier |
| :--- | :--- | :--- |
| **Web App (Next.js 15 SSR + BFF)** | https://devmeet-egypt-web.azurewebsites.net | Azure App Service Linux (`NODE\|22-lts`, **F1 Free**, Spain Central) |
| **Mobile App (Expo Web Preview)** | https://devmeet-egypt-mobile.azurewebsites.net | Azure App Service Linux (`NODE\|22-lts`, **F1 Free**, Spain Central — React Native + Expo Router) |
| **Android Native App (`.apk`)** | [Download `devmeet-egypt-android.apk` (v1.0.0)](https://github.com/ahmed-Basal/Event-Hub/releases/download/v1.0.0/devmeet-egypt-android.apk) | Signed Android Release APK (`arm64-v8a` + `armeabi-v7a`, built via GitHub Actions CI/CD) |
| **Backend API (.NET 11 + Hangfire)** | https://devmeet-egypt-api.azurewebsites.net/health/ready | Azure App Service Linux (`dotnet\|11`, **F1 Free**, Central India) |
| **Database** | `devmeet-sql-in26` / `devmeetdb` | Azure SQL Serverless **Free Offer** (`GP_S_Gen5`, AutoPause + Local backup) |

### Live Demo Accounts (All Roles — Web & Mobile)

Use any of these pre-provisioned Clerk demo accounts on both the **Web App** and **Mobile App** (the Mobile sign-in screen also includes **1-tap Demo Role Fill** buttons). All 4 live demo accounts share the password: **`DevMeetEgypt@2026!`**

| Role | Email | Username | Password | Permissions & Flows to Test |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | `admin.demo@devmeet-egypt.com` | `demo_admin` | `DevMeetEgypt@2026!` | Full Admin Command Center, KPIs, Biometric Refunds, RBAC Role Manager (owner-protected), Event Cancel/Delete, Audit Logs, Email Test |
| **Organizer** | `organizer.demo@devmeet-egypt.com` | `demo_organizer` | `DevMeetEgypt@2026!` | Organizer Studio, Create/Edit Meetups (6 Egyptian Tech Hub Presets), Cover Upload, Pro QR Door Scanner & Offline Check-In Queue |
| **Moderator** | `moderator.demo@devmeet-egypt.com` | `demo_moderator` | `DevMeetEgypt@2026!` | Community Moderator workspace & badge, Live Q&A threads, Attendee RSVP & QR Tickets (strictly blocked from Admin & Organizer studio) |
| **Attendee (User)** | `user.demo@devmeet-egypt.com` | `demo_user` | `DevMeetEgypt@2026!` | Personalized Discover Feed, Dark Egypt Map, Free RSVP / FIFO Waitlist, Paid Sandbox Checkout (`DEVMEET-*`), Offline QR Wallet, Live Alerts |
| **Guest** | *(no login required)* | — | — | Browse Discover feed, Egypt Meetup Map, event details, and Sign-In prompts (zero 401 noise; write & privileged routes cleanly gated) |

> **Cold-Start Note:** Because this demo runs strictly at **$0/month** (`alwaysOn: false` on `F1 Free` + `AutoPause` after 60 minutes of SQL inactivity), the very first request after an idle period may take **20–40 seconds** while the App Service and Azure SQL resume. Subsequent requests respond immediately. Paid events in the live demo use the built-in **Sandbox Demo Checkout** (generating real `DEVMEET-*` check-in codes without charging real cards).

<p align="center">
  <img src="docs/assets/screenshots/activities.png" alt="DevMeet Egypt events discovery feed with filters and meetup cards" width="900" />
</p>

---

## What is DevMeet Egypt?

**DevMeet Egypt** unifies **event discovery, paid ticketing, fair automated waitlists, real-time Q&A, developer networking, and administrative governance** into one cohesive platform—engineered to run either as a **full 10-service self-hosted Docker stack** (PostgreSQL 17, Redis 7, Keycloak 26.1, Seq, Jaeger, Prometheus, Grafana) or as a **zero-cost cloud deployment on Azure** (Azure SQL Server Serverless + Clerk).

Whether it is a 20-person backend workshop in Downtown Cairo, a React meetup in Alexandria, or a 300-seat paid cloud summit in Smart Village, DevMeet handles the entire lifecycle—from seat reservation and concurrency-safe payment verification to venue QR check-in, post-event refunds, and executive analytics—without leaking sensitive tokens to the browser or overselling a single seat.

---

## Engineering Challenges & How They Were Solved

Building a production-grade ticketing and community platform across both self-hosted Docker and a zero-cost Azure cloud environment surfaced ten concrete distributed-systems and infrastructure problems:

| Engineering Challenge | Root Cause / Risk | Solution Implemented |
| :--- | :--- | :--- |
| **1. Race Conditions & Seat Overbooking** | Concurrent RSVPs, parallel Stripe/sandbox checkouts, admin refunds racing with `charge.refunded` webhooks, capacity shrinks during active checkouts, and double QR check-ins. | Unified transaction-scoped `activity:{id}` advisory lock (`pg_advisory_xact_lock` on Postgres / `sp_getapplock` with return-code validation on Azure SQL) + `xmin`/`RowVersion` optimistic concurrency + 30-min pending seat holds + in-lock `Idempotency-Key` replay. |
| **2. Dual-Engine Database Portability** | Migrating from PostgreSQL 17 to Azure SQL Server broke on `xmin` concurrency tokens, `nvarchar(max)` indexes, multiple cascade paths to `Users`, and EF Core table creation alongside Hangfire. | Runtime provider detection (`DatabaseExtensions.IsSqlServerConnection`), conditional `RowVersion` swap, automatic 450-char cap on indexed string columns, `DeleteBehavior.NoAction` on `AppUser` FKs, and `OBJECT_ID` table bootstrap alongside Hangfire's schema. |
| **3. Zero-Cost Azure & Cold-Start Resilience** | Azure `F1 Free` sleeps on idle, SQL `AutoPause` adds 20–40s resume latency, and free tiers lack managed Redis or paid object storage. | 15s SSR `AbortSignal.timeout` with client-side recovery (`HomeClient`), stateless DataProtection-encrypted `dp_*` real-time tickets when Redis is absent, DB `StoredPhoto` fallback when Cloudinary is unconfigured, and POSIX-slash ZIP packaging for Windows → Linux `OneDeploy`. |
| **4. Dual Identity Provider (Keycloak + Clerk)** | Self-hosted deployments need OIDC Keycloak with zero browser JWTs; cloud demos need managed auth without running a dedicated Keycloak server. | Next.js BFF supports both **Clerk** (dark-themed, branded sign-in/up) and **Keycloak 26.1** (AES-256-GCM encrypted `HttpOnly` cookie `devmeet_session` + PKCE), mapped uniformly on `.NET 11` via `KeycloakClaimsTransformation` and `IUserRoleCache`. |
| **5. Payment Integrity, Webhooks & Late Payments** | Duplicate webhook deliveries, abandoned checkout tabs holding seats indefinitely, payments arriving after order expiry, and safe demo checkout without live Stripe keys. | `ProcessedWebhookEvents` atomic PK dedup, deterministic Stripe `IdempotencyKey`s (`checkout:{orderId}`, `refund:{paymentIntentId}`), Hangfire `ExpireStalePendingOrdersJob` (35m cutoff), auto-refund on late paid webhooks, and `cs_sandbox_*` gated demo checkout. |
| **6. Zero-JWT Real-Time (SignalR + SSE)** | Browser `EventSource` and WebSocket handshakes cannot attach custom `Authorization` headers, tempting developers to leak JWTs in query strings. | 30s single-use opaque tickets redeemed via Redis `StringGetDeleteAsync` / `IDistributedCache`, with Redis Pub/Sub & SignalR backplane for multi-instance scale and automatic DataProtection/in-memory fallback. |
| **7. Architecture Drift & Verification** | Vertical Slice codebases erode into spaghetti dependencies when shared helpers import feature types or endpoints leak EF entities. | Automated xUnit `ArchitectureFitnessTests` enforcing slice namespaces, DTO boundaries, and `Shared` isolation—paired with `Core.Tests` (118 tests), Testcontainers Postgres integration tests, and 15 Playwright E2E tests. |
| **8. Dual-Write Reliability (Transactional Outbox)** | Writing to the DB and then sending emails/notifications outside the transaction risks lost side effects on process crash or transient failures. | Transactional Outbox (`OutboxMessages`) staged inside the same DB transaction, claimed with `FOR UPDATE SKIP LOCKED` / `UPDLOCK, READPAST`, exponential backoff retries, Dead-Letter Queue, and Admin replay endpoints. |
| **9. Query Performance & Full-Text Search** | Outer `.Include(Attendees/Waitlist)`, `ToLower()`, leading-wildcard `ILike`, and deep `OFFSET` scans degrade linearly at scale. | Projection-first queries (targeted hydration only for paged IDs), PostgreSQL `tsvector` + GIN full-text search, keyset cursor pagination (`NextCursor`), composite indexes, and `SlowQueryDbCommandInterceptor`. |
| **10. External Resilience & Distributed Rate Limiting** | Unprotected HTTP calls to email/push providers can cascade failures, while in-memory rate limiters drift across scaled instances. | Polly v8 HTTP resilience pipelines (`AddStandardResilienceHandler` circuit breakers + jittered retries) for Brevo & Expo Push, plus Redis Lua sliding-window rate limiting (`auth`, `checkout`, `upload`, `global`) with in-memory fallback. |
| **11. Azure Cloud-Native & Zero-Secret Infra** | Manual portal setup and plaintext secrets don't scale, while storing uploaded media in SQL bloats database storage. | **Azure Key Vault** + **Managed Identity** (`DefaultAzureCredential`), **Azure Blob Storage** (with Cloudinary/DB fallback), **Azure Monitor / Application Insights** OTel exporter, and **Azure Bicep** IaC (`infra/main.bicep`) with cost-capped guardrails. |

<details>
<summary><strong>▸ Deep Dive 1: Race Conditions, Advisory Locks & Optimistic Concurrency</strong></summary>

Every write path that mutates seat availability, waitlists, or ticket state serializes on a single canonical aggregate-root lock key **`activity:{activityId}`** via [`DatabaseExtensions.AcquireActivityLockAsync`](backend/src/DevMeet.API/Shared/Extensions/DatabaseExtensions.cs):

- **PostgreSQL:** `SELECT pg_advisory_xact_lock(hashtext('activity:{id}'))`
- **Azure SQL Server:** `EXEC @lockResult = sp_getapplock @Resource = 'activity:{id}', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000` — explicitly asserting `@lockResult >= 0` so a timeout or deadlock never proceeds silently without the lock.
- **Single-Lock Deadlock Prevention:** Using one canonical `activity:{id}` key across `UpdateAttendance`, `CreateCheckout`, `EditActivity`, `SandboxCompleteOrder`, `RefundOrder`, and `ProcessStripeWebhook` eliminates cross-endpoint lock-key mismatches and lock-ordering deadlocks.
- **Hardened Concurrency Edge Cases:**
  - **[CreateCheckout.cs](backend/src/DevMeet.API/Features/Payments/Commands/CreateCheckout.cs):** Re-checks `IdempotencyRecords` *inside* the lock (so simultaneous requests sharing an `Idempotency-Key` replay the cached `200` session instead of failing with `409`), and counts active `Pending` orders (< 30m old) against `MaxCapacity`.
  - **[EditActivity.cs](backend/src/DevMeet.API/Features/Activities/Commands/EditActivity.cs):** Acquires `activity:{id}` and validates `Activity.ValidateCapacityUpdate` against `Attendees.Count + activePendingOrders` so organizers cannot shrink capacity below in-flight checkouts.
  - **[RefundOrder.cs](backend/src/DevMeet.API/Features/Payments/Commands/RefundOrder.cs) & [ProcessStripeWebhook.cs](backend/src/DevMeet.API/Features/Payments/Commands/ProcessStripeWebhook.cs):** Stripe refunds execute outside DB transactions using deterministic `IdempotencyKey = "refund:{paymentIntentId}"`, then DB status mutation, FIFO waitlist promotion, and `AuditLog` staging run atomically under `activity:{id}`—preventing double waitlist promotions when an admin click races with Stripe's `charge.refunded` webhook.
  - **[SandboxCompleteOrder.cs](backend/src/DevMeet.API/Features/Payments/Commands/SandboxCompleteOrder.cs):** Acquires `activity:{id}`, handles idempotent double-clicks (`200 OK` without duplicate emails), and catches `DbUpdateConcurrencyException` (`409 Conflict`) when racing with `ExpireStalePendingOrdersJob`.
  - **[CheckInTicket.cs](backend/src/DevMeet.API/Features/Payments/Commands/CheckInTicket.cs):** Stages the `TicketCheckedIn` audit log atomically in the same `SaveChangesAsync` transaction and catches `DbUpdateConcurrencyException` (`409 Conflict`) on simultaneous venue QR scans.
  - **[SendUpcomingActivityRemindersJob.cs](backend/src/DevMeet.API/Features/Activities/SendUpcomingActivityRemindersJob.cs):** Uses `[DisableConcurrentExecution]` + conditional `ExecuteUpdateAsync` (`Where(a => a.Id == id && a.ReminderSentAtUtc == null)`) so 24-hour reminders are claimed atomically once.

</details>

<details>
<summary><strong>▸ Deep Dive 2: Dual-Engine Database Support (PostgreSQL 17 ↔ Azure SQL Server)</strong></summary>

DevMeet runs PostgreSQL 17 locally/Docker and Azure SQL Server Serverless in production from the exact same `AppDbContext` ([AppDbContext.cs](backend/src/DevMeet.API/AppDbContext.cs), [DatabaseExtensions.cs](backend/src/DevMeet.API/Shared/Extensions/DatabaseExtensions.cs)):

1. **Concurrency Token Translation:** PostgreSQL's system column `xmin` does not exist on SQL Server. When `Database.IsSqlServer()` is active, `OnModelCreating` ignores `xmin` and configures a SQL Server `RowVersion` (`byte[]`, `.IsRowVersion()`) shadow property on `Activity` and `TicketOrder`.
2. **`nvarchar(max)` Index Cap:** SQL Server rejects indexes on `nvarchar(max)` columns. `OnModelCreating` iterates all indexed `string` properties without explicit lengths and sets `MaxLength(450)` (and `255` on Stripe IDs).
3. **Multiple Cascade Paths:** SQL Server forbids multiple `ON DELETE CASCADE` paths referencing `Users`. `OnModelCreating` converts cascade foreign keys targeting `AppUser` to `DeleteBehavior.NoAction`.
4. **Coexisting with Hangfire Schema:** On startup, `Hangfire.SqlServer` creates its `[hangfire]` tables first, which causes EF Core's `EnsureCreatedAsync()` to think the database is already non-empty and skip creating application tables. `ApplyDatabaseMigrationsAsync` explicitly checks `OBJECT_ID(N'[dbo].[Users]', N'U')` and invokes `IRelationalDatabaseCreator.CreateTablesAsync()` when missing.

</details>

<details>
<summary><strong>▸ Deep Dive 3: Zero-Cost Azure Free Tier & Cold-Start Resilience</strong></summary>

Running a full-stack `.NET 11` + `Next.js 15` + `SQL Server` app at **$0.00/month** required solving four practical constraints:

1. **SSR Cold-Start Protection ([serverFetch.ts](frontend/src/core/api/serverFetch.ts)):** Next.js Server Components wrap upstream API fetches in `AbortSignal.timeout(15000)` and return `null` cleanly instead of crashing with a 500 if Azure SQL is waking from `AutoPause`, letting client components hydrate via TanStack Query once warm.
2. **Graceful Degradation Without Redis ([NotificationService.cs](backend/src/DevMeet.API/Features/Notifications/NotificationService.cs), [AuthenticationExtensions.cs](backend/src/DevMeet.API/Shared/Extensions/AuthenticationExtensions.cs)):** When `ConnectionStrings:Redis` is empty, `IDistributedCache`, `OutputCache`, and SSE fall back to in-memory/bounded channels while real-time tickets automatically switch to time-limited **ASP.NET Data Protection** (`dp_*`) tokens backed by `DataProtectionKeys` in SQL Server.
3. **Zero-Cost Media Fallback (`StoredPhoto`):** When Cloudinary credentials are omitted, uploaded avatars and event covers are validated by binary magic bytes (JPG/PNG/WebP, max 5 MB) and stored directly in the `StoredPhotos` table served through the API proxy.
4. **Windows → Linux Zip Packaging:** PowerShell's `Compress-Archive` writes `\` path separators that break extraction on Azure Linux App Service. Deployments package standalone builds using `.NET ZipArchive` with normalized POSIX `/` entry paths before running `az webapp deploy --type zip --clean true`.

</details>

<details>
<summary><strong>▸ Deep Dive 4: Dual Auth (Keycloak 26.1 BFF + Clerk) & Zero-JWT Browser Posture</strong></summary>

- **Self-Hosted Mode (Keycloak 26.1):** The Next.js BFF handles OIDC Authorization Code + PKCE and stores tokens inside an **AES-256-GCM encrypted `HttpOnly` cookie** (`devmeet_session`) with automatic token refresh in [proxy route.ts](frontend/src/app/api/proxy/%5B...path%5D/route.ts), route prefix allowlisting, path-traversal blocking, 10 MB body caps, and `Origin`/`Sec-Fetch-Site` CSRF validation.
- **Cloud Mode (Clerk):** When `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY` are configured, the BFF resolves Clerk server tokens via `auth().getToken()` and forwards Bearer JWTs to `.NET 11` (configured with Clerk's issuer in `Keycloak__Authority` / `Keycloak__ValidIssuer` and `Keycloak__Audience=none`).
- **Unified Role Resolution ([KeycloakAuth.cs](backend/src/DevMeet.API/Features/Identity/KeycloakAuth.cs), [UserRoleCache.cs](backend/src/DevMeet.API/Features/Identity/UserRoleCache.cs)):** `KeycloakClaimsTransformation` resolves DB-backed RBAC roles cached in `IUserRoleCache` (2m TTL, explicitly invalidated on admin role updates) and prevents email/username `sub` hijacking in Production (`AllowSeedUserMigrationFallback` is strictly disabled in Production).

</details>

<details>
<summary><strong>▸ Deep Dive 5: Payment Reliability, Webhooks & Sandbox Checkout</strong></summary>

- **Seat Reservation Window:** Creating a checkout reserves a seat for 30 minutes (matching Stripe's `ExpiresAt = DateTime.UtcNow.AddMinutes(30)`). Abandoned sessions are swept every 15 minutes by `ExpireStalePendingOrdersJob` (`ExecuteUpdateAsync` for `Pending` orders > 35m old).
- **Late Payment Safety Net:** If a user pays at minute 34 and the webhook arrives after the expiry job marked the order `Failed`, `ProcessStripeWebhookEndpoint` logs a critical alert and automatically triggers `paymentService.RefundPaymentAsync(paymentIntentId)` outside the DB transaction so no attendee is ever charged without a ticket.
- **Safe Demo / Sandbox Mode:** When Stripe keys are omitted, checkout issues a `cs_sandbox_{orderId}` session routed to `/payment/checkout`, allowing visitors to test the full ticket, check-in code (`DEVMEET-*`), and `My Tickets` lifecycle safely in Production while blocking non-sandbox orders from hitting `/api/payments/sandbox-complete/{orderId}`.

</details>

<details>
<summary><strong>▸ Deep Dive 6: Transactional Outbox, Query Optimization, Resilience & Distributed Rate Limiting</strong></summary>

- **Transactional Outbox (`Features/Outbox/`):** `ProcessStripeWebhook`, `SandboxCompleteOrder`, `RefundOrder`, and `UpdateAttendance` stage typed `OutboxMessage` rows inside the same EF Core transaction as domain state changes. `OutboxBackgroundService` claims batches safely across instances via `FOR UPDATE SKIP LOCKED` (PostgreSQL) or `WITH (UPDLOCK, READPAST, ROWLOCK)` (SQL Server), applies exponential backoff (`2^n * 10s`), moves exhausted messages to Dead-Letter after 5 attempts, and exposes Admin inspection/replay (`GET /api/admin/outbox`, `POST /api/admin/outbox/{id}/replay`).
- **Query Optimization, GIN Full-Text Search & Keyset Pagination (`Features/Activities/Queries/GetActivityList.cs`):** Removes outer `Include(Attendees/Waitlist)` joins in favor of targeted hydration for only the paged IDs, replaces index-breaking `ToLower()` calls, uses PostgreSQL `tsvector` + GIN index (`IX_Activities_SearchVector`) for search, supports opaque Base64Url keyset cursors (`?cursor=...`), and logs slow commands via `SlowQueryDbCommandInterceptor` (`Database:SlowQueryThresholdMs`, default `200ms`).
- **Polly v8 Resilience & Redis Lua Rate Limiting (`Shared/Extensions/ResilienceExtensions.cs`, `DistributedRateLimiting.cs`):** Protects `Brevo` and `ExpoPush` `HttpClient`s with circuit breakers, exponential jittered retries, and per-attempt timeouts. Enforces sliding-window policies (`auth`, `checkout`, `upload`, `global`) via an atomic Redis Lua sorted-set script (`X-RateLimit-*` headers) with automatic in-memory fallback when Redis is absent.

</details>

---

## Azure Cloud Deployment ($0/mo Free Architecture)

DevMeet Egypt is engineered to deploy on **Azure for Students** (or any Azure free-tier subscription) at **$0.00/month** with hard auto-pause guardrails so it never drains credits unexpectedly.

### Cloud Topology

```mermaid
flowchart LR
    U[Browser / Mobile] -->|HTTPS| WEB["Azure App Service (Linux F1 Free)<br/>devmeet-egypt-web · Spain Central<br/>Next.js 15 Standalone + BFF"]
    U -->|HTTPS| MOB["Azure App Service (Linux F1 Free)<br/>devmeet-egypt-mobile · Spain Central<br/>Expo Router Web Preview + Native App"]
    U -.->|Auth UI| CLK["Clerk Auth<br/>4 Live Demo Roles"]
    WEB -->|Bearer JWT / Internal API| API["Azure App Service (Linux F1 Free)<br/>devmeet-egypt-api · Central India<br/>.NET 11 VSA + Hangfire"]
    MOB -->|Bearer JWT + SignalR| API
    API -->|sp_getapplock + EF Core| SQL[("Azure SQL Serverless Free Offer<br/>devmeet-sql-in26 / devmeetdb<br/>AutoPause 60m · Local Backup")]
    API -.->|Optional| EXT["Stripe / Brevo / Cloudinary"]
    API -.->|Managed Identity| AZN["Azure Key Vault / Blob Storage / App Insights"]
```

### Azure Resources & Zero-Cost Guardrails (`devmeet-azure-rg`)

| Resource | Region | SKU / Tier | Cost Protection Settings | Monthly Cost |
| :--- | :--- | :--- | :--- | :--- |
| `devmeet-free-plan` + `devmeet-egypt-web` | Spain Central | **F1 Free** (`NODE\|22-lts`) | `alwaysOn: false`, standalone `node /home/site/wwwroot/server.js` | **$0.00** |
| `devmeet-api-free-plan` + `devmeet-egypt-api` | Central India | **F1 Free** (`dotnet\|11`) | `alwaysOn: false`, `dotnet /home/site/wwwroot/DevMeet.API.dll` | **$0.00** |
| `devmeet-sql-in26` / `devmeetdb` | Central India | **SQL Free Offer** (`GP_S_Gen5`) | `useFreeLimit: true` (100k vCore-sec/mo + 32 GB), `freeLimitExhaustionBehavior: AutoPause`, `autoPauseDelay: 60`, `backupStorageRedundancy: Local` | **$0.00** |

> **Why two regions (`Central India` + `Spain Central`)?** Azure for Students limits each region to one `F1 Free` Linux App Service Plan per subscription; placing the API + SQL in Central India (zero cross-region DB latency) and the Next.js frontend in Spain Central keeps both on `F1 Free` at **$0.00**.

### Required Azure App Settings

<details>
<summary><strong>▸ Backend App Settings (<code>devmeet-egypt-api</code>)</strong></summary>

| Setting | Example / Value | Purpose |
| :--- | :--- | :--- |
| `ASPNETCORE_ENVIRONMENT` | `Production` | Enforces strict prod security & hides dev diagnostics |
| `ASPNETCORE_URLS` / `WEBSITES_PORT` | `http://0.0.0.0:8080` / `8080` | Matches Azure Linux container ingress port |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false` | Serves pre-published `.NET 11` binaries directly |
| `DatabaseProvider` | `SqlServer` | Switches EF Core + Hangfire + locks to SQL Server mode |
| `ConnectionStrings__DefaultConnection` | `Server=tcp:<server>.database.windows.net,1433;Initial Catalog=devmeetdb;...` | Azure SQL Serverless connection string |
| `ApplyMigrationsOnStartup` | `true` | Bootstraps EF Core tables cleanly alongside Hangfire |
| `Seeding__Enabled` | `true` | Seeds demo events & profiles idempotently (`false` for strict prod) |
| `DisableHttpsRedirection` / `ForwardedHeaders__TrustAllProxies` | `true` / `true` | Terminates TLS at Azure App Service front-end proxy |
| `Keycloak__Authority` / `Keycloak__ValidIssuer` | `https://<your-clerk-domain>.clerk.accounts.dev` | OIDC issuer for Clerk (or Keycloak realm URL) |
| `Keycloak__Audience` | `none` | Disables audience check for default Clerk session JWTs |
| `Cors__AllowedOrigins__0` / `ClientAppUrl` | `https://<your-web>.azurewebsites.net` | Frontend CORS allowlist & payment redirect base URL |
| `Hangfire__DashboardUser` / `Hangfire__DashboardPassword` | `admin` / `<strong-secret>` | Protects `/hangfire` via Basic Auth + `Admin` role |
| `Brevo__ApiKey` / `Brevo__FromEmail` / `Brevo__ReplyToEmail` | `xkeysib-...` / `noreply@yourdomain.com` | Brevo Transactional API v3 email delivery — see [BREVO_EMAIL_DELIVERABILITY.md](docs/BREVO_EMAIL_DELIVERABILITY.md) for DKIM/SPF/DMARC anti-spam setup |

</details>

<details>
<summary><strong>▸ Frontend App Settings (<code>devmeet-egypt-web</code>)</strong></summary>

| Setting | Example / Value | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Production Next.js runtime |
| `PORT` / `WEBSITES_PORT` / `HOSTNAME` | `8080` / `8080` / `0.0.0.0` | Matches Azure Linux container port binding |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false` | Runs pre-built Next.js standalone server directly |
| `APP_PUBLIC_URL` | `https://<your-web>.azurewebsites.net` | Public origin for CSRF & redirect URLs |
| `NEXT_PUBLIC_API_URL` | `https://<your-api>.azurewebsites.net/api` | Public API URL (also required at `next build` time) |
| `NEXT_PUBLIC_HUB_URL` | `https://<your-api>.azurewebsites.net/comments` | SignalR Hub URL (also required at `next build` time) |
| `INTERNAL_API_URL` | `https://<your-api>.azurewebsites.net/api` | Upstream URL used by Next.js SSR & BFF proxy |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | `pk_test_...` / `sk_test_...` | Clerk auth keys (`NEXT_PUBLIC_*` required at build time) |
| `SESSION_SECRET` | `<32-byte-base64-secret>` | AES-256-GCM fallback BFF cookie encryption key |

</details>

> **Infrastructure as Code (Bicep):** A complete repeatable template for this topology—including optional **Managed Identity + Key Vault**, **Azure Blob Storage**, and **Application Insights**—is available at [`infra/main.bicep`](infra/main.bicep) ([infra/README.md](infra/README.md)).

### Step-by-Step Azure Provisioning & OneDeploy Guide

```bash
# 1. Provision Resource Group, Free SQL Server & Free-Offer Database (auto-pauses at $0 cap)
az group create -n devmeet-azure-rg -l centralindia
az sql server create -g devmeet-azure-rg -n <sql-server-name> -l centralindia -u devmeetadmin -p '<StrongPassword!>'
az sql server firewall-rule create -g devmeet-azure-rg -n AllowAzureServices -s <sql-server-name> --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0
az sql db create -g devmeet-azure-rg -s <sql-server-name> -n devmeetdb \
  --compute-model Serverless --edition GeneralPurpose --family Gen5 --capacity 2 \
  --use-free-limit true --free-limit-exhaustion-behavior AutoPause \
  --auto-pause-delay 60 --backup-storage-redundancy Local

# 2. Provision F1 Free App Service Plans & Linux Web Apps
az appservice plan create -g devmeet-azure-rg -n devmeet-api-free-plan -l centralindia --is-linux --sku F1
az webapp create -g devmeet-azure-rg -p devmeet-api-free-plan -n <api-app-name> --runtime "DOTNETCORE:11.0"
az webapp config set -g devmeet-azure-rg -n <api-app-name> --startup-file "dotnet /home/site/wwwroot/DevMeet.API.dll"

az appservice plan create -g devmeet-azure-rg -n devmeet-free-plan -l spaincentral --is-linux --sku F1
az webapp create -g devmeet-azure-rg -p devmeet-free-plan -n <web-app-name> --runtime "NODE:22-lts"
az webapp config set -g devmeet-azure-rg -n <web-app-name> --startup-file "node /home/site/wwwroot/server.js"
```

#### Build & Deploy Backend (`.NET 11` → `OneDeploy`)

```bash
dotnet publish backend/src/DevMeet.API/DevMeet.API.csproj -c Release -o ./artifacts/api
(cd ./artifacts/api && zip -rq ../devmeet-api.zip .)
az webapp deploy -g devmeet-azure-rg -n <api-app-name> --src-path ./artifacts/devmeet-api.zip --type zip --clean true --restart true
```

#### Build & Deploy Frontend (`Next.js 15 Standalone` → `OneDeploy`)

```bash
cd frontend
npm ci --legacy-peer-deps

# NEXT_PUBLIC_* variables are inlined at build time by Next.js
NEXT_PUBLIC_API_URL="https://<api-app-name>.azurewebsites.net/api" \
NEXT_PUBLIC_HUB_URL="https://<api-app-name>.azurewebsites.net/comments" \
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..." \
npm run build

# Assemble standalone package (server.js + .next/static + public)
mkdir -p ../artifacts/web
cp -r .next/standalone/. ../artifacts/web/
cp -r .next/static ../artifacts/web/.next/static
cp -r public ../artifacts/web/public
(cd ../artifacts/web && zip -rq ../devmeet-web.zip .)

az webapp deploy -g devmeet-azure-rg -n <web-app-name> --src-path ../artifacts/devmeet-web.zip --type zip --clean true --restart true
```

> **Windows Tip:** When zipping from PowerShell on Windows, avoid `Compress-Archive` (which embeds `\` separators on Linux). Use `tar.exe -a -c -f` or `.NET System.IO.Compression.ZipArchive` with `.Replace('\', '/')` entry names.

> **Alternative Cloud Blueprint:** A free-tier **Render.com** Docker blueprint is also included at [`render.yaml`](render.yaml) for pairing with Supabase/Neon PostgreSQL or Azure App Service.

---

## The Problem & Why DevMeet Exists

Running local tech communities in Egypt usually means duct-taping five disconnected tools together:

| Real-World Community Pain Point | How DevMeet Solves It |
| :--- | :--- |
| **Fragmented discovery** — Events get buried across WhatsApp groups, LinkedIn posts, and Facebook pages with no city, track, or price filtering. | A single searchable feed with **Egyptian city & venue autocomplete** (Cairo, Alexandria, Giza, Smart Village, etc.), track filters, Free/Paid toggles, bookmarks, and an interactive **Leaflet map view**. |
| **Oversold rooms & unfair waitlists** — Multiple attendees grab the last seat at the same time, or organizers manually message people when someone cancels. | **Advisory-locked capacity limits + automatic FIFO waitlists**: when a confirmed attendee leaves or refunds, the next person in line is automatically promoted and notified by email and live alert. |
| **Messy paid ticket tracking** — Organizers manually verify transfers or screenshots in DMs with no check-in codes or clean refund process. | **End-to-end Stripe Checkout (plus Sandbox Demo mode)**: reserves seats during checkout, prevents double-charges, generates unique **`DEVMEET-*` Check-In Codes**, and supports one-click Admin refunds. |
| **No-shows & last-minute silence** — Attendees forget event times or miss room/schedule changes. | **Automated 24-hour reminders**, instant **SSE live notifications**, and **email alerts** whenever an event is updated, cancelled, or reactivated. |
| **Zero operational accountability** — No record of who changed a user's role, cancelled a meetup, or refunded an order. | Persistent **Audit Logs**, **Role-Based Access Control (RBAC)**, and built-in **Grafana/Seq/Jaeger** telemetry out of the box. |

---

## Who It's For (User Journeys)

### 1. Developers & Attendees
- **Discover what matters:** Filter upcoming meetups by track (`.NET`, `Frontend`, `AI`, `DevOps`, `Cybersecurity`, etc.), city, date, or Free vs. Paid—or switch to **Map View** to find sessions nearby.
- **Register with confidence:** Join free events in one click, or complete protected Stripe/Sandbox Checkout for paid workshops and immediately receive a unique **`DEVMEET-*`** Check-In Code under `/tickets`.
- **Fair waitlist protection:** If a meetup is full, join the waitlist. The moment a seat opens, DevMeet promotes you automatically.
- **Connect & participate:** Ask speakers questions in the **live event chat**, receive real-time **notification bell alerts**, and follow fellow engineers across Egypt.

### 2. Community Organizers
- **Publish in minutes:** Create events with built-in Egyptian hub presets (The Greek Campus, Smart Village, Creativa, Bibliotheca Alexandrina), map coordinates, cover upload, tags, pricing, and capacity caps.
- **Stay in control:** Update event details, cancel or reactivate an event (automatically notifying every attendee), and verify paid attendees at the door using their Check-In Code.
- **Safe guardrails:** DevMeet locks the activity and prevents shrinking capacity below confirmed attendees + active pending checkouts, or accidentally deleting an event that has active paid orders.

### 3. Platform Administrators
- **Unified Command Center (`/admin`):** Monitor total revenue, paid orders, active/cancelled events, total users, and track-by-track attendance & revenue analytics from one screen.
- **RBAC Governance:** Promote trusted community leads to `Organizer` or `Moderator`, with built-in safeguards preventing admins from locking themselves out.
- **Financial & Moderation Safety:** Issue verified Stripe refunds or moderate/delete events behind explicit confirmation dialogs—with every sensitive action staged atomically into an immutable **Audit Log**.

### Event & Ticket Lifecycle

```mermaid
flowchart LR
    A[Organizer Publishes Event] --> B{Free or Paid?}
    B -->|Free| C[User RSVPs under activity lock]
    C -->|Seats Available| D[Confirmed Attendee]
    C -->|At Capacity| E[FIFO Waitlist]
    E -->|Seat Opens| D
    B -->|Paid| F[Seat Held 30m + Stripe / Sandbox Checkout]
    F -->|Webhook / Sandbox Verified| G[Confirmed + CheckInCode + Email]
    F -->|Abandoned > 35m| H[Hangfire Auto-Expired & Seat Released]
    G -->|Venue Scan| J[Checked In + Atomic Audit Log]
    G -->|Admin Refund / Webhook| I[Refunded + Seat Promoted to Waitlist]
```

---

## Product Capabilities at a Glance

| Capability | What Users Experience | What Powers It Under the Hood |
| :--- | :--- | :--- |
| **Smart Discovery** | Instant search, city/track/price filters, bookmarks, card & map views | SSR `initialData` + cold-start fallback, OutputCache, Leaflet, Zustand |
| **Fair Ticketing** | Zero overbooking, 30-min checkout window, instant `DEVMEET-*` codes | Stripe Checkout / Sandbox mode, `Idempotency-Key`, unified `activity:{id}` advisory locks, `RowVersion`/`xmin`, Webhook dedup |
| **Live Discussions** | Real-time per-event Q&A chat without page reloads | SignalR Hub (`/comments`) authenticated via opaque Redis or DataProtection `dp_*` tickets |
| **Real-Time Alerts** | Instant notification bell updates & toast alerts | Server-Sent Events (SSE) backed by Redis Pub/Sub (or local bounded `Channel<T>`) + 25s heartbeats |
| **Developer Profiles** | Custom bio, cropped avatar gallery, hosted/attending events, followers | Cloudinary uploads with DB `StoredPhoto` fallback & magic-byte verification (JPG/PNG/WebP, max 5 MB) |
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

### Operations & Observability (Self-Hosted Stack)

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

Roles are synchronized into `ClaimTypes.Role` on the `.NET 11` API (backed by `IUserRoleCache`) across both Keycloak and Clerk authentication modes, and enforced at **three layers**: Next.js Server Component guards, BFF proxy, and backend FastEndpoints policies.

| Role | Capabilities | Restricted From |
| :--- | :--- | :--- |
| **Guest** | Browse landing page, events feed, public profiles, and event details | Creating events, buying tickets, SignalR chat, `/tickets`, `/admin` |
| **User** | RSVP free events, Stripe/Sandbox ticket checkout, SignalR chat, SSE notifications, profile edit, follow/unfollow | Creating/managing events (`/createActivity`, `/manage/[id]`), `/admin` |
| **Organizer** | All `User` permissions + create, edit, cancel, re-activate, and delete **owned** events + venue ticket check-in | Managing other organizers' events, `/admin` |
| **Moderator** | All `User` permissions + moderation privileges assigned from Admin Center | Full Admin role assignment &amp; Stripe refunds |
| **Admin** | Full platform access: RBAC role matrix, Stripe refunds, event moderation, `AuditLogs`, and Hangfire Dashboard | Self-removal of own `Admin` role |

---

## Architecture

> For the complete directory tree, concurrency model, dual-database internals, and OpenAPI codegen workflow, see [ARCHITECTURE.md](ARCHITECTURE.md).

```mermaid
flowchart LR
    B[Browser / React 19] -->|HttpOnly Cookie / Clerk Session| BFF[Next.js 15 App Router + BFF]
    BFF -->|OIDC PKCE / Clerk JWT| IDP[Keycloak 26.1 or Clerk]
    BFF -->|Bearer JWT / Opaque Ticket| API[.NET 11 Vertical Slice API]
    API --> DB[(PostgreSQL 17 or Azure SQL)]
    API -.->|Optional Scale-Out| RD[(Redis 7)]
    API --> EXT[Stripe / Brevo / Cloudinary]
    API -.->|Self-Hosted Telemetry| OTL[OTel Collector → Seq / Jaeger / Prometheus / Grafana]
```

**Backend (`backend/src/DevMeet.API`)** uses **Zero-Layer Vertical Slice Architecture** across 10 self-contained feature folders (`Activities`, `Admin`, `Audit`, `Comments`, `Diagnostics` [dev-only], `Identity`, `Notifications`, `Outbox`, `Payments`, `Profiles`), each registering its own services and recurring jobs via `IFeatureInstaller` and `IRecurringJobRegistrar`.

**Frontend (`frontend/src`)** uses a strict one-way modular layout (`app/ → modules/ → core/ & ui/`) with `error.tsx`/`global-error.tsx` boundaries and `openapi-typescript` generated contracts.

---

## Background Jobs & Observability

### Background Jobs (Hangfire on PostgreSQL or Azure SQL Server)

Hangfire persists jobs in the active database (`hangfire` schema) across 3 priority queues (`critical`, `default`, `maintenance`):

| Job ID | Schedule (Cron) | Queue | Purpose |
| :--- | :--- | :--- | :--- |
| `activities-upcoming-reminders` | `0 * * * *` (hourly) | `default` | Atomically claims upcoming events (`ReminderSentAtUtc == null`) via `ExecuteUpdateAsync` and sends 24h reminders |
| `payments-expire-stale-orders` | `*/15 * * * *` (every 15m) | `default` | Uses set-based `ExecuteUpdateAsync` to expire `Pending` orders older than 35 minutes |
| `payments-cleanup-records` | `0 */6 * * *` (every 6h) | `maintenance` | Purges expired `IdempotencyRecords` and `ProcessedWebhookEvents` older than 90 days |
| `notifications-cleanup-old-read` | `0 4 * * *` (04:00 UTC) | `maintenance` | Deletes read `Notifications` older than 60 days |
| `outbox-cleanup-processed` | `0 3 * * *` (03:00 UTC) | `maintenance` | Purges processed `OutboxMessages` older than 14 days |

### Telemetry & Custom Business Metrics (Docker Compose Stack)

- **Seq (`:5341`)** — Structured Serilog JSON logs correlated with OpenTelemetry `TraceId`s
- **Jaeger (`:16686`)** — Distributed trace waterfalls across `.NET 11`, `PostgreSQL`, `Redis`, and `Stripe`
- **Prometheus (`:19090`) & Grafana (`:3001`)** — Scrapes `/metrics` with pre-provisioned dashboards (`api-overview`, `business-operations`, `dependencies-background`, `dotnet-runtime`) and `DevMeetMetrics` counters (`devmeet.ticket_orders.created`, `devmeet.activities.created`, `devmeet.activities.cancelled`, `devmeet.payments`, `devmeet.notifications.delivered`, `devmeet.dependency.calls`, `devmeet.outbox.messages`, `devmeet.db.slow_queries`, `devmeet.resilience.circuit_breaker`, `devmeet.ratelimit.rejections`).

---

## Quick Start (Local Docker & Self-Hosted)

> **Prerequisite:** Docker Desktop running locally.

### 1. Local Development (Full 10-Service Stack + Seeded Demo Data)

```bash
git clone https://github.com/ahmed-Basal/Event-Hub.git
cd Event-Hub
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
docker compose up --build
# -> Open http://localhost:3000  (admin@test.com / Pa$$w0rd)
```

### 2. Self-Hosted Production Mode (Isolated Internal Network + One-Shot Migrations)

```bash
# Configure production secrets in .env (POSTGRES_PASSWORD, REDIS_PASSWORD, SESSION_SECRET,
# APP_PUBLIC_URL, KEYCLOAK_PUBLIC_HOST, SEQ_FIRSTRUN_ADMINPASSWORDHASH, HANGFIRE_DASHBOARD_*)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

`docker-compose.prod.yml` unpublishes all internal infrastructure ports (`ports: !reset []`), enforces Redis authentication, runs a dedicated `--migrate-only` container before starting the API, and switches Keycloak to `realm-export.prod.json` (zero default dev users).

---

## Local Services & Demo Accounts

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
| **User** | `bob@test.com` | `bob` | Browse, RSVP free events, Stripe/Sandbox Checkout, live chat, profile |

---

## Cross-Platform Mobile App (`mobile/`)

DevMeet Egypt includes a full-featured **Android & iOS** mobile application built with **Expo (Development Build / EAS)**, **Expo Router**, **TypeScript**, **Redux Toolkit + RTK Query**, **MMKV Persist**, **NativeWind (Dark Neon)**, and **Clerk (`@clerk/clerk-expo`)**, connecting directly to the `.NET 11` API alongside the Next.js web app.

### Mobile Engineering Challenges & Solutions

| Mobile Engineering Challenge | Solution Implemented |
| :--- | :--- |
| **1. Offline Venue QR Wallet & Door Scanning** | `ticketsCacheSlice` persisted in encrypted **MMKV** keeps `DEVMEET-*` QR passes available with zero connectivity; tapping a pass boosts screen brightness to 100% (`expo-brightness`). Organizers get a **Pro QR Scanner** (`expo-camera` + Torch + manual fallback) with an **Offline Check-In Queue** (`offlineCheckInSlice`) that auto-syncs via `NetInfo` on reconnect. |
| **2. Smart Stripe PaymentSheet + Azure Sandbox** | `POST /api/payments/payment-intent/{activityId}` mirrors the exact `activity:{id}` advisory lock and `Idempotency-Key` replay semantics. Mobile auto-detects `isSandbox: true` (for `$0/mo` Azure demos) vs live Stripe `PaymentSheet` (`@stripe/stripe-react-native`). |
| **3. Azure Free-Tier Cold-Start Resilience** | RTK Query `baseQueryWithColdStartAndRetry` detects slow wake-ups (> 3.5s) to show a non-blocking `ColdStartBanner` and retries transient `502`/`503`/`504` GET responses automatically. |
| **4. Biometric Admin Guard & Role-Aware UX** | Sensitive Admin actions (Stripe refunds, RBAC role updates, permanent event deletion) in `mobile/app/admin/index.tsx` are gated by `expo-local-authentication` (Face ID / Fingerprint + passcode fallback) and self-lockout protection. |
| **5. Zero-Cost Egypt Map & Push Notifications** | Interactive dark-mode **Leaflet + OpenStreetMap/CartoDB** map (`$0/mo`, zero API key) with GPS **Near-Me** distance sorting, paired with **Expo Push Notifications** (`UserPushTokens`) and automatic `DeviceNotRegistered` token pruning. |

---

## Testing & Verification

```bash
# Backend unit, concurrency, outbox, query/cursor, resilience, Azure & architecture fitness tests (127 tests)
dotnet test backend/tests/Core.Tests/Core.Tests.csproj --configuration Release

# Reproducible k6 Load Tests & 50k-Row PostgreSQL EXPLAIN ANALYZE Benchmarks (see load-tests/README.md)
k6 run -e BASE_URL=http://localhost:8085 -e ACTIVITY_ID=act-dotnet-cairo -e VUS=300 -e AUTH_HEADER="Bearer <jwt>" load-tests/ticket-rush.js
k6 run -e BASE_URL=http://localhost:8085 load-tests/search-benchmark.js
psql "$DATABASE_URL" -f load-tests/seed-benchmark-data.sql

# Mobile TypeScript check, 5-role Jest/RNTL test matrix (7 suites, 37 tests) & Web export
cd mobile && npx tsc --noEmit && npm test -- --watchAll=false

# Build an installable Android APK via Expo EAS (requires free Expo account)
cd mobile && npx eas-cli build -p android --profile preview

# Frontend TypeScript check, ESLint & production build
cd frontend && npx tsc --noEmit && npm run lint && npm run build

# Full-stack Playwright E2E suite against running local app (15 tests across 4 specs)
cd frontend && npx playwright test --reporter=list

# Live Azure production smoke verification
cd frontend
PLAYWRIGHT_BASE_URL=https://devmeet-egypt-web.azurewebsites.net \
API_BASE_URL=https://devmeet-egypt-api.azurewebsites.net \
npx playwright test e2e/live-production-smoke.spec.ts --reporter=list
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
