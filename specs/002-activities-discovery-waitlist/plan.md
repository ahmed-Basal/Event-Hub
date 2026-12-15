# Implementation Plan: Activities, Discovery & FIFO Waitlist

**Branch**: `002-activities-discovery-waitlist` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/002-activities-discovery-waitlist/spec.md`

## Summary

Deliver the core meetup domain slice (`Features/Activities`) encapsulating the rich `Activity` aggregate root (`ToggleAttendance`, `ValidateFreeJoin`, `ValidatePaidCheckout`, `ValidateCapacityUpdate`, `PopNextWaitlistedUser`), canonical `activity:{id}` advisory locking across PostgreSQL and SQL Server, OutputCache-backed public discovery, cover image uploads, waitlist promotion notifications, and hourly concurrency-safe reminder jobs.

## Technical Context

**Language/Version**: C# / .NET 11 (`net11.0`)

**Primary Dependencies**: FastEndpoints 9, FluentValidation 12, EF Core 10 (Npgsql + SQL Server), ASP.NET OutputCache, Hangfire 1.8

**Storage**: `Activities`, `ActivityAttendees`, `ActivityWaitlistEntries` tables; OutputCache (Redis or in-memory); Cloudinary or `StoredPhotos` for covers

**Testing**: xUnit (`Core.Tests`: `RichDomainModelsTests`, `ConcurrencyAndLockingTests`, `SlugHelperTests`; `Integration.Tests`: `PostgresReliabilityIntegrationTests`, `VerticalSliceEndpointTests`)

**Target Platform**: Linux containers (Docker & Azure App Service `F1 Free`)

**Project Type**: Backend vertical slice

**Performance Goals**: Cached discovery list/home reads; indexed queries on `Slug` (unique), `Date`, `Category`, and `(ActivityId, JoinedAtUtc)`

**Constraints**: Zero overselling under concurrent requests; dual-engine lock compatibility (`pg_advisory_xact_lock` / `sp_getapplock`)

**Scale/Scope**: 8 FastEndpoints (5 Commands, 3 Queries), 1 Hangfire recurring job, 1 authorization policy (`IsHostRequirement`)

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **I. VSA**: Registered via `ActivitiesFeature : IFeatureInstaller, IRecurringJobRegistrar`; DTOs mapped via `ActivityMappings.cs`.
- **II. Concurrency Safety**: `UpdateAttendance` and `EditActivity` acquire `activity:{id}` inside execution strategy transactions; `Activity` uses `xmin` / `RowVersion`.
- **III. Dual-DB Portability**: `AppDbContext` swaps `xmin` → `RowVersion` on SQL Server; `AcquireActivityLockAsync` validates `sp_getapplock` return code `>= 0`.
- **VI. Verification**: Full domain, concurrency, and Postgres Testcontainers coverage.

## Project Structure

### Documentation (this feature)

```text
specs/002-activities-discovery-waitlist/
├── spec.md
├── plan.md
└── data-model.md
```

### Source Code (repository root)

```text
backend/src/DevMeet.API/Features/Activities/
├── ActivitiesFeature.cs
├── Activity.cs                          # Aggregate + ActivityAttendee + ActivityWaitlistEntry + EF Configs
├── ActivityMappings.cs
├── WaitlistPromotionNotifier.cs
├── SendUpcomingActivityRemindersJob.cs  # Hourly Hangfire job (0 * * * *)
├── Commands/
│   ├── CreateActivity.cs                # POST /api/activities
│   ├── EditActivity.cs                  # PUT /api/activities/{id}
│   ├── DeleteActivity.cs                # DELETE /api/activities/{id}
│   ├── UpdateAttendance.cs              # POST /api/activities/{id}/attend
│   └── UploadActivityCover.cs           # POST /api/activities/upload-cover
└── Queries/
    ├── GetHomePageData.cs               # GET /api/home
    ├── GetActivityList.cs               # GET /api/activities
    └── GetActivityDetails.cs            # GET /api/activities/{id}
```

**Structure Decision**: Self-contained vertical slice in `backend/src/DevMeet.API/Features/Activities/` with shared lock helper in `Shared/Extensions/DatabaseExtensions.cs`.

## Complexity Tracking

No constitution violations.
