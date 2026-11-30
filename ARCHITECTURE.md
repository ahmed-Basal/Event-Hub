# DevMeet Egypt (Event-Hub) — Architecture Blueprint

> **Architecture Style:** Zero-Layer Feature-First Vertical Slice Architecture (`Features/<Area>/Commands|Queries`)  
> **Backend:** .NET 11 / ASP.NET Core / FastEndpoints / EF Core (Migrations) / PostgreSQL 17 / Redis 7 / Hangfire / OutputCache / SignalR / SSE  
> **Frontend:** Next.js 15 (App Router) / React 19 / TypeScript (`openapi-typescript`) / MUI v7 / TanStack Query (BFF Pattern)  
> **Identity:** Keycloak 26.1 (OIDC via Next.js BFF React Forms + HttpOnly Encrypted Session Cookie)

---

## 1. Repository & Project Topology

```text
├── frontend/                                # Next.js 15 App Router + BFF
│   ├── Dockerfile
│   └── src/
│       ├── app/                             # Pages + /api/auth/* (Keycloak BFF) + /api/proxy/*
│       ├── core/                            # Typed Axios client, generated schema.d.ts, BFF session, SSR serverFetch
│       ├── layout/                          # AppShell, NavBar, Footer
│       ├── middleware.ts                    # Route guard (/createActivity, /manage, /admin)
│       └── modules/                         # Feature folders
└── backend/                                 # Single-Project .NET 11 Feature-First VSA
    ├── DevMeet.slnx                         # DevMeet.API + Core.Tests + Integration.Tests
    ├── Dockerfile
    ├── src/
    │   └── DevMeet.API/
    │       ├── Program.cs                   # Minimal composition root + --migrate-only & --export-openapi CLI modes
    │       ├── AppDbContext.cs              # Minimal DbContext (DbSets + ApplyConfigurationsFromAssembly)
    │       ├── AppDbContextFactory.cs       # Design-time EF Core migration factory
    │       ├── DbSeeder.cs                  # Idempotent demo seeder (Dev/Docker only)
    │       ├── openapi.v1.json              # Exported OpenAPI 3.x contract for frontend codegen
    │       ├── Migrations/                  # Official EF Core PostgreSQL migrations
    │       ├── Shared/                      # IFeatureInstaller, ExceptionMiddleware, RedisExtensions, Security, Observability, Options
    │       └── Features/                    # Zero horizontal layers — each feature owns everything it touches
    │           ├── Activities/              # Activity.cs (ToggleAttendance + guards + EF Config), WaitlistPromotionNotifier, ActivitiesFeature, Commands/ & Queries/
    │           ├── Audit/                   # AuditLog.cs (Entity + EF Config + AuditLogger), AuditFeature & Queries/
    │           ├── Comments/                # Comment.cs (Entity + EF Config) & CommentHub.cs (SignalR + Redis Backplane)
    │           ├── Diagnostics/             # Queries/DiagnosticsEndpoints.cs (Dev-only)
    │           ├── Identity/                # AppUser.cs, KeycloakAuth.cs, UserRoleCache, EmailService, IdentityFeature, Commands/ & Queries/
    │           ├── Notifications/           # Notification.cs, NotificationService (Redis-backed SSE Broker), NotificationsFeature, Commands/ & Queries/
    │           ├── Payments/                # TicketOrder.cs, StripePaymentService, TicketFulfillment (Atomic UoW), PaymentsFeature, Commands/ & Queries/
    │           └── Profiles/                # ProfileEntities.cs, PhotoAccessor, ProfilesFeature, Commands/ & Queries/
    └── tests/
        ├── Core.Tests/                      # Domain invariants, ArchitectureFitnessTests, Role cache, Stripe/Photo/SSE unit tests
        └── Integration.Tests/               # PostgreSQL 17 Testcontainers migrations + WebApplicationFactory endpoint tests
```

---

## 2. Core Design Principles

