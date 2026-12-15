# Feature Specification: Admin Governance, Analytics & Atomic Audit Trail

**Feature Branch**: `005-admin-governance-audit`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `backend/src/DevMeet.API/Features/Admin/`, `Features/Audit/`, and `Features/Diagnostics/`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Executive Admin Command Center KPIs & Track Analytics (Priority: P1)

Administrators view platform-wide operational metrics—total revenue, paid orders, active/cancelled events, total registered users, recent ticket orders, and track-by-track attendance & revenue breakdowns—from one protected endpoint.

**Why this priority**: Gives community operators immediate visibility into platform health, revenue, and event moderation queues.

**Independent Test**: Authenticate as `Admin`, call `GET /api/admin/dashboard`, and verify accurate KPI aggregates; call as `Organizer`, `Moderator`, or `User` and verify `403 Forbidden`.

**Acceptance Scenarios**:

1. **Given** an authenticated `Admin`, **When** they request `GET /api/admin/dashboard`, **Then** the API returns aggregated KPIs, track breakdown, event management rows, and recent orders.
2. **Given** an authenticated non-Admin (`Organizer`, `Moderator`, `User`), **When** they request any `/api/admin/*` route, **Then** the API returns `403 Forbidden`.

---

### User Story 2 - Admin Event Moderation (Toggle Cancel / Safe Delete) with Atomic Audit Staging (Priority: P1)

Administrators cancel, reactivate, or permanently delete events when moderating community listings, notifying affected attendees and staging an immutable `AuditLog` in the same DB transaction.

**Why this priority**: Protects platform safety and accountability while preventing silent deletion of events with active paid orders.

**Independent Test**: Call `POST /api/admin/activities/{id}/toggle-cancel` and `DELETE /api/admin/activities/{id}` as Admin, verifying notifications to attendees, paid-order deletion guards, and atomic `AuditLogs` creation.

**Acceptance Scenarios**:

1. **Given** an active event, **When** an `Admin` calls `POST /api/admin/activities/{id}/toggle-cancel`, **Then** `IsCancelled` flips, attendees receive live/email notifications, and an `AuditLog` commits atomically in the same `SaveChangesAsync`.
2. **Given** an event moderated via `DELETE /api/admin/activities/{id}`, **When** it has no blocking paid orders (or after refund handling), **Then** the event is removed and an `AuditLog` records the deletion with actor ID, username, IP address, and `TraceId`.

---

### User Story 3 - Immutable Audit Trail Query & Email Delivery Diagnostics (Priority: P2)

Administrators inspect the chronological `AuditLogs` ledger (`GET /api/admin/audit-logs`) and verify live Brevo/SMTP deliverability via `POST /api/admin/email/test`, while developer diagnostics endpoints remain hidden outside `Development`.

**Why this priority**: Provides operational traceability for security reviews and fast troubleshooting of email credentials in cloud deployments.

**Independent Test**: Trigger a role update, check-in, refund, or event cancel, then query `GET /api/admin/audit-logs` as Admin and confirm every action appears with `ActorUserId`, `Action`, `EntityType`, `EntityId`, `DetailsJson`, `IpAddress`, and `TraceId`.

**Acceptance Scenarios**:

1. **Given** recorded sensitive actions across `Admin`, `Identity`, and `Payments`, **When** an `Admin` queries `GET /api/admin/audit-logs`, **Then** chronological audit entries are returned without allowing mutation or deletion.
2. **Given** `ASPNETCORE_ENVIRONMENT=Production`, **When** any client requests `Features/Diagnostics` endpoints or `/hangfire` without Admin/Basic Auth, **Then** diagnostics are filtered out and `/hangfire` enforces Admin or constant-time Basic Auth.

---

### Edge Cases

- What happens if a database transaction fails after `IAuditLogger.Stage(...)` is called? Because `Stage` adds to `db.AuditLogs` without saving independently, the audit record rolls back atomically with the failed domain write (zero orphan audit logs).
- What happens when `POST /api/admin/email/test` targets a synthetic domain in Production? Blocked cleanly per email deliverability rules unless configured for a real recipient.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST restrict `GET /api/admin/dashboard`, `POST /api/admin/activities/{id}/toggle-cancel`, `DELETE /api/admin/activities/{id}`, `POST /api/admin/email/test`, and `GET /api/admin/audit-logs` to `Roles(AppRoles.Admin)`.
- **FR-002**: System MUST provide `IAuditLogger.Stage(...)` and `LogAsync(...)` capturing `ActorUserId`, `ActorUsername`, `Action`, `EntityType`, `EntityId`, `DetailsJson`, `IpAddress`, `TraceId`, and `TimestampUtc`.
- **FR-003**: Sensitive mutations (`ToggleCancelActivity`, `DeleteActivityAsAdmin`, `UpdateUserRoles`, `CheckInTicket`, `RefundOrder`, `ProcessStripeWebhook`) MUST stage audit records inside the same DB transaction.
- **FR-004**: System MUST hide `Features/Diagnostics` endpoints outside `Development` and guard `/hangfire` in Production with `Admin` role or constant-time Basic Auth (`Hangfire__DashboardUser`/`Password`).

### Key Entities

- **AuditLog**: Append-only security & operations ledger (`Id`, `ActorUserId`, `ActorUsername`, `Action`, `EntityType`, `EntityId`, `DetailsJson`, `IpAddress`, `TraceId`, `TimestampUtc`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of non-Admin requests to `/api/admin/*` fail with `401` or `403` across backend tests, Playwright E2E, and Mobile `RoleFlowsMatrix.test.tsx`.
- **SC-002**: 100% of sensitive Admin/Payment mutations emit a corresponding `AuditLog` entry atomically with zero phantom entries on rollback.

## Assumptions

- Audit logs are append-only via the API; archival or retention pruning is an out-of-band DBA/compliance decision.
