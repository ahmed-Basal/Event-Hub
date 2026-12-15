# Implementation Plan: Payments, Ticketing, Webhooks & Venue QR Check-In

**Branch**: `003-payments-ticketing-checkin` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/003-payments-ticketing-checkin/spec.md`

## Summary

Deliver the concurrency-safe paid ticketing vertical slice (`Features/Payments`) supporting Stripe Web Checkout, Mobile PaymentIntents, Sandbox Demo Checkout, atomic webhook deduplication with late-payment auto-refunds, venue QR check-in, Admin refunds with FIFO waitlist promotion, and Hangfire maintenance jobs.

## Technical Context

**Language/Version**: C# / .NET 11 (`net11.0`)

**Primary Dependencies**: FastEndpoints 9, Stripe.net 53.2, EF Core 10, Hangfire 1.8, FluentValidation 12

**Storage**: `TicketOrders`, `IdempotencyRecords`, `ProcessedWebhookEvents` tables (PostgreSQL 17 & Azure SQL Server)

**Testing**: xUnit (`Core.Tests`: `PaymentReliabilityTests`, `ConcurrencyAndLockingTests`, `RichDomainModelsTests`, `MobileExtensionsTests`; `Integration.Tests`: `PostgresReliabilityIntegrationTests`)

**Target Platform**: Linux containers (Docker & Azure App Service `F1 Free`)

**Project Type**: Backend vertical slice

**Performance Goals**: Indexed lookups on `StripeSessionId`, `StripePaymentIntentId`, unique `CheckInCode`, `(UserId, ActivityId)`, and cleanup expiry timestamps

**Constraints**: External Stripe HTTP calls MUST occur outside DB transactions; all seat-affecting DB mutations MUST lock `activity:{activityId}`

**Scale/Scope**: 8 FastEndpoints (6 Commands, 2 Queries), 2 Hangfire recurring jobs, `TicketFulfillment` shared fulfillment service

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **I. VSA**: Registered via `PaymentsFeature : IFeatureInstaller, IRecurringJobRegistrar`.
- **II. Concurrency & Payment Integrity**: Canonical `activity:{id}` lock across `CreateCheckout`, `CreateMobilePaymentIntent`, `SandboxCompleteOrder`, `ProcessStripeWebhook`, and `RefundOrder`; optimistic concurrency (`xmin`/`RowVersion`) on `TicketOrder`.
- **III. Dual-DB Portability**: `StripeSessionId` and `StripePaymentIntentId` capped at `255` chars and `xmin` swapped to `RowVersion` on SQL Server.
- **V. Atomic Auditability**: `CheckInTicket`, `RefundOrder`, and `ProcessStripeWebhook` stage `AuditLog` entries in the same DB transaction.
- **VI. Verification**: Full unit, concurrency, and Testcontainers reliability test coverage.

## Project Structure

### Documentation (this feature)

```text
specs/003-payments-ticketing-checkin/
├── spec.md
├── plan.md
└── data-model.md
```

### Source Code (repository root)

```text
backend/src/DevMeet.API/Features/Payments/
├── PaymentsFeature.cs
├── TicketOrder.cs                       # TicketOrder + IdempotencyRecord + ProcessedWebhookEvent + EF Configs
├── StripePaymentService.cs              # Stripe SDK + Sandbox fallback
├── TicketFulfillment.cs                 # Atomic fulfillment + email/notification dispatch
├── PaymentJobs.cs                       # ExpireStalePendingOrdersJob + CleanupPaymentRecordsJob
├── Commands/
│   ├── CreateCheckout.cs                # POST /api/payments/checkout/{activityId}
│   ├── CreateMobilePaymentIntent.cs     # POST /api/payments/payment-intent/{activityId}
│   ├── SandboxCompleteOrder.cs          # POST /api/payments/sandbox-complete/{orderId}
│   ├── ProcessStripeWebhook.cs          # POST /api/payments/webhook
│   ├── CheckInTicket.cs                 # POST /api/payments/check-in
│   └── RefundOrder.cs                   # POST /api/admin/orders/{orderId}/refund
└── Queries/
    ├── GetMyOrders.cs                   # GET /api/payments/my-orders
    └── GetOrderStatus.cs                # GET /api/payments/orders/{orderId}/status
```

**Structure Decision**: Single payment vertical slice in `backend/src/DevMeet.API/Features/Payments/`.

## Complexity Tracking

No constitution violations.
