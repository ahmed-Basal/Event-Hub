# Feature Specification: Infrastructure, Dual-DB Portability, Observability & CI/CD

**Feature Branch**: `008-infrastructure-observability-deploy`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `docker-compose.yml`, `docker-compose.prod.yml`, `render.yaml`, `observability/`, `.github/workflows/`, and Azure `$0/mo` deployment architecture.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 10-Service Self-Hosted Docker Stack with Full Observability (Priority: P1)

Engineers run the complete DevMeet Egypt platform locally or on a self-hosted Linux server with `docker compose up`, bringing up PostgreSQL 17, Redis 7, Keycloak 26.1, `.NET 11` API, Next.js 15 Client, OpenTelemetry Collector, Jaeger, Seq, Prometheus, and Grafana with provisioned dashboards and alert rules.

**Why this priority**: Enables reproducible local development, integration testing, and enterprise self-hosting with zero external SaaS lock-in.

**Independent Test**: Run `docker compose --env-file .env.example config -q` (and with `-f docker-compose.prod.yml`), verify all 10 services validate cleanly, and confirm health checks + Grafana dashboards load.

**Acceptance Scenarios**:

1. **Given** a valid `.env` file, **When** `docker compose up` starts, **Then** PostgreSQL initializes both `reactivities` and `keycloak` DBs (`init-keycloak-db.sql`), Keycloak imports `realm-export.json` + `devmeet` theme, and API/Client pass `/health/live` & `/api/auth/session` healthchecks.
2. **Given** live traffic hitting the API, **When** operators open Seq (`:5341`), Jaeger (`:16686`), Prometheus (`:19090`), or Grafana (`:3001`), **Then** correlated logs, distributed traces, custom `DevMeet` meter metrics, and 4 pre-provisioned dashboards are immediately available.

---

### User Story 2 - Zero-Cost Azure Free Tier Cloud Deployment (`$0.00/mo`) (Priority: P1)

The platform deploys live on Microsoft Azure at `$0.00/month` using `F1 Free` Linux App Services across two regions (API + Azure SQL Serverless Free Offer in Central India; Next.js Web + Expo Mobile Preview in Spain Central) with hard AutoPause cost guardrails.

**Why this priority**: Sustains a permanently live production showcase without incurring monthly cloud bills or risking credit exhaustion.

**Independent Test**: Verify `GET https://devmeet-egypt-api.azurewebsites.net/health/ready`, Web App, and Mobile Preview respond cleanly; confirm `DatabaseProvider=SqlServer` bootstraps EF Core tables alongside Hangfire (`OBJECT_ID` check).

**Acceptance Scenarios**:

1. **Given** `DatabaseProvider=SqlServer` against Azure SQL Serverless, **When** `DevMeet.API` starts after `Hangfire.SqlServer` initializes `[hangfire]`, **Then** `ApplyDatabaseMigrationsAsync` checks `OBJECT_ID(N'[dbo].[Users]', N'U')` and invokes `IRelationalDatabaseCreator.CreateTablesAsync()` cleanly.
2. **Given** Azure SQL reaches its free limit or 60m idle timeout, **When** AutoPause engages, **Then** billing remains strictly `$0.00` and the next request transparently resumes the database.

---

### User Story 3 - Automated CI/CD, Container Publishing & Android APK Release Pipelines (Priority: P1)

Every push/PR to `main` runs automated verification across Backend (`.NET 11` build, vulnerable NuGet audit, `Core.Tests`, PostgreSQL Testcontainers `Integration.Tests`), Frontend (`lint`, `tsc`, `next build`), Mobile (`tsc`, Jest), and Docker image verification, while `cd.yml` publishes GHCR images and `android-apk.yml` builds & releases signed Android APKs.

**Why this priority**: Enforces architectural fitness, prevents regressions across all 3 runtimes, and automates artifact delivery.

**Independent Test**: Validate `.github/workflows/ci.yml`, `cd.yml`, and `android-apk.yml` workflow definitions and confirm all local test suites pass.

**Acceptance Scenarios**:

1. **Given** a pull request to `main`, **When** `ci.yml` executes, **Then** Backend (`Core.Tests` + `Integration.Tests`), Frontend (`lint` + `tsc` + `build`), Mobile (`tsc` + Jest), and Docker Compose/image build checks all gate merge.
2. **Given** a version tag `v*.*.*` or manual dispatch, **When** `cd.yml` and `android-apk.yml` execute, **Then** versioned API/UI images publish to `ghcr.io` and `devmeet-egypt-android.apk` publishes to GitHub Releases.

---

### Edge Cases

- What happens when deploying to Azure Linux App Service from Windows? Packaging MUST normalize ZIP entry separators to POSIX `/` (never raw PowerShell `Compress-Archive`).
- What happens when `render.yaml` is used instead of Azure? Provides a ready alternative Render.com Docker blueprint pairing with managed PostgreSQL.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST support both 10-service Docker Compose (`docker-compose.yml` + `docker-compose.prod.yml`) and Azure `$0/mo` Serverless topology (`SqlServer` provider, optional Redis/Cloudinary).
- **FR-002**: Backend MUST instrument `DevMeetMetrics` (`Meter("DevMeet")`), OpenTelemetry OTLP traces, Serilog structured logs to Seq, Prometheus `/metrics`, and `/health/live` + `/health/ready` probes.
- **FR-003**: Observability bundle MUST provision `otel-collector-config.yaml`, `prometheus.yml`, `alert-rules.yml`, and 4 Grafana dashboards (`api-overview`, `business-operations`, `dependencies-background`, `dotnet-runtime`).
- **FR-004**: CI (`ci.yml`) MUST verify Backend, Frontend, Mobile, and Docker configs/images; CD (`cd.yml`) MUST publish verified images to GHCR; `android-apk.yml` MUST compile and attach signed Android APKs to GitHub Releases.
- **FR-005**: Backend CLI MUST support `--migrate-only` and `--export-openapi` modes for offline migration and contract generation workflows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `docker compose config` passes for both dev and prod overlays with zero schema errors.
- **SC-002**: Live Azure deployment sustains `$0.00/month` cost via `F1 Free` + SQL Free Offer `AutoPause`.
- **SC-003**: All 4 CI jobs (`backend`, `frontend`, `mobile`, `docker-verification`) pass green on `main`.

## Assumptions

- Production secrets (`ConnectionStrings`, `CLERK_SECRET_KEY`, `SESSION_SECRET`, `STRIPE_*`, `BREVO_*`, `HANGFIRE_*`) are injected strictly via environment variables / Azure App Settings / GitHub Secrets, never committed to Git.
