# Feature Specification: Web Application (Next.js 15 App Router + BFF)

**Feature Branch**: `006-web-bff-frontend`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `frontend/` (Next.js 15 App Router, BFF proxy, 8 feature modules, MUI v7 theme, Playwright E2E).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Zero-JWT BFF Auth & Hardened API Proxy (Priority: P1)

Web users authenticate seamlessly via **Clerk** (Azure cloud) or **Keycloak 26.1 PKCE** (Docker self-hosted) while all browser API calls route through `/api/proxy/[...path]` without ever exposing OIDC access tokens to browser JavaScript.

**Why this priority**: Eliminates XSS token exfiltration while providing unified dual-IDP session handling and CSRF protection.

**Independent Test**: Sign in via `/login`, verify `devmeet_session` (Keycloak) or Clerk server session attaches `Authorization: Bearer` inside `/api/proxy/*`, verify forged cross-origin mutations return `403`, and verify `/api/proxy/payments/webhook` is blocked with `403`.

**Acceptance Scenarios**:

1. **Given** a mutating request (`POST`/`PUT`/`DELETE`) to `/api/proxy/[...path]` with an invalid `Origin`, **When** `verifyCsrfOrigin` runs, **Then** the BFF rejects it with `403 Forbidden`.
2. **Given** a request targeting a non-allowlisted prefix, path traversal (`..`), `/api/proxy/payments/webhook`, or body `> 10 MB`, **When** handled by `route.ts`, **Then** it is rejected with `403` or `413`.
3. **Given** an unauthenticated guest visiting `/createActivity`, `/manage/[id]`, or `/admin`, **When** `middleware.ts` runs, **Then** they are redirected to `/login?returnTo=...` with zero uncaught 401 console errors on public pages.

---

### User Story 2 - Cold-Start Resilient Discovery, Map View & Event Management UI (Priority: P1)

Developers explore meetups on `/` and `/activities` with SSR `initialData`, city/track/date/price filters, bookmarks, interactive Leaflet map view, and detailed event pages (`/activities/[id]`), while Organizers create and manage events (`/createActivity`, `/manage/[id]`) with Egyptian tech hub presets.

**Why this priority**: Core web user experience across Guest, Attendee, Moderator, and Organizer roles; must stay responsive even during 20–40s Azure Free Tier SQL cold starts.

**Independent Test**: Load `/` and `/activities` under simulated upstream timeout (>15s), verify `serverFetch.ts` degrades cleanly to client-side TanStack Query hydration instead of HTTP 500, and run `frontend/e2e/roles-and-flows.spec.ts`.

**Acceptance Scenarios**:

1. **Given** Azure SQL is waking from `AutoPause`, **When** `serverFetch.ts` hits its 15-second `AbortSignal.timeout`, **Then** the Server Component renders gracefully with `null` initial data and client components hydrate automatically once the API responds.
2. **Given** an authenticated `Organizer`, **When** they open `/createActivity` or `/manage/[id]`, **Then** they can pick Egyptian venue presets, upload a cover image, set capacity/price, and save with Zod + React Hook Form validation.

---

### User Story 3 - Paid Checkout, My Tickets, Real-Time Q&A, Profiles & Admin Console (Priority: P1)

Users complete Stripe or Sandbox checkout (`/payment/checkout`, `/payment/success`), view `DEVMEET-*` codes on `/tickets`, chat live via SignalR on event pages, receive live SSE bell notifications, manage cropped avatars & followings on `/profiles/[username]`, and operate `/admin` as an Administrator.

**Why this priority**: Delivers feature-complete end-to-end web workflows synchronized with the backend OpenAPI contract.

**Independent Test**: Run `frontend/e2e/full-mutations.spec.ts` and `frontend/e2e/complete-coverage.spec.ts` covering RSVP, Sandbox checkout, ticket verification, live comments, profile edits, and Admin RBAC/refunds.

**Acceptance Scenarios**:

1. **Given** an authenticated user purchasing a paid meetup in Sandbox mode, **When** redirected to `/payment/checkout` and `/payment/success`, **Then** the order fulfills and displays their `DEVMEET-*` code under `/tickets`.
2. **Given** an authenticated user on any page, **When** a backend notification fires, **Then** `NotificationBell` updates live via SSE (`/api/notifications/ticket` → `/api/notifications/stream`) without polling storms.

---

### Edge Cases

- What happens when a Keycloak access token expires mid-session? `/api/proxy/[...path]` automatically calls `refreshSessionIfNeeded`, updates the AES-256-GCM encrypted `HttpOnly` cookie, or clears it cleanly if refresh fails.
- What happens when backend DTOs change? Running `npm run generate:api-types` updates `src/core/api/schema.d.ts` and `npx tsc --noEmit` catches contract mismatches at compile time.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Web app MUST use Next.js 15 App Router with `output: 'standalone'` for both Docker and Azure Linux App Service deployments.
- **FR-002**: BFF MUST support Clerk (`@clerk/nextjs`) and Keycloak 26.1 (`devmeet_session` AES-256-GCM `HttpOnly` cookie) via `/api/auth/*` and `/api/proxy/[...path]`.
- **FR-003**: BFF proxy MUST enforce CSRF origin checks on mutations, strict prefix allowlist (`activities`, `account`, `admin`, `profiles`, `notifications`, `payments`, `comments`, `home`, `audit`, `users`), webhook exclusion, path-traversal blocking, and 10 MB payload limit.
- **FR-004**: `serverFetch.ts` MUST enforce a 15-second `AbortSignal.timeout` for cold-start SSR resilience.
- **FR-005**: Frontend MUST organize domain UI into 8 feature modules (`activities`, `admin`, `comments`, `home`, `identity`, `notifications`, `payments`, `profiles`) consuming OpenAPI-generated types (`src/core/api/schema.d.ts`).
- **FR-006**: Public pages MUST emit zero 401 console errors for anonymous guests.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass with zero errors in CI.
- **SC-002**: All 4 Playwright E2E suites (`roles-and-flows`, `full-mutations`, `complete-coverage`, `live-production-smoke`) verify Guest, User, Moderator, Organizer, and Admin journeys.
- **SC-003**: Zero OIDC tokens are accessible from `window`, `localStorage`, or `document.cookie` in browser sessions.

## Assumptions

- `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_HUB_URL`, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are supplied at `next build` time for static client inlining.
- Leaflet map rendering runs client-side to avoid SSR `window` reference errors.
