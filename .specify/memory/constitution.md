# DevMeet Egypt (Event-Hub) Constitution

## Core Principles

### I. Zero-Layer Feature-First Vertical Slice Architecture (NON-NEGOTIABLE)
The `.NET 11` backend MUST follow a strict Zero-Layer Feature-First Vertical Slice Architecture under `backend/src/DevMeet.API/Features/<Area>/`.
- Legacy horizontal layers (`Entities/`, `Infrastructure/`, `Data/`, `Middleware/`, `Common/`, `Repositories/`, `Contracts/`) are strictly forbidden and blocked by `ArchitectureFitnessTests`.
- Every FastEndpoints endpoint MUST live under `DevMeet.API.Features.<Area>.Commands` or `DevMeet.API.Features.<Area>.Queries`.
- Endpoints MUST NEVER expose EF Core domain entities directly or return untyped `object` response DTOs; all responses MUST use typed DTOs wrapped in `ApiResponse<T>`.
- Each feature area owns its rich domain entities, EF Core `IEntityTypeConfiguration<T>`, services, Hangfire jobs, and parameterless `IFeatureInstaller` / `IRecurringJobRegistrar` implementations auto-discovered at startup.
- `DevMeet.API.Shared` root types MUST NOT depend on any type in `DevMeet.API.Features.*`.

### II. Concurrency Safety, Deadlock-Free Locking & Payment Integrity (NON-NEGOTIABLE)
No seat may ever be oversold, no waitlist entry double-promoted, and no attendee charged without a ticket.
- All concurrency-sensitive mutations on event capacity, attendance, waitlists, checkouts, refunds, and webhooks MUST acquire the single canonical transaction-scoped aggregate-root lock `activity:{activityId}` via `DatabaseExtensions.AcquireActivityLockAsync` (`pg_advisory_xact_lock` on PostgreSQL; `sp_getapplock` with explicit `@lockResult >= 0` assertion on SQL Server).
- `Activity` and `TicketOrder` MUST enforce optimistic concurrency (`xmin` on PostgreSQL, `RowVersion` on SQL Server) and gracefully handle `DbUpdateConcurrencyException` with `409 Conflict` or idempotent replay.
- `Idempotency-Key` checks for checkout MUST be verified inside the `activity:{id}` lock; Stripe webhooks MUST deduplicate atomically via `ProcessedWebhookEvents` primary key.
- External payment calls (`StripePaymentService`) MUST execute outside database transactions using deterministic Stripe `IdempotencyKey`s (`checkout:{orderId}`, `refund:{paymentIntentId}`).
- Pending checkouts reserve seats for 30 minutes and are swept after 35 minutes by `ExpireStalePendingOrdersJob`; late paid webhooks arriving after expiry MUST trigger an automatic refund.

### III. Dual-Engine Database Portability & Zero-Cost Cloud Resilience
The platform MUST run identically on the local/self-hosted 10-service Docker stack (PostgreSQL 17 + Redis 7 + Keycloak 26.1) and on the `$0/month` Azure Free Tier (Azure SQL Serverless AutoPause + Clerk, without Redis or Cloudinary).
- `AppDbContext.OnModelCreating` MUST remain dual-engine compatible (`Database.IsSqlServer()` swapping `xmin` → `RowVersion`, capping indexed strings at `450` / `255` chars, converting `AppUser` cascade FKs to `DeleteBehavior.NoAction`, and bootstrapping tables cleanly alongside Hangfire).
- Redis MUST remain optional: when `ConnectionStrings:Redis` is absent, caching, SignalR/SSE auth tickets (ASP.NET Data Protection `dp_*` backed by `DataProtectionKeys`), and SSE fan-out (local bounded `Channel<T>`) MUST degrade gracefully without errors.
- Cloudinary MUST remain optional: uploaded avatars and covers MUST validate binary magic bytes (JPG/PNG/WebP, max 5 MB) and fall back to `StoredPhotos` in SQL.
- Frontend SSR (`serverFetch.ts`) and Mobile (`ColdStartBanner`) MUST handle 15–40s Azure cold starts without returning HTTP 500 or crashing the UI.

### IV. Zero-JWT Browser Posture & Dual-IDP Security (NON-NEGOTIABLE)
Browser JavaScript MUST NEVER hold raw OIDC access or refresh tokens.
- Web authentication MUST operate through the Next.js BFF (`/api/auth/*`, `/api/proxy/[...path]`):
  - **Self-Hosted (Keycloak 26.1):** Authorization Code + PKCE stored in an AES-256-GCM encrypted `HttpOnly` cookie (`devmeet_session`) with automatic server-side refresh.
  - **Cloud (Clerk):** Server-side `auth().getToken()` forwarded strictly inside BFF requests.
- The BFF proxy MUST enforce CSRF `Origin`/`Sec-Fetch-Site` verification on mutating methods, strict route prefix allowlisting (blocking `/api/payments/webhook`), path-traversal rejection, and a 10 MB payload cap.
- Real-time endpoints (SignalR `/comments` and SSE `/api/notifications/stream`) MUST authenticate via 30-second single-use opaque tickets—never JWTs in query strings.
- RBAC roles (`Admin`, `Organizer`, `Moderator`, `User`) MUST be resolved from the database via `KeycloakClaimsTransformation` + `IUserRoleCache` (2-minute TTL, explicitly invalidated on role edits). Production MUST block self-demotion of the acting admin, demotion of protected owner accounts (`SeedConstants.DemoAccounts.IsProtectedOwner`), and email/username `sub` migration fallback.