1. **Zero-Layer Feature-First Vertical Slice Architecture (`IFeatureInstaller`):**
   - There are **no horizontal layers** (`Entities/`, `Infrastructure/`, `Repositories/`, `Modules/`, `Contracts/`).
   - Every folder inside `Features/` owns its own **Rich Domain Entity + EF Core `IEntityTypeConfiguration<T>` + Services + Hangfire Jobs + DI Installer (`IFeatureInstaller`) + FastEndpoints** organized into `Commands/` and `Queries/`.
   - `Program.cs` auto-discovers all feature installers via `AddApplicationFeatures()` and `AppDbContext` discovers all EF Core configurations via `ApplyConfigurationsFromAssembly()`.
   - `ArchitectureFitnessTests` in `Core.Tests` automatically enforces slice boundaries, endpoint namespaces, and DTO encapsulation on every test run.

2. **Transactional Integrity, Seat-Hold Concurrency & Multi-Instance Redis Backplane:**
   - **Atomic Webhook Fulfillment:** `ProcessStripeWebhookEndpoint`, `SandboxCompleteOrderEndpoint`, and `RefundOrderEndpoint` commit webhook deduplication, order state transition, and `ActivityAttendee` / `Waitlist` updates inside one atomic `SaveChangesAsync` transaction before dispatching emails or SSE notifications.
   - **Paid Checkout Overselling Guard:** `CreateCheckoutEndpoint` uses a PostgreSQL transaction-scoped advisory lock (`pg_advisory_xact_lock`) inside EF's execution strategy, counting active pending orders (< 30 min) alongside confirmed attendees to reserve a seat before calling Stripe.
   - **Redis 7 Backplane (with graceful in-memory fallback):** When `ConnectionStrings:Redis` is present, SignalR, SSE single-use tickets & pub/sub, `OutputCache`, and `IUserRoleCache` (distributed user role lookup with explicit invalidation on role changes) share state seamlessly across API replicas. When absent, local development falls back cleanly to in-memory stores.

3. **Backend ↔ Frontend Contract Sync (`openapi-typescript`):**
   - `dotnet run --project backend\src\DevMeet.API\DevMeet.API.csproj -- --export-openapi openapi.v1.json` generates the OpenAPI contract offline without DB/Redis dependencies.
   - `npm run generate:api-types` in `frontend/` compiles `src/core/api/schema.d.ts` directly from the OpenAPI spec.

4. **Security & Auditability:**
   - Next.js BFF keeps Keycloak tokens in an AES-256-GCM encrypted `HttpOnly` cookie (`devmeet_session`) while React forms handle Login, Sign Up, and Password Reset.
   - Photo uploads enforce 5 MB max size, allowed extensions/MIME types, and binary magic-byte header validation (JPG/PNG/WebP).
   - Admin and financial operations record immutable entries in `AuditLogs`.

---

## 3. Hangfire Background Jobs (PostgreSQL Storage)

- **Storage & Dashboard:** Hangfire persists jobs in PostgreSQL (`hangfire` schema) with dashboard at `/hangfire` (open in Development, restricted to `Admin` in Production).
- **Queues:** `critical` → `default` → `maintenance`.
- **Active Jobs:**
  1. `SendEmailJob` (`critical`, fire-and-forget, 3 retries): Ticket confirmation emails with `CheckInCode` & waitlist promotion emails via Resend.
  2. `ExpireStalePendingOrdersJob` (`default`, `*/15 * * * *`): Expires `Pending` ticket orders older than 30 minutes (releasing reserved seats).
  3. `SendUpcomingActivityRemindersJob` (`default`, `0 * * * *`): Sends idempotent (`ReminderSentAtUtc == null`) 24-hour reminders to attendees.
  4. `CleanupPaymentRecordsJob` (`maintenance`, `0 */6 * * *`): Removes expired `IdempotencyRecords` and `ProcessedWebhookEvents` > 90 days.
  5. `CleanupOldNotificationsJob` (`maintenance`, `0 4 * * *`): Removes read `Notifications` > 60 days.
