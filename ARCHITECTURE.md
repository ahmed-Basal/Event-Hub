# DevMeet Egypt (Event-Hub) — Architecture Blueprint

> **Architecture Style:** Zero-Layer Feature-First Vertical Slice Architecture (`Features/<Area>/Commands|Queries`)  
> **Backend:** .NET 11 / ASP.NET Core / FastEndpoints / EF Core (Migrations) / PostgreSQL 17 / Redis 7 / Hangfire / OutputCache / SignalR / SSE  
> **Frontend:** Next.js 15 (App Router) / React 19 / TypeScript (`openapi-typescript`) / MUI v7 / TanStack Query (BFF Pattern)  
> **Identity:** Keycloak 26.1 (OIDC via Next.js BFF + AES-256-GCM Encrypted `HttpOnly` Session Cookie)

---

## 1. Repository & Project Topology

```text
├── frontend/                                # Next.js 15 App Router + BFF
│   ├── Dockerfile
│   └── src/
│       ├── app/                             # Pages, error boundaries, server RBAC guards, /api/auth/* & /api/proxy/*
│       ├── core/                            # Independent core: API client, schema.d.ts, auth/types.ts, bffSession, serverFetch
│       ├── layout/                          # AppShell, NavBar, Footer
│       ├── middleware.ts                    # Route guard (/createActivity, /manage, /admin)
│       ├── modules/                         # 8 Feature modules (activities, admin, comments, home, identity, notifications, payments, profiles)
│       ├── theme/                           # MUI theme & design tokens
│       └── ui/                              # Shared form fields & map component
└── backend/                                 # Single-Project .NET 11 Feature-First VSA
    ├── DevMeet.slnx                         # DevMeet.API + Core.Tests + Integration.Tests
    ├── Dockerfile                           # Defaults to ASPNETCORE_ENVIRONMENT=Production + HEALTHCHECK
    ├── src/
    │   └── DevMeet.API/
    │       ├── Program.cs                   # Minimal composition root + --migrate-only & --export-openapi CLI modes
    │       ├── AppDbContext.cs              # Minimal DbContext (DbSets + ApplyConfigurationsFromAssembly)
    │       ├── AppDbContextFactory.cs       # Design-time EF Core migration factory
    │       ├── DbSeeder.cs                  # Idempotent demo seeder (Dev/Docker only)
    │       ├── openapi.v1.json              # Exported OpenAPI 3.x contract for frontend codegen
    │       ├── Migrations/                  # Official EF Core PostgreSQL migrations
    │       ├── Shared/                      # IFeatureInstaller, IRecurringJobRegistrar, DevMeetMetrics, ExceptionMiddleware, Extensions/
    │       └── Features/                    # Self-contained vertical slices
    │           ├── Activities/              # Activity.cs (ToggleAttendance + guards + EF Config), WaitlistPromotionNotifier, ActivitiesFeature, Commands/ & Queries/
    │           ├── Admin/                   # AdminFeature, Commands/ (DeleteActivityAsAdmin, ToggleCancelActivity) & Queries/ (GetAdminDashboard)
    │           ├── Audit/                   # AuditLog.cs (Entity + EF Config + AuditLogger.Stage/LogAsync), AuditFeature & Queries/
    │           ├── Comments/                # Comment.cs, CommentHub.cs (SignalR + Redis Backplane) & Commands/CreateCommentTicket.cs
    │           ├── Diagnostics/             # Queries/DiagnosticsEndpoints.cs (filtered out outside Development)
    │           ├── Identity/                # AppUser.cs, KeycloakAuth.cs, UserRoleCache, EmailService, IdentityFeature, Commands/ & Queries/
    │           ├── Notifications/           # Notification.cs, NotificationService (Redis-backed SSE Broker), NotificationsFeature, Commands/ & Queries/
    │           ├── Payments/                # TicketOrder.cs, StripePaymentService, TicketFulfillment, PaymentsFeature, Commands/ & Queries/
    │           └── Profiles/                # ProfileEntities.cs, PhotoAccessor, ProfilesFeature, Commands/ & Queries/
    └── tests/
        ├── Core.Tests/                      # 46 Unit, Security/Reliability & ArchitectureFitnessTests
        └── Integration.Tests/               # PostgreSQL 17 Testcontainers migrations + WebApplicationFactory endpoint tests
```

---

## 2. Core Design Principles

