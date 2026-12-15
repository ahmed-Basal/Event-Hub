# Implementation Plan: Identity, Dual-IDP Auth & RBAC Governance

**Branch**: `001-identity-rbac-auth` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/001-identity-rbac-auth/spec.md`

## Summary

Implement and maintain a zero-layer vertical slice (`Features/Identity`) supporting dual OIDC identity providers (Keycloak 26.1 for self-hosted Docker and Clerk for Azure), database-backed RBAC claims transformation with 2-minute distributed caching, owner-protected role governance with atomic audit logging, and resilient Brevo/SMTP transactional email delivery via Hangfire.

## Technical Context

**Language/Version**: C# / .NET 11 (`net11.0`)

**Primary Dependencies**: FastEndpoints 9, FluentValidation 12, `Microsoft.AspNetCore.Authentication.JwtBearer`, EF Core 10, Hangfire 1.8, Brevo HTTP API v3 / `System.Net.Mail`

**Storage**: PostgreSQL 17 (Docker/local) or Azure SQL Server Serverless (`Users` table), optional Redis 7 for `IUserRoleCache`

**Testing**: xUnit (`Core.Tests`: `KeycloakClaimsTransformationTests`, `DemoAccountsAndOwnerGuardTests`, `BrevoEmailServiceTests`, `ArchitectureFitnessTests`; `Integration.Tests`)

**Target Platform**: Linux containers (Docker & Azure App Service `F1 Free`)

**Project Type**: Backend vertical slice + Keycloak realm configuration

**Performance Goals**: Role lookup cached (<2 ms hit); email dispatch non-blocking via Hangfire `critical` queue

**Constraints**: Zero raw JWTs in browser; Production blocks `AllowSeedUserMigrationFallback` and synthetic email recipients

**Scale/Scope**: 4 RBAC roles (`Admin`, `Organizer`, `Moderator`, `User`), 3 FastEndpoints, 1 Hangfire email job

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **I. VSA**: All endpoints reside under `DevMeet.API.Features.Identity.Commands|Queries`; registered via `IdentityFeature : IFeatureInstaller`.
- **III. Dual-DB & Cloud Resilience**: `AppUser` FKs converted to `DeleteBehavior.NoAction` on SQL Server; `IUserRoleCache` degrades to in-memory cache when Redis is absent.
- **IV. Zero-JWT & Dual-IDP Security**: Supports both Keycloak and Clerk issuers; enforces owner & self-demotion guards.
- **V. Atomic Auditability**: `UpdateUserRolesEndpoint` stages `UserRolesUpdated` via `IAuditLogger.Stage(...)` inside `SaveChangesAsync`.
- **VI. Verification**: Covered by dedicated xUnit tests in `Core.Tests` and `Integration.Tests`.

## Project Structure

### Documentation (this feature)

```text
specs/001-identity-rbac-auth/
├── spec.md
├── plan.md
└── data-model.md
```

### Source Code (repository root)

```text
backend/src/DevMeet.API/
├── Shared/
│   ├── AppRoles.cs
│   ├── SeedConstants.cs
│   └── Extensions/AuthenticationExtensions.cs
└── Features/Identity/
    ├── IdentityFeature.cs
    ├── AppUser.cs
    ├── KeycloakAuth.cs
    ├── UserRoleCache.cs
    ├── EmailService.cs
    ├── Commands/
    │   └── UpdateUserRoles.cs          # POST /api/admin/users/{username}/roles
    └── Queries/
        ├── GetCurrentUser.cs           # GET /api/account
        └── GetUsersWithRoles.cs        # GET /api/admin/users

keycloak/
├── init-keycloak-db.sql
├── realm-export.json
├── realm-export.prod.json
└── themes/devmeet/login/

backend/tests/Core.Tests/
├── KeycloakClaimsTransformationTests.cs
├── DemoAccountsAndOwnerGuardTests.cs
└── BrevoEmailServiceTests.cs
```

**Structure Decision**: Self-contained vertical slice under `backend/src/DevMeet.API/Features/Identity/` paired with Keycloak realm assets in `keycloak/`.

## Complexity Tracking

No constitution violations.
