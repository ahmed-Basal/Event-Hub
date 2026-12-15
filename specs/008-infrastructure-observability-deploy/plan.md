# Implementation Plan: Infrastructure, Dual-DB Portability, Observability & CI/CD

**Branch**: `008-infrastructure-observability-deploy` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/008-infrastructure-observability-deploy/spec.md`

## Summary

Standardize and maintain DevMeet Egypt's dual-mode infrastructure: the 10-service self-hosted Docker + observability stack (PostgreSQL 17, Redis 7, Keycloak 26.1, OTel Collector, Jaeger, Seq, Prometheus, Grafana), the `$0/month` Azure Free Tier topology (F1 Linux App Services + Azure SQL Serverless Free Offer), `render.yaml` alternative blueprint, and the 3 GitHub Actions CI/CD pipelines.

## Technical Context

**Language/Version**: Docker Compose v2, GitHub Actions YAML, PowerShell/Bash deploy scripts, Prometheus/PromQL, Grafana JSON, .NET 11 OpenTelemetry/Serilog

**Primary Dependencies**: `postgres:17-alpine`, `redis:7-alpine`, `keycloak:26.1`, `datalust/seq:2024.3`, `jaeger:1.65.0`, `otel-collector-contrib:0.120.0`, `prometheus:v3.2.1`, `grafana:11.5.2`, `OpenTelemetry.*`, `Serilog.*`

**Storage**: Persistent Docker volumes (`postgres_data`, `redis_data`, `seq_data`, `prometheus_data`, `grafana_data`) or Azure SQL Serverless (`devmeetdb`, 32 GB Free Offer)

**Testing**: `Core.Tests` (`ObservabilityTests`, `ApiSettingsTests`, `HangfireOptionsTests`), `Integration.Tests` (Testcontainers PostgreSQL 17), `ci.yml` Docker validation

**Target Platform**: Linux Docker hosts, Microsoft Azure Linux App Service (`F1 Free`), Render.com, GitHub Actions runners (`ubuntu-latest`)

**Project Type**: Infrastructure, observability, and CI/CD automation

**Performance Goals**: Zero-cross-region latency between API and SQL (both Central India on Azure); sub-second health probe responses

**Constraints**: `$0.00/mo` Azure cost ceiling (`alwaysOn: false`, `useFreeLimit: true`, `AutoPause`); POSIX `/` ZIP entries on Windows deployments

**Scale/Scope**: 10 Docker services, 4 Grafana dashboards, 3 GitHub Actions workflows, 3 live Azure Web Apps + 1 Azure SQL DB

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **III. Dual-Engine & Cloud Resilience**: Single codebase runs on PostgreSQL+Redis+Keycloak (Docker) or Azure SQL+Clerk without Redis/Cloudinary.
- **VI. Verification & CI Gates**: `ci.yml` enforces build, vulnerability audit, unit, Testcontainers integration, ESLint, `tsc`, Next build, Mobile Jest, and Docker validation.

## Project Structure

### Documentation (this feature)

```text
specs/008-infrastructure-observability-deploy/
├── spec.md
└── plan.md
```

### Source Code (repository root)

```text
docker-compose.yml
docker-compose.prod.yml
render.yaml
.env.example
backend/Dockerfile
frontend/Dockerfile
backend/src/DevMeet.API/
├── Program.cs
├── AppDbContext.cs
└── Shared/
    ├── DevMeetMetrics.cs
    └── Extensions/ (Database, Redis, Hangfire, Observability, OpenApiAndCache, Cors, Security, Authentication)
observability/
├── otel-collector-config.yaml
├── prometheus.yml
├── alert-rules.yml
└── grafana/
    ├── provisioning/ (datasources/prometheus.yml, dashboards/dashboards.yml)
    └── dashboards/ (api-overview.json, business-operations.json, dependencies-background.json, dotnet-runtime.json)
.github/workflows/
├── ci.yml
├── cd.yml
└── android-apk.yml
```

**Structure Decision**: Root-level Docker & Render blueprints paired with `observability/` configuration and `.github/workflows/` CI/CD pipelines.

## Complexity Tracking

No constitution violations.