1. **Zero-Layer Feature-First Vertical Slice Architecture (`IFeatureInstaller` & `IRecurringJobRegistrar`):**
   - There are **no horizontal layers** (`Entities/`, `Infrastructure/`, `Repositories/`, `Modules/`, `Contracts/`).
   - Every folder inside `Features/` owns its own **Rich Domain Entity + EF Core `IEntityTypeConfiguration<T>` + Services + Hangfire Jobs + DI Installer (`IFeatureInstaller`) + Job Registrar (`IRecurringJobRegistrar`) + FastEndpoints** organized into `Commands/` and `Queries/`.
   - `Program.cs` auto-discovers all feature installers via `AddApplicationFeatures()` and `AppDbContext` discovers all EF Core configurations via `ApplyConfigurationsFromAssembly()`.
   - `ArchitectureFitnessTests` in `Core.Tests` automatically enforces slice boundaries, endpoint namespaces, DTO encapsulation (no EF entities or untyped `object` responses), and ensures `DevMeet.API.Shared` never depends on `Features`.

2. **Transactional Integrity, Seat-Hold Concurrency & Multi-Instance Redis Backplane:**
   - **Advisory-Locked Checkout & Attendance:** Both `CreateCheckoutEndpoint` and `UpdateAttendanceEndpoint` use PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) inside EF Core's execution strategy to prevent overbooking, double-promotions, and same-user duplicate pending checkouts.
   - **Atomic Webhook Fulfillment & Audit Staging:** `ProcessStripeWebhookEndpoint`, `RefundOrderEndpoint`, `DeleteActivityAsAdminEndpoint`, and `ToggleCancelActivityEndpoint` stage `AuditLogs` via `IAuditLogger.Stage(...)` so domain mutations and audit trails commit in one atomic `SaveChangesAsync` transaction.
   - **Zero-JWT Real-Time Auth:** Both SSE (`/api/notifications/stream`) and SignalR (`/comments`) redeem 30-second, single-use opaque tickets issued by `POST /api/notifications/ticket` and `POST /api/comments/ticket` via `IDistributedCache` / Redis.
   - **Shared Redis Multiplexer (with graceful in-memory fallback):** When `ConnectionStrings:Redis` is present, DistributedCache, OutputCache, SignalR, and SSE Pub/Sub share a single `IConnectionMultiplexer` with `AbortOnConnectFail = false`.

3. **Backend ↔ Frontend Contract Sync (`openapi-typescript`):**
   - `dotnet run --project backend\src\DevMeet.API\DevMeet.API.csproj -- --export-openapi openapi.v1.json` generates the OpenAPI contract offline without DB/Redis dependencies.
   - `npm run generate:api-types` in `frontend/` compiles `src/core/api/schema.d.ts` directly from the OpenAPI spec.

4. **Security & Auditability:**
   - Next.js BFF keeps Keycloak tokens in an AES-256-GCM encrypted `HttpOnly` cookie (`devmeet_session`) with CSRF origin checks, proxy route allowlisting, and Server Component RBAC guards.
   - Photo uploads enforce 5 MB max size, allowed extensions/MIME types, and binary magic-byte header validation matching the extension (JPG/PNG/WebP).
   - `DevMeetMetrics` (`Meter("DevMeet")`) instruments ticket orders, activities, payments, notifications, and external dependency calls for Prometheus & Grafana.

---

## 3. Hangfire Background Jobs (PostgreSQL Storage)

- **Storage & Dashboard:** Hangfire persists jobs in PostgreSQL (`hangfire` schema) with dashboard at `/hangfire` (open in Development, restricted to `Admin` role or Basic Auth in Production).
- **Queues:** `critical` → `default` → `maintenance`.
- **Active Jobs:**
  1. `SendEmailJob` (`critical`, fire-and-forget, 3 retries): Ticket confirmation emails with `CheckInCode` & waitlist promotion emails via Resend (HTML-encoded).
  2. `ExpireStalePendingOrdersJob` (`default`, `*/15 * * * *`): Set-based `ExecuteUpdateAsync` expiring `Pending` ticket orders older than 35 minutes (releasing seats held past Stripe's 30m checkout window).
  3. `SendUpcomingActivityRemindersJob` (`default`, `0 * * * *`): Batch-limited, concurrency-locked job that atomically claims activities (`ReminderSentAtUtc == null`) before sending 24-hour reminders.
  4. `CleanupPaymentRecordsJob` (`maintenance`, `0 */6 * * *`): Removes expired `IdempotencyRecords` and `ProcessedWebhookEvents` > 90 days.
  5. `CleanupOldNotificationsJob` (`maintenance`, `0 4 * * *`): Removes read `Notifications` > 60 days.
