# DevMeet Egypt (Event-Hub) — Spec Kit Catalog

This repository is initialized with **GitHub Spec Kit** (`specify` CLI + Antigravity integration) following Spec-Driven Development (SDD).

- **Project Constitution:** [`.specify/memory/constitution.md`](../.specify/memory/constitution.md)
- **Antigravity Spec Kit Skills:** `.agents/skills/speckit-*` (`/speckit-constitution`, `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`, `/speckit-analyze`, `/speckit-checklist`, `/speckit-converge`)

## Baseline Specifications (`001` – `008`)

These baseline specifications document the entire implemented DevMeet Egypt platform across Backend (`.NET 11` VSA), Web (`Next.js 15` BFF), Mobile (`Expo` React Native), and Infrastructure/Observability so new features build on an accurate source of truth.

| ID | Domain / Module | Scope | Artifacts |
| :--- | :--- | :--- | :--- |
| **001** | [Identity, Dual-IDP Auth & RBAC](001-identity-rbac-auth/spec.md) | `Features/Identity`, `AppUser`, Clerk & Keycloak 26.1, `IUserRoleCache`, owner-protected RBAC, Brevo/SMTP email | [spec](001-identity-rbac-auth/spec.md) · [plan](001-identity-rbac-auth/plan.md) · [data-model](001-identity-rbac-auth/data-model.md) |
| **002** | [Activities, Discovery & FIFO Waitlist](002-activities-discovery-waitlist/spec.md) | `Features/Activities`, `Activity` aggregate, `activity:{id}` advisory lock, RSVP & FIFO waitlist promotion, 24h reminders | [spec](002-activities-discovery-waitlist/spec.md) · [plan](002-activities-discovery-waitlist/plan.md) · [data-model](002-activities-discovery-waitlist/data-model.md) |
| **003** | [Payments, Ticketing, Webhooks & Check-In](003-payments-ticketing-checkin/spec.md) | `Features/Payments`, Stripe/Sandbox checkout, 30m holds, idempotency, late-payment auto-refund, `DEVMEET-*` QR check-in, Admin refunds | [spec](003-payments-ticketing-checkin/spec.md) · [plan](003-payments-ticketing-checkin/plan.md) · [data-model](003-payments-ticketing-checkin/data-model.md) |
| **004** | [Community Real-Time Q&A, Alerts & Profiles](004-community-realtime-profiles/spec.md) | `Features/Comments` (SignalR), `Features/Notifications` (SSE + Redis + Expo Push), `Features/Profiles` (Cloudinary + `StoredPhoto` fallback, followers) | [spec](004-community-realtime-profiles/spec.md) · [plan](004-community-realtime-profiles/plan.md) · [data-model](004-community-realtime-profiles/data-model.md) |
| **005** | [Admin Governance, Analytics & Audit Trail](005-admin-governance-audit/spec.md) | `Features/Admin`, `Features/Audit` (`IAuditLogger.Stage`), `Features/Diagnostics`, Hangfire dashboard protection | [spec](005-admin-governance-audit/spec.md) · [plan](005-admin-governance-audit/plan.md) · [data-model](005-admin-governance-audit/data-model.md) |
| **006** | [Web Frontend (Next.js 15 + BFF)](006-web-bff-frontend/spec.md) | `frontend/`: Zero-JWT BFF proxy, CSRF + allowlist, 15s SSR cold-start resilience, 8 UI modules, MUI v7, OpenAPI codegen, Playwright E2E | [spec](006-web-bff-frontend/spec.md) · [plan](006-web-bff-frontend/plan.md) |
| **007** | [Mobile App (Expo React Native + Web Preview)](007-mobile-expo-app/spec.md) | `mobile/`: Expo Router, NativeWind v4, RTK Query + MMKV offline QR wallet & check-in queue, Clerk 1-tap demo fill, biometric refunds, Android APK CI | [spec](007-mobile-expo-app/spec.md) · [plan](007-mobile-expo-app/plan.md) |
| **008** | [Infrastructure, Dual-DB, Observability & CI/CD](008-infrastructure-observability-deploy/spec.md) | 10-service Docker Compose, `$0/mo` Azure Free Tier (PostgreSQL ↔ Azure SQL), OTel/Seq/Jaeger/Prometheus/Grafana, GitHub Actions CI/CD | [spec](008-infrastructure-observability-deploy/spec.md) · [plan](008-infrastructure-observability-deploy/plan.md) |

## How to Add New Features with Spec Kit

Because `001`–`008` establish the baseline, new features will start at **`009-<feature-name>`**:

1. **`/speckit-specify`** — Describe the new feature; Spec Kit creates `specs/009-<feature>/spec.md`.
2. **`/speckit-clarify`** *(optional)* — Resolve ambiguities before designing.
3. **`/speckit-plan`** — Produce `plan.md` & `data-model.md` verified against `.specify/memory/constitution.md`.
4. **`/speckit-tasks`** — Break the plan into ordered, independently testable tasks in `tasks.md`.
5. **`/speckit-analyze`** *(recommended)* — Check cross-artifact consistency against the constitution and baseline specs.
6. **`/speckit-implement`** — Execute tasks and verify all CI gates (`Core.Tests`, `Integration.Tests`, Frontend `lint`/`tsc`/`build`, Mobile `tsc`/Jest).
