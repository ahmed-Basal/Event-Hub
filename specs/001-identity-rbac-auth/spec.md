# Feature Specification: Identity, Dual-IDP Auth & RBAC Governance

**Feature Branch**: `001-identity-rbac-auth`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `backend/src/DevMeet.API/Features/Identity/` and `keycloak/`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dual-IDP Authentication & Automatic User Projection (Priority: P1)

Any developer signing in via **Keycloak 26.1** (self-hosted Docker) or **Clerk** (Azure cloud) has their JWT validated by `.NET 11` and projected into a local `AppUser` record synchronized on login without exposing raw tokens to browser JavaScript.

**Why this priority**: Authentication and identity synchronization underpin every protected endpoint, profile, ticket, and RBAC permission across web and mobile.

**Independent Test**: Authenticate as a valid Clerk or Keycloak user, call `GET /api/account`, and verify an `AppUser` record is created/synced with resolved database roles and zero token leakage.

**Acceptance Scenarios**:

1. **Given** an authenticated user with a valid Clerk or Keycloak Bearer JWT, **When** they call `GET /api/account`, **Then** the API returns their `AppUser` profile, username, display name, email, picture, and effective roles.
2. **Given** a first-time user authenticating via the IDP, **When** `KeycloakClaimsTransformation` processes their `sub` claim, **Then** a new `AppUser` projection is persisted with default role `User` (or mapped demo/seed roles when permitted).
3. **Given** an unauthenticated guest, **When** they call protected routes, **Then** the API returns `401 Unauthorized` without crashing or mutating state.

---

### User Story 2 - Admin RBAC Role Management with Self-Lockout & Owner Protection (Priority: P1)

Platform administrators view all registered users with their assigned roles and promote/demote community leads between `User`, `Moderator`, `Organizer`, and `Admin`, while the system blocks unsafe demotions and immediately invalidates role caches.

**Why this priority**: Community governance depends on delegating `Organizer` and `Moderator` permissions safely while preventing accidental admin lockout or hijacking of protected platform owners.

**Independent Test**: Sign in as Admin, call `GET /api/admin/users` and `POST /api/admin/users/{username}/roles`, and verify DB update, `UserRolesUpdated` audit log entry, and immediate cache invalidation.

**Acceptance Scenarios**:

1. **Given** an authenticated `Admin`, **When** they call `POST /api/admin/users/{username}/roles` with `["Organizer", "User"]`, **Then** the target user's roles update, an `AuditLog` (`UserRolesUpdated`) commits atomically, and `IUserRoleCache.InvalidateAsync` evicts the cached entry.
2. **Given** an authenticated `Admin`, **When** they attempt to remove their own `Admin` role, **Then** the API rejects the request with `400 Bad Request` (`You cannot remove your own Admin role.`).
3. **Given** any `Admin`, **When** they attempt to remove the `Admin` role from a protected platform owner (`SeedConstants.DemoAccounts.IsProtectedOwner`), **Then** the API rejects the request with `403 Forbidden`.

---

### User Story 3 - Transactional Email Dispatch with Deliverability Guardrails (Priority: P2)

The platform sends transactional HTML emails (ticket confirmations, waitlist promotions, event updates, reminders, and admin tests) asynchronously via Hangfire (`critical` queue) using Brevo API v3 with SMTP fallback while blocking synthetic domains in production.

**Why this priority**: Reliable email delivery prevents missed events and improves ticket trust without risking sender reputation on test domains.

**Independent Test**: Trigger `IEmailDispatcher.EnqueueEmail(...)` or `POST /api/admin/email/test`, verify Hangfire enqueues `SendEmailJob` with retries, and verify synthetic recipients (e.g., `@test.com`, `@example.com`) are suppressed in Production.

**Acceptance Scenarios**:

1. **Given** `Brevo:ApiKey` is configured, **When** `SendEmailJob` executes for a real recipient, **Then** the email is dispatched via Brevo Transactional API v3 (`https://api.brevo.com/v3/smtp/email`).
2. **Given** Brevo is unconfigured and `Smtp` credentials exist, **When** `SendEmailJob` executes, **Then** the system falls back to `SystemNetSmtpTransport`.
3. **Given** `ASPNETCORE_ENVIRONMENT=Production` and a recipient at `user@example.com` or `*.local`, **When** dispatch is attempted with `BlockSyntheticRecipientsInProduction=true`, **Then** the outbound send is safely skipped.

---

### Edge Cases

- What happens when a user's `email` or `username` matches a seeded account in Production under a different `sub`? `AllowSeedUserMigrationFallback` is strictly disabled in Production to prevent `sub` hijacking.
- What happens when `UpdateUserRoles` receives an unknown role name or empty role array? `UpdateUserRolesValidator` rejects with `400 Bad Request`.
- What happens when Redis is unavailable for `IUserRoleCache`? Cache falls back cleanly to in-memory distributed cache with 2-minute TTL.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST validate OIDC JWTs from either Keycloak 26.1 (`reactivities` realm) or Clerk Cloud via configurable `Keycloak:Authority`, `Keycloak:ValidIssuer`, and `Keycloak:Audience` (supporting `none` for Clerk).
- **FR-002**: System MUST maintain a local `AppUser` projection keyed by the IDP `sub` claim with unique `UserName` and `Email`.
- **FR-003**: System MUST resolve effective RBAC roles (`Admin`, `Organizer`, `Moderator`, `User`) from the database via `KeycloakClaimsTransformation` and cache them in `IUserRoleCache` (2-minute TTL).
- **FR-004**: System MUST expose `GET /api/account` for the authenticated principal and `GET /api/admin/users` + `POST /api/admin/users/{username}/roles` restricted to `Admin`.
- **FR-005**: System MUST prevent admins from removing their own `Admin` role (`400`) and prevent removing `Admin` from protected owner accounts (`403`).
- **FR-006**: System MUST stage an immutable `AuditLog` (`UserRolesUpdated`) in the same DB transaction as role mutations and invalidate `IUserRoleCache`.
- **FR-007**: System MUST dispatch transactional emails via Hangfire `critical` queue using Brevo API v3 with SMTP fallback and production synthetic-domain filtering.
- **FR-008**: Self-hosted Keycloak MUST provision the `reactivities` realm (`keycloak/realm-export.json` & `realm-export.prod.json`) and custom `devmeet` login theme.

### Key Entities

- **AppUser**: Local domain projection of an authenticated user (`Id` = IDP `sub`, `UserName`, `Email`, `DisplayName`, `Bio`, `Picture`, `Roles`, `SyncedAtUtc`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Role changes take effect on subsequent API requests within 1 second via explicit `IUserRoleCache.InvalidateAsync`.
- **SC-002**: Zero `sub`-hijacking or owner-demotion bypasses in `KeycloakClaimsTransformationTests` and `DemoAccountsAndOwnerGuardTests`.
- **SC-003**: 100% of synthetic test domains are blocked from reaching Brevo/SMTP in Production (`BrevoEmailServiceTests`).

## Assumptions

- Primary user registration, password reset, and credential storage are owned by the configured external IDP (Clerk or Keycloak), not stored as password hashes in `AppDbContext`.
- Demo role accounts (`admin.demo`, `organizer.demo`, `moderator.demo`, `user.demo` at `devmeet-egypt.com`) are pre-provisioned in Clerk/Keycloak for live demonstration.
