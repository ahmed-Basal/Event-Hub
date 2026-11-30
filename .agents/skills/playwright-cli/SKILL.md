---
name: playwright-cli
description: >-
  Run, author, debug, and maintain DevMeet Egypt end-to-end browser tests using
  Playwright CLI (`npx playwright test`) in `frontend/e2e/`. Use when testing
  Guest, User, Organizer, and Admin RBAC flows, Stripe checkout redirects,
  autocomplete forms, or responsive UI on http://localhost:3000.
---

# DevMeet Playwright CLI Skill

Project-specific Playwright CLI runbook for **DevMeet Egypt** (`frontend/`).

## Quick Commands (run from `frontend/`)

```powershell
# Run full E2E suite against live http://localhost:3000
npm run test:e2e -- --reporter=list

# Run a single test by title
npx playwright test -g "Admin" --reporter=list

# Debug visually or inspect traces
npx playwright test --headed
npx playwright show-report
```

## Target Environment & Seeded Accounts

- **App URL:** `http://localhost:3000` (configured as `baseURL` in `frontend/playwright.config.ts`)
- **Password for all seeded accounts:** `Pa$$w0rd`
  - **Admin:** `admin@test.com` (`Admin`, `Organizer`, `User`)
  - **Organizer:** `sara@test.com`, `omar@test.com` (`Organizer`, `User`)
  - **User:** `bob@test.com` (`User`)

## Test Coverage Standards

1. **RBAC & Auth:**
   - Guest redirects on `/createActivity`, `/manage/[id]`, `/admin` → `/login`.
   - Regular User cannot access Admin controls; sees `Buy Ticket` on paid events.
   - Organizer sees `Create Activity` and `Manage Event` for owned activities, and City/Venue `Autocomplete` options.
   - Admin accesses `/admin` cleanly with `0` Forbidden toasts and populated `Users & Roles`, `Orders & Refunds`, `Events Moderation`, and `Audit Logs` tabs.
2. **Error & Network Guardrails:**
   - Fail on uncaught `pageerror` exceptions.
   - Fail on any `>= 500` API/page responses or unexpected `403` on authorized routes.
3. **Responsive Layout:**
   - Assert zero horizontal overflow (`scrollWidth <= innerWidth`) on Desktop and Mobile (`375x812`).
