# DevMeet Egypt (Event-Hub) — Architecture Blueprint

> **Architecture Style:** Zero-Layer Feature-First Vertical Slice Architecture (`Features/<Area>/Commands|Queries`)  
> **Backend:** .NET 11 / ASP.NET Core / FastEndpoints / EF Core (Dual Engine: PostgreSQL 17 & Azure SQL Server) / Redis 7 (optional) / Hangfire / OutputCache / SignalR / SSE  
> **Frontend:** Next.js 15 (App Router, Standalone) / React 19 / TypeScript (`openapi-typescript`) / MUI v7 / TanStack Query (BFF Pattern)  
> **Identity:** Dual IDP — Keycloak 26.1 (OIDC PKCE + AES-256-GCM Encrypted `HttpOnly` BFF Cookie) & Clerk (Cloud / Azure)  
> **Cloud Deployment:** Zero-Cost Azure (`F1 Free` Linux App Services + Azure SQL Serverless Free Offer with `AutoPause`)

---

## 1. Repository & Project Topology

```text
├── frontend/                                # Next.js 15 App Router + BFF (output: 'standalone')
│   ├── Dockerfile
│   ├── e2e/                                 # 15 Playwright E2E tests (RBAC, mutations, coverage, live smoke)
│   └── src/
│       ├── app/                             # Pages, error boundaries, server RBAC guards, /api/auth/* & /api/proxy/*
│       ├── core/                            # Independent core: API client, schema.d.ts, auth/types.ts, bffSession, serverFetch
│       ├── layout/                          # AppShell, NavBar, Footer
│       ├── middleware.ts                    # Route guard (/createActivity, /manage, /admin, /tickets)
│       ├── modules/                         # 8 Feature modules (activities, admin, comments, home, identity, notifications, payments, profiles)
│       ├── theme/                           # MUI theme, design tokens & dark Clerk appearance
│       └── ui/                              # Shared form fields & Leaflet map component
└── backend/                                 # Single-Project .NET 11 Feature-First VSA
    ├── DevMeet.slnx                         # DevMeet.API + Core.Tests + Integration.Tests
    ├── Dockerfile                           # Defaults to ASPNETCORE_ENVIRONMENT=Production + HEALTHCHECK
    ├── src/
    │   └── DevMeet.API/
    │       ├── Program.cs                   # Minimal composition root + --migrate-only & --export-openapi CLI modes
    │       ├── AppDbContext.cs              # Dual-engine DbContext (PostgreSQL xmin / SQL Server RowVersion + index/cascade guards)
    │       ├── AppDbContextFactory.cs       # Design-time EF Core migration factory
    │       ├── DbSeeder.cs                  # Idempotent demo seeder (Dev/Docker & optional Azure Demo)
    │       ├── openapi.v1.json              # Exported OpenAPI 3.x contract for frontend codegen
    │       ├── Migrations/                  # Official EF Core PostgreSQL migrations
    │       ├── Shared/                      # IFeatureInstaller, IRecurringJobRegistrar, DevMeetMetrics, ExceptionMiddleware, Extensions/
    │       └── Features/                    # Self-contained vertical slices
    │           ├── Activities/              # Activity.cs (ToggleAttendance + capacity/checkout guards + EF Config), WaitlistPromotionNotifier, Commands/ & Queries/
    │           ├── Admin/                   # AdminFeature, Commands/ (DeleteActivityAsAdmin, ToggleCancelActivity) & Queries/ (GetAdminDashboard)
    │           ├── Audit/                   # AuditLog.cs (Entity + EF Config + AuditLogger.Stage/LogAsync), AuditFeature & Queries/
    │           ├── Comments/                # Comment.cs, CommentHub.cs (SignalR + Redis Backplane) & Commands/CreateCommentTicket.cs
    │           ├── Diagnostics/             # Queries/DiagnosticsEndpoints.cs (filtered out outside Development)
    │           ├── Identity/                # AppUser.cs, KeycloakAuth.cs (Clerk + Keycloak JWT), UserRoleCache, EmailService, Commands/ & Queries/
    │           ├── Notifications/           # Notification.cs, NotificationService (Redis + local SSE Broker), Commands/ & Queries/
    │           ├── Outbox/                  # OutboxMessage.cs, OutboxProcessor (SKIP LOCKED / UPDLOCK), BackgroundService & Admin Replay
    │           ├── Payments/                # TicketOrder.cs, StripePaymentService (Stripe + Sandbox), TicketFulfillment, Commands/ & Queries/
    │           └── Profiles/                # ProfileEntities.cs (Photo + StoredPhoto), PhotoAccessor (Azure Blob / Cloudinary / DB fallback), Commands/ & Queries/
    └── tests/
        ├── Core.Tests/                      # 127 Unit, Concurrency, Outbox, Query/Cursor, Resilience, Azure & ArchitectureFitnessTests
        └── Integration.Tests/               # PostgreSQL 17 Testcontainers migrations + WebApplicationFactory endpoint tests
├── infra/                                   # Azure Bicep IaC (main.bicep: App Services, Azure SQL Free Offer, Managed Identity, Key Vault, Blob, App Insights)
└── load-tests/                              # Reproducible k6 ticket-rush/search benchmarks + 50k-row SQL EXPLAIN ANALYZE suite
```

