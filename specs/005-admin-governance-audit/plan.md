# Implementation Plan: Admin Governance, Analytics & Atomic Audit Trail

**Branch**: `005-admin-governance-audit` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/005-admin-governance-audit/spec.md`

## Summary

Deliver the `Features/Admin` executive dashboard & moderation slice and `Features/Audit` transactional audit-staging infrastructure (`IAuditLogger.Stage`), complemented by environment-gated `Features/Diagnostics` and constant-time Basic Auth / Admin protection on `/hangfire`.

## Technical Context

**Language/Version**: C# / .NET 11 (`net11.0`)

**Primary Dependencies**: FastEndpoints 9, EF Core 10, `IHttpContextAccessor`, `System.Text.Json`, Hangfire Dashboard auth filter

**Storage**: `AuditLogs` table (indexed on `TimestampUtc` and `(EntityType, EntityId)`); reads across `Activities`, `TicketOrders`, `Users`

**Testing**: xUnit (`Core.Tests`: `HangfireOptionsTests`, `SecurityAndReliabilityTests`, `ArchitectureFitnessTests`; `Integration.Tests`: `VerticalSliceEndpointTests`)

**Target Platform**: Linux containers (Docker & Azure App Service `F1 Free`)

**Project Type**: Backend vertical slices (`Admin`, `Audit`, `Diagnostics`)

**Performance Goals**: Indexed audit queries; read-only `AsNoTracking()` KPI aggregation queries in `GetAdminDashboard`

**Constraints**: Audit logs MUST commit in the same transaction as domain writes (`Stage` + `SaveChangesAsync`); Diagnostics excluded outside Development

**Scale/Scope**: 5 Admin/Audit FastEndpoints + `IAuditLogger` service

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **I. VSA**: Registered via `AdminFeature` and `AuditFeature` (`IFeatureInstaller`).
- **IV. Security**: Strict `Roles(AppRoles.Admin)` enforcement; constant-time comparison for Hangfire Basic Auth in Production.
- **V. Atomic Auditability**: `AuditLogger.Stage(...)` attaches `AuditLog` to `AppDbContext` without premature `SaveChangesAsync`.
- **VI. Verification**: Tested by unit, security, architecture fitness, and E2E RBAC suites.

## Project Structure

### Documentation (this feature)

```text
specs/005-admin-governance-audit/
├── spec.md
├── plan.md
└── data-model.md
```

### Source Code (repository root)

```text
backend/src/DevMeet.API/Features/
├── Admin/
│   ├── AdminFeature.cs
│   ├── Commands/
│   │   ├── ToggleCancelActivity.cs     # POST /api/admin/activities/{id}/toggle-cancel
│   │   ├── DeleteActivityAsAdmin.cs    # DELETE /api/admin/activities/{id}
│   │   └── SendTestEmail.cs            # POST /api/admin/email/test
│   └── Queries/
│       └── GetAdminDashboard.cs        # GET /api/admin/dashboard
└── Audit/
    ├── AuditFeature.cs
    ├── AuditLog.cs                     # AuditLog entity + EF Config + IAuditLogger / AuditLogger
    └── Queries/
        └── GetAuditLogs.cs             # GET /api/admin/audit-logs
```

**Structure Decision**: Clean separation between Admin operations (`Features/Admin`) and cross-cutting audit ledger (`Features/Audit`).

## Complexity Tracking

No constitution violations.
