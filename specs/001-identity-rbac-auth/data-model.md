# Data Model & Contracts: Identity, Dual-IDP Auth & RBAC Governance

## Entity: `AppUser` (`Users` Table)

| Column | Type / Constraint | Notes |
| :--- | :--- | :--- |
| `Id` | `string` (PK) | Matches IDP `sub` (Keycloak UUID or Clerk `user_*`) |
| `UserName` | `string(100)`, Required, Unique | Normalized lookup handle |
| `Email` | `string(256)`, Required, Unique | Used for notifications & owner protection check |
| `DisplayName` | `string(150)`, Required | Defaults to `UserName` if blank |
| `Bio` | `string(1000)`, Nullable | Editable via `Features/Profiles` |
| `Picture` | `string(1000)`, Nullable | Avatar URL (Cloudinary or `/api/profiles/photos/{id}/image`) |
| `Roles` | `List<string>`, Required | Validated against `AppRoles.All` (`Admin`, `Organizer`, `Moderator`, `User`); never empty |
| `SyncedAtUtc` | `DateTimeOffset` | Last IDP sync timestamp |

### Dual-Engine Rules
- On **SQL Server**, any foreign key targeting `AppUser` with `DeleteBehavior.Cascade` is rewritten to `DeleteBehavior.NoAction` in `AppDbContext.OnModelCreating` to satisfy SQL Server's multiple-cascade-path constraint.

## API Contracts

| Method & Route | Auth Policy | Request | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/account` | Authenticated | — | `ApiResponse<CurrentUserDto>` |
| `GET /api/admin/users` | `Roles(Admin)` | Optional search/pagination | `ApiResponse<List<AdminUserDto>>` |
| `POST /api/admin/users/{username}/roles` | `Roles(Admin)` | `{ roles: string[] }` | `ApiResponse<List<string>>` (`400` self-demote, `403` owner-protected, `404` missing) |

## Caching & Background Jobs

- **`IUserRoleCache`**: 2-minute TTL distributed cache keyed by `userId`, invalidated immediately in `UpdateUserRolesEndpoint`.
- **`SendEmailJob`** (`critical` queue, 3 retries): Dispatches Brevo API v3 or SMTP fallback; skips synthetic domains in Production when `BlockSyntheticRecipientsInProduction = true`.