---

## 2. Core Design Principles

1. **Zero-Layer Feature-First Vertical Slice Architecture (`IFeatureInstaller` & `IRecurringJobRegistrar`):**
   - There are **no horizontal layers** (`Entities/`, `Infrastructure/`, `Repositories/`, `Modules/`, `Contracts/`).
   - Every folder inside `Features/` owns its own **Rich Domain Entity + EF Core `IEntityTypeConfiguration<T>` + Services + Hangfire Jobs + DI Installer (`IFeatureInstaller`) + Job Registrar (`IRecurringJobRegistrar`) + FastEndpoints** organized into `Commands/` and `Queries/`.
   - `Program.cs` auto-discovers all feature installers via `AddApplicationFeatures()` and `AppDbContext` discovers all EF Core configurations via `ApplyConfigurationsFromAssembly()`.
   - `ArchitectureFitnessTests` in `Core.Tests` automatically enforces slice boundaries, endpoint namespaces, DTO encapsulation (no EF entities or untyped `object` responses), and ensures `DevMeet.API.Shared` never depends on `Features`.

2. **Unified Concurrency Control, Seat-Hold Integrity & Deadlock-Free Locking:**
   - **Canonical Aggregate-Root Lock (`DatabaseExtensions.AcquireActivityLockAsync`):** All concurrency-sensitive mutations (`UpdateAttendanceEndpoint`, `CreateCheckoutEndpoint`, `EditActivityEndpoint`, `SandboxCompleteOrderEndpoint`, `RefundOrderEndpoint`, `ProcessStripeWebhookEndpoint`) serialize inside EF Core's execution strategy transaction on the single canonical key `activity:{activityId}`:
     - **PostgreSQL:** `SELECT pg_advisory_xact_lock(hashtext('activity:{id}'))`
     - **Azure SQL Server:** `EXEC @lockResult = sp_getapplock @Resource = 'activity:{id}', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000` (explicitly throwing if `@lockResult < 0`).
   - **Optimistic Concurrency & Conflict Handling:** Both `Activity` and `TicketOrder` carry row-version tokens (`xmin` on PostgreSQL, `RowVersion` on SQL Server). All state-mutating endpoints handle `DbUpdateConcurrencyException` gracefully (`409 Conflict` or idempotent replay).
   - **Capacity & Checkout Guards:** `CreateCheckoutEndpoint` re-checks `IdempotencyRecords` inside the lock and reserves seats for 30-minute pending checkouts; `EditActivityEndpoint` runs `Activity.ValidateCapacityUpdate` under the lock against confirmed attendees + active pending checkouts.
   - **Atomic Webhook Fulfillment, Check-In & Audit Staging:** `ProcessStripeWebhookEndpoint`, `RefundOrderEndpoint`, `CheckInTicketEndpoint`, `DeleteActivityAsAdminEndpoint`, and `ToggleCancelActivityEndpoint` stage `AuditLogs` via `IAuditLogger.Stage(...)` so domain mutations and audit trails commit in one atomic `SaveChangesAsync` transaction. External Stripe HTTP calls (`RefundPaymentAsync`, `CreateCheckoutSessionAsync`) execute outside DB transactions using deterministic Stripe `IdempotencyKey`s (`checkout:{orderId}`, `refund:{paymentIntentId}`).

3. **Dual-Engine Database Portability (PostgreSQL 17 ↔ Azure SQL Server):**
   - `DatabaseExtensions.IsSqlServerConnection` detects SQL Server automatically from `DatabaseProvider=SqlServer|AzureSql` or Azure SQL connection string signatures.
   - When running against SQL Server, `AppDbContext.OnModelCreating` swaps `xmin` → `RowVersion`, caps indexed `string` columns at `450` chars (`255` for Stripe IDs), and switches `AppUser` cascade foreign keys to `DeleteBehavior.NoAction` to avoid SQL Server's multiple-cascade-path restriction.
   - On startup, `ApplyDatabaseMigrationsAsync` checks `OBJECT_ID(N'[dbo].[Users]', N'U')` and invokes `IRelationalDatabaseCreator.CreateTablesAsync()` on SQL Server so EF Core application tables initialize cleanly even after `Hangfire.SqlServer` creates its `[hangfire]` schema first.