### V. Atomic Auditability & Contract-Driven Clients
Every sensitive administrative, financial, and venue-security operation MUST leave an immutable audit trail, and client types MUST stay synchronized with the backend contract.
- Admin event cancellation/deletion, RBAC role changes, ticket check-ins, and order refunds MUST call `IAuditLogger.Stage(...)` so the `AuditLog` commits atomically in the same `SaveChangesAsync` transaction as the domain mutation.
- Whenever backend request/response contracts change, `backend/src/DevMeet.API/openapi.v1.json` MUST be re-exported (`--export-openapi`) and frontend TypeScript definitions regenerated via `npm run generate:api-types` (`frontend/src/core/api/schema.d.ts`).
- Mobile (`mobile/`) MUST follow Expo SDK ~58 Continuous Native Generation (no manual `ios/` or `android/` edits), use `npx expo install` for SDK-compatible packages, persist offline QR tickets and offline door check-in queues via MMKV (`redux-persist`), and gate sensitive admin/financial actions behind `biometricGuard`.

### VI. Verification, Architecture Fitness & CI Quality Gates (NON-NEGOTIABLE)
No change is complete until automated verification passes across affected surfaces.
- **Backend:** `dotnet build --configuration Release`, `Core.Tests` (unit, domain, concurrency, security, and `ArchitectureFitnessTests`), and `Integration.Tests` (PostgreSQL 17 Testcontainers migrations + endpoint integration tests) MUST pass.
- **Frontend:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, and relevant Playwright E2E specs (`frontend/e2e/`) MUST pass with zero guest 401 console noise.
- **Mobile:** `npx tsc --noEmit` and `npm test -- --watchAll=false` (Jest unit & role-matrix tests) MUST pass.
- **Docker / Infra:** `docker compose --env-file .env.example config -q` (both base and prod overrides) and container image builds MUST remain valid.

## Technology Stack & Architectural Constraints

- **Backend:** `.NET 11` (`net11.0`), ASP.NET Core, FastEndpoints 9, FluentValidation 12, EF Core 10 (Npgsql 10 + SQL Server), Hangfire 1.8 (`critical` → `default` → `maintenance` queues), SignalR, StackExchange.Redis (optional), Stripe.net, CloudinaryDotNet (optional), Brevo API v3 + SMTP fallback, Serilog + OpenTelemetry + Prometheus.
- **Web Frontend:** Next.js 15 (App Router, `output: 'standalone'`), React 19, TypeScript 5.8, MUI v7, TanStack Query v5, Zustand v5, React Hook Form + Zod, Leaflet / React-Leaflet, SignalR client, Clerk Next.js / Keycloak BFF, Playwright E2E.
- **Mobile App:** Expo ~58, React Native 0.88, Expo Router, TypeScript 6, NativeWind v4 (Tailwind), Redux Toolkit + RTK Query + Redux Persist (MMKV native / Web storage fallback), `@clerk/expo`, `@stripe/stripe-react-native`, `expo-camera`, `expo-local-authentication`, `expo-notifications`, `react-native-qrcode-svg`, Jest + React Native Testing Library.
- **Identity & Observability:** Keycloak 26.1 (`reactivities` realm + custom `devmeet` theme), Clerk Cloud, OpenTelemetry Collector, Jaeger, Seq, Prometheus (with alert rules), Grafana (4 provisioned dashboards).
- **Email Deliverability Safety:** Production MUST block outbound email delivery to synthetic/test domains (`test.com`, `example.com`, `.local`, `.invalid`, etc.) unless explicitly overridden.

## Development Workflow & Spec-Driven Process

1. **Specification First:** New capabilities or cross-cutting changes begin with `/speckit-specify` under `specs/<###-feature-name>/spec.md`, referencing the baseline domain specs (`001`–`008`).
2. **Planning & Constitution Gate:** Every `/speckit-plan` MUST verify compliance against Core Principles I–VI (VSA boundaries, canonical `activity:{id}` lock, dual-DB compatibility, BFF zero-JWT rules, atomic audit staging, OpenAPI sync, and CI test gates).
3. **Cross-Artifact Consistency:** Run `/speckit-analyze` before implementing multi-surface changes (Backend + Web + Mobile) to detect contract drift early.
4. **Windows → Linux Packaging:** Azure Linux ZIP deployments from Windows MUST normalize entry separators to POSIX `/` (never raw PowerShell `Compress-Archive`).

## Governance

- This Constitution supersedes ad-hoc conventions and undocumented shortcuts across `backend/`, `frontend/`, `mobile/`, `keycloak/`, and `observability/`.
- Any intentional deviation from Core Principles I–VI MUST be explicitly documented in the feature's `plan.md` under **Complexity Tracking** with rationale and rejected simpler alternatives.
- Amendments require updating this file, incrementing the semantic version (`MAJOR` for breaking principle removals/redefinitions, `MINOR` for new principles/sections, `PATCH` for clarifications), and verifying that existing `ArchitectureFitnessTests` and CI pipelines reflect the change.
- Baseline system specifications live in `specs/README.md` (`001` through `008`) and MUST be kept aligned whenever a major feature alters domain models, endpoints, or deployment topology.

**Version**: 1.0.0 | **Ratified**: 2026-12-11 | **Last Amended**: 2026-12-11
