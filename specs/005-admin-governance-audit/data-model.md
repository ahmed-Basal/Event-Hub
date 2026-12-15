# Data Model & Contracts: Admin Governance, Analytics & Atomic Audit Trail

## Entity: `AuditLog` (`AuditLogs` Table)

| Column | Type / Constraint | Notes |
| :--- | :--- | :--- |
| `Id` | `string` (PK) | GUID string |
| `ActorUserId` | `string(128)`, Required | Authenticated `UserId` or `"system"` |
| `ActorUsername` | `string(100)`, Nullable | Snapshot of actor's username |
| `Action` | `string(100)`, Required | e.g., `UserRolesUpdated`, `TicketCheckedIn`, `OrderRefunded`, `ActivityCancelled` |
| `EntityType` | `string(100)`, Required | Composite index `(EntityType, EntityId)` |
| `EntityId` | `string(128)`, Required | Target aggregate ID |
| `DetailsJson` | `string?`, Nullable | Serialized JSON metadata payload |
| `IpAddress` | `string(64)`, Nullable | Remote IP from `HttpContext` |
| `TraceId` | `string(128)`, Nullable | Correlates with OpenTelemetry / Seq traces |
| `TimestampUtc` | `DateTimeOffset`, Indexed | Chronological UTC timestamp |

## API Contracts

| Method & Route | Auth Policy | Notes |
| :--- | :--- | :--- |
| `GET /api/admin/dashboard` | `Roles(Admin)` | Revenue, orders, active/cancelled events, users, track breakdown |
| `POST /api/admin/activities/{id}/toggle-cancel` | `Roles(Admin)` | Flips `IsCancelled`, notifies attendees, stages `AuditLog` |
| `DELETE /api/admin/activities/{id}` | `Roles(Admin)` | Moderates/deletes activity, stages `AuditLog` |
| `POST /api/admin/email/test` | `Roles(Admin)` | Sends diagnostic email through `IEmailService` |
| `GET /api/admin/audit-logs` | `Roles(Admin)` | Lists immutable `AuditLog` entries ordered descending |