4. **Graceful Degradation for Zero-Cost Cloud Deployments (Azure Free Tier):**
   - **Redis Optionality:** When `ConnectionStrings:Redis` is present, DistributedCache, OutputCache, SignalR, and SSE Pub/Sub share a single `IConnectionMultiplexer` (`AbortOnConnectFail = false`). When absent (e.g., Azure `F1 Free`), real-time auth falls back to time-limited ASP.NET Data Protection (`dp_*`) tickets persisted in SQL (`DataProtectionKeys`) and local bounded `Channel<NotificationDto>` delivery.
   - **Storage Optionality:** When Azure Blob Storage (`AzureBlobStorage`) and Cloudinary credentials are absent, uploaded photos are magic-byte verified (JPG/PNG/WebP, max 5 MB) and persisted in `StoredPhotos`. When `AzureBlobStorage:ServiceUri` is configured, uploads authenticate via `DefaultAzureCredential` (Managed Identity).
   - **Cold-Start SSR Resilience:** `serverFetch.ts` enforces a 15-second `AbortSignal.timeout` so Azure `F1` / SQL `AutoPause` cold starts degrade smoothly to client-side hydration rather than returning HTTP 500.

5. **Backend ↔ Frontend Contract Sync (`openapi-typescript`):**
   - `dotnet run --project backend/src/DevMeet.API/DevMeet.API.csproj -- --export-openapi openapi.v1.json` generates the OpenAPI contract offline without DB/Redis dependencies.
   - `npm run generate:api-types` in `frontend/` compiles `src/core/api/schema.d.ts` directly from the OpenAPI spec.

6. **Security, Resilience, Rate Limiting & Telemetry:**
   - Next.js BFF supports both **Keycloak 26.1** (AES-256-GCM encrypted `HttpOnly` cookie `devmeet_session` + PKCE) and **Clerk** (server-side `auth().getToken()`), enforcing CSRF origin checks, proxy route allowlisting, 10 MB payload caps, and Server Component RBAC guards.
   - `DevMeetMetrics` (`Meter("DevMeet")`) instruments ticket orders, activities, payments, notifications, external dependency calls, outbox lifecycle, slow DB queries, circuit breaker transitions, and rate-limit rejections for Prometheus & Grafana.
   - **Polly v8 (`ResilienceExtensions`):** External HTTP clients (`Brevo`, `ExpoPush`) use `AddStandardResilienceHandler` (circuit breakers, exponential backoff with jitter, and per-attempt/total timeouts).
   - **Distributed Rate Limiting (`DistributedRateLimiting`):** Atomic Redis Lua sliding-window script (`auth`, `checkout`, `upload`, `global` policies) emitting `X-RateLimit-*` headers with automatic in-memory fallback.
   - **Transactional Outbox & Query Optimization:** Side effects stage in `OutboxMessages` inside DB transactions and dispatch via `SKIP LOCKED` / `UPDLOCK, READPAST` with exponential backoff and Admin dead-letter replay; `GetActivityList` uses projection-first hydration, PostgreSQL `tsvector` + GIN search, keyset cursor pagination, and `SlowQueryDbCommandInterceptor`.
   - **Azure Cloud-Native Extensions:** Optional **Azure Key Vault** configuration provider (`DefaultAzureCredential`), **Azure Monitor / Application Insights** OpenTelemetry trace & metric exporter (`APPLICATIONINSIGHTS_CONNECTION_STRING`), and **Azure Bicep** IaC (`infra/main.bicep`).

---

## 3. Hangfire Background Jobs (PostgreSQL or SQL Server Storage)

- **Storage & Dashboard:** Hangfire persists jobs in the configured database (`hangfire` schema via `Hangfire.PostgreSql` or `Hangfire.SqlServer`) with dashboard at `/hangfire` (open in Development, restricted to `Admin` role or constant-time Basic Auth in Production).
- **Queues:** `critical` → `default` → `maintenance`.
- **Active Jobs:**
  1. `SendEmailJob` (`critical`, fire-and-forget, 3 retries): Ticket confirmation emails with `CheckInCode` & waitlist promotion emails via Brevo / SMTP (HTML-encoded).
  2. `ExpireStalePendingOrdersJob` (`default`, `*/15 * * * *`): Set-based `ExecuteUpdateAsync` expiring `Pending` ticket orders older than 35 minutes (releasing seats held past Stripe's 30m checkout window).
  3. `SendUpcomingActivityRemindersJob` (`default`, `0 * * * *`): Batch-limited, concurrency-locked (`[DisableConcurrentExecution]`) job that atomically claims activities (`ReminderSentAtUtc == null`) before sending 24-hour reminders.
  4. `CleanupPaymentRecordsJob` (`maintenance`, `0 */6 * * *`): Removes expired `IdempotencyRecords` and `ProcessedWebhookEvents` > 90 days.
  5. `CleanupOldNotificationsJob` (`maintenance`, `0 4 * * *`): Removes read `Notifications` > 60 days.
  6. `CleanupOutboxMessagesJob` (`maintenance`, `0 3 * * *`): Removes processed `OutboxMessages` > 14 days.
